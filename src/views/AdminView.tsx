import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ShieldAlert, LogOut, Trash2, Loader2, Mail, Lock, RefreshCw, BarChart3 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { dict, type Lang } from '../lib/i18n';
import { REGIONS } from '../lib/privacy';
import { langFromPath } from '../lib/langFromPath';

interface ReportRow {
  id: string;
  artifact_hash: string;
  artifact_kind: string;
  root_domain: string | null;
  region: string | null;
  risk: string | null;
  created_at: string;
}

export default function AdminView() {
  const navigate = useNavigate();
  const location = useLocation();
  const lang: Lang = langFromPath(location.pathname);
  const t = dict[lang];

  const [checking, setChecking] = useState(true);
  const [session, setSession] = useState<boolean | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<ReportRow[] | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [last24h, setLast24h] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const { data } = await supabase.auth.getSession();
      setSession(!!data.session);
      setChecking(false);
    })();
  }, []);

  const loadRows = async () => {
    setRows(null);
    const dayAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const [recent, all, day] = await Promise.all([
      supabase.from('scam_reports').select('*').order('created_at', { ascending: false }).limit(50),
      supabase.from('scam_reports').select('id', { count: 'exact', head: true }),
      supabase.from('scam_reports').select('id', { count: 'exact', head: true }).gte('created_at', dayAgo),
    ]);
    if (!recent.error) setRows((recent.data || []) as ReportRow[]);
    if (!all.error) setTotal(all.count ?? 0);
    if (!day.error) setLast24h(day.count ?? 0);
  };

  useEffect(() => {
    if (session) void loadRows();
  }, [session]);

  const signIn = async (createAccount: boolean) => {
    setBusy(true);
    setError(null);
    const normalized = email.trim().toLowerCase();
    if (createAccount) {
      const { error: err } = await supabase.auth.signUp({ email: normalized, password });
      if (err) {
        setError(err.message.includes('signup_not_allowed') || err.status === 403
          ? t.adminNotAuthorized
          : err.message);
        setBusy(false);
        return;
      }
    }
    const { error: err2 } = await supabase.auth.signInWithPassword({ email: normalized, password });
    if (err2) {
      setError(err2.status === 400 ? t.adminNotAuthorized : err2.message);
      setBusy(false);
      return;
    }
    setBusy(false);
    setSession(true);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setSession(false);
  };

  const removeRow = async (id: string) => {
    setDeletingId(id);
    const { error: err } = await supabase.from('scam_reports').delete().eq('id', id);
    setDeletingId(null);
    if (!err) {
      setRows((r) => (r ? r.filter((x) => x.id !== id) : r));
      void loadRows();
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <Loader2 className="animate-spin text-brand-400" size={32} />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4">
        <div className="w-full max-w-sm animate-pop">
          <div className="flex items-center justify-center gap-2 text-brand-400 mb-6">
            <ShieldAlert size={28} />
            <h1 className="text-xl font-extrabold text-white">{t.adminSignIn}</h1>
          </div>
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-4">
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1.5"><Mail size={13} /> {t.adminEmail}</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full rounded-xl bg-slate-800 border border-slate-700 px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                autoComplete="email"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1.5"><Lock size={13} /> {t.adminPassword}</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 w-full rounded-xl bg-slate-800 border border-slate-700 px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                autoComplete="current-password"
                onKeyDown={(e) => { if (e.key === 'Enter' && email && password) void signIn(false); }}
              />
            </label>
            {error && <p className="text-sm font-semibold text-red-400">{error}</p>}
            <button
              onClick={() => void signIn(false)}
              disabled={busy || !email || !password}
              className="w-full rounded-xl bg-brand-600 text-white font-bold py-3 disabled:opacity-40 hover:bg-brand-500 transition flex items-center justify-center gap-2"
            >
              {busy ? <Loader2 size={18} className="animate-spin" /> : <Lock size={18} />} {t.adminLogin}
            </button>
            <button
              onClick={() => void signIn(true)}
              disabled={busy || !email || password.length < 6}
              className="w-full rounded-xl border border-slate-700 text-slate-300 font-semibold py-2.5 text-sm disabled:opacity-40 hover:bg-slate-800 transition"
            >
              {t.adminCreateAccount}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="bg-slate-900 border-b border-slate-800 sticky top-0 z-10">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <ShieldAlert size={22} className="text-brand-400" />
          <h1 className="font-extrabold">{t.adminTitle}</h1>
          <button
            onClick={() => void signOut()}
            className="ml-auto flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-sm font-bold text-slate-300 hover:bg-slate-800 transition"
          >
            <LogOut size={15} /> {t.adminLogout}
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1.5"><BarChart3 size={13} /> {t.adminTotal}</p>
            <p className="mt-1 text-4xl font-extrabold text-brand-400">{total ?? '—'}</p>
          </div>
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1.5"><RefreshCw size={13} /> {t.adminLast24h}</p>
            <p className="mt-1 text-4xl font-extrabold text-amber-400">{last24h ?? '—'}</p>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <h2 className="font-extrabold text-lg">{t.adminReports}</h2>
          <button onClick={() => void loadRows()} className="p-2 rounded-lg hover:bg-slate-800 transition" aria-label="refresh">
            <RefreshCw size={18} />
          </button>
        </div>

        {rows === null && <Loader2 className="animate-spin text-brand-400 mx-auto mt-8" size={28} />}

        {rows !== null && rows.length === 0 && (
          <p className="text-slate-400 font-semibold">{t.adminEmpty}</p>
        )}

        <div className="space-y-2 pb-16">
          {(rows || []).map((r) => {
            const region = REGIONS.find((x) => x.id === r.region);
            return (
              <div key={r.id} className="rounded-xl bg-slate-900 border border-slate-800 p-4 flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs text-slate-400 truncate">{r.artifact_hash}</p>
                  <p className="mt-1 text-sm font-bold">
                    {r.artifact_kind}
                    {r.root_domain && <span className="text-brand-400"> · {r.root_domain}</span>}
                    {r.risk && (
                      <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${
                        r.risk === 'high' ? 'bg-red-500/20 text-red-300' : r.risk === 'uncertain' ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'
                      }`}>
                        {r.risk}
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {region ? region.labels[lang] : '—'} · {new Date(r.created_at).toLocaleString()}
                  </p>
                </div>
                <button
                  onClick={() => void removeRow(r.id)}
                  disabled={deletingId === r.id}
                  className="p-2 rounded-lg text-red-400 hover:bg-red-500/10 transition flex-shrink-0"
                  aria-label={t.adminDelete}
                >
                  {deletingId === r.id ? <Loader2 size={17} className="animate-spin" /> : <Trash2 size={17} />}
                </button>
              </div>
            );
          })}
        </div>
      </main>

      <button
        onClick={() => navigate('/scan')}
        className="fixed bottom-4 right-4 rounded-full bg-brand-600 text-white font-bold px-5 py-3 shadow-lg hover:bg-brand-500 transition text-sm"
      >
        {dict[lang].appName}
      </button>
    </div>
  );
}
