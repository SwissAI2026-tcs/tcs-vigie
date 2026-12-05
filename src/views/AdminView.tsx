import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ShieldAlert, LogOut, Trash2, Loader2, Mail, Lock, RefreshCw, BarChart3,
  Inbox, Database, Megaphone, CheckCircle2, Eye, XCircle, Sparkles, Waves, Search, Plus,
  Layers, Send, ThumbsUp, ScanLine, ChevronLeft, ChevronRight, MapPin, Zap,
} from 'lucide-react';
import { supabase, supabaseConfigured } from '../lib/supabase';
import { dict, type Lang } from '../lib/i18n';
import { REGIONS } from '../lib/privacy';
import { langFromPath } from '../lib/langFromPath';
import { submitReport, type ProviderAlert } from '../lib/radar';
import { SYNTHETIC_FRAUD_EVENTS } from '../data/syntheticSwissDatasets';
import { draftCampaignSummary } from '../lib/ai';
import SwitzerlandMap from '../components/SwitzerlandMap';

interface LocationRow {
  artifact_hash: string;
  lat: number;
  lon: number;
  synthetic: boolean;
}

type Tab = 'alerts' | 'campaigns' | 'workbench' | 'provider';
type TriageStatus = 'new' | 'reviewing' | 'confirmed' | 'dismissed' | 'escalated';
type SummaryLang = 'fr' | 'de' | 'it' | 'en';

interface ReportRow {
  id: string;
  artifact_hash: string;
  template_hash?: string | null;
  artifact_kind: string;
  root_domain: string | null;
  region: string | null;
  risk: string | null;
  status: TriageStatus;
  notes: string | null;
  synthetic: boolean;
  created_at: string;
}

interface CampaignSummaryRow {
  id: string;
  artifact_hash: string;
  lang: string;
  summary: string;
  approved: boolean;
}

interface CampaignCluster {
  hash: string;
  count: number;
  kinds: string[];
  variants: number;
  regions: string[];
  domain: string | null;
  risk: string | null;
  synthetic: boolean;
  lastAt: string;
}

const STATUS_STYLE: Record<TriageStatus, string> = {
  new: 'bg-brand-500/20 text-brand-300',
  reviewing: 'bg-amber-500/20 text-amber-300',
  confirmed: 'bg-red-500/20 text-red-300',
  dismissed: 'bg-slate-500/20 text-slate-300',
  escalated: 'bg-sky-500/20 text-sky-300',
};

const ALL_STATUS: TriageStatus[] = ['new', 'reviewing', 'confirmed', 'dismissed', 'escalated'];
const SUMMARY_LANGS: SummaryLang[] = ['fr', 'de', 'it', 'en'];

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
  const [tab, setTab] = useState<Tab>('alerts');

  // Alerts tab
  const [rows, setRows] = useState<ReportRow[] | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [last24h, setLast24h] = useState<number | null>(null);
  const [scanTotal, setScanTotal] = useState<number | null>(null);
  const [scanFlagged, setScanFlagged] = useState<number | null>(null);
  const [filterKind, setFilterKind] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterRegion, setFilterRegion] = useState<string>('all');
  const [filterRisk, setFilterRisk] = useState<string>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [notesFor, setNotesFor] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState('');

  // Campaigns tab
  const [clusters, setClusters] = useState<CampaignCluster[] | null>(null);
  const [summaries, setSummaries] = useState<CampaignSummaryRow[]>([]);
  const [draftLang, setDraftLang] = useState<Record<string, SummaryLang>>({});
  const [draftText, setDraftText] = useState<Record<string, string>>({});
  const [draftingHash, setDraftingHash] = useState<string | null>(null);
  const [draftMsg, setDraftMsg] = useState<string | null>(null);

  // Pagination (alerts + campaigns), 10 rows per page
  const [alertPage, setAlertPage] = useState(1);
  const [campaignPage, setCampaignPage] = useState(1);
  const PAGE_SIZE = 10;

  // Workbench tab
  const [workBusy, setWorkBusy] = useState<string | null>(null);
  const [workMsg, setWorkMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [locations, setLocations] = useState<LocationRow[] | null>(null);

  // Provider alerts tab
  const [alerts, setAlerts] = useState<ProviderAlert[] | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ provider_name: '', match_type: 'domain', match_value: '', region: '', severity: 'warning', reason: '', days: '7' });

  useEffect(() => {
    if (!supabaseConfigured) {
      setChecking(false);
      setSession(false);
      return;
    }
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
      supabase.from('scam_reports').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('scam_reports').select('id', { count: 'exact', head: true }),
      supabase.from('scam_reports').select('id', { count: 'exact', head: true }).gte('created_at', dayAgo),
    ]);
    if (!recent.error) setRows((recent.data || []) as ReportRow[]);
    if (!all.error) setTotal(all.count ?? 0);
    if (!day.error) setLast24h(day.count ?? 0);
  };

  // Summary statistics: total scans recorded, and scans that came back HIGH.
  const loadStats = async () => {
    const [scans, flagged] = await Promise.all([
      supabase.from('scan_events').select('id', { count: 'exact', head: true }),
      supabase.from('scan_events').select('id', { count: 'exact', head: true }).eq('risk', 'high'),
    ]);
    if (!scans.error) setScanTotal(scans.count ?? 0);
    if (!flagged.error) setScanFlagged(flagged.count ?? 0);
  };

  const loadCampaigns = async () => {
    setClusters(null);
    const [rep, sum] = await Promise.all([
      supabase.from('scam_reports').select('artifact_hash, template_hash, artifact_kind, root_domain, region, risk, synthetic, created_at').order('created_at', { ascending: false }).limit(1000),
      supabase.from('campaign_summaries').select('*').order('created_at', { ascending: false }),
    ]);
    if (!rep.error) {
      const byHash = new Map<string, CampaignCluster>();
      const byTemplates = new Map<string, Set<string>>();
      for (const r of (rep.data || []) as ReportRow[]) {
        const c = byHash.get(r.artifact_hash) || {
          hash: r.artifact_hash, count: 0, kinds: [], variants: 0,
          regions: [],
          domain: r.root_domain, risk: r.risk, synthetic: r.synthetic, lastAt: r.created_at,
        };
        c.count += 1;
        if (!c.kinds.includes(r.artifact_kind)) c.kinds.push(r.artifact_kind);
        if (r.region && !c.regions.includes(r.region)) c.regions.push(r.region);
        if (!c.domain && r.root_domain) c.domain = r.root_domain;
        if (r.synthetic) c.synthetic = true;
        const tset = (byTemplates.get(r.artifact_hash) || new Set<string>());
        if (r.template_hash) tset.add(r.template_hash);
        byTemplates.set(r.artifact_hash, tset);
        byHash.set(r.artifact_hash, c);
      }
      setClusters([...byHash.values()].map((c) => ({ ...c, variants: byTemplates.get(c.hash)?.size || 0 })).sort((a, b) => b.count - a.count));
    }
    if (!sum.error) setSummaries((sum.data || []) as CampaignSummaryRow[]);
  };

  // Admin-only exact GPS points for hotspot analysis (canton level is what
  // the public sees; this is the fine-grained layer).
  const loadLocations = async () => {
    const { data } = await supabase.from('report_locations').select('artifact_hash, lat, lon, synthetic').order('created_at', { ascending: false }).limit(2000);
    setLocations((data || []) as LocationRow[]);
  };

  const loadProviderAlerts = async () => {
    setAlerts(null);
    const { data } = await supabase.from('provider_alerts').select('*').order('created_at', { ascending: false }).limit(50);
    setAlerts((data || []) as ProviderAlert[]);
  };

  useEffect(() => {
    if (session) {
      void loadRows();
      void loadCampaigns();
      void loadProviderAlerts();
      void loadStats();
      void loadLocations();
      setAlertPage(1);
      setCampaignPage(1);
    }
  }, [session]);

  const signIn = async (createAccount: boolean) => {
    if (!supabaseConfigured) {
      setError(t.adminNotConfigured);
      return;
    }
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
      setError(err2.status === 400 ? t.adminBadCredentials : err2.message);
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
      void loadCampaigns();
    }
  };

  const setTriage = async (id: string, status: TriageStatus, notes?: string) => {
    const update: { status: TriageStatus; notes?: string } = { status };
    if (notes !== undefined) update.notes = notes;
    const { error: err } = await supabase.from('scam_reports').update(update).eq('id', id);
    if (!err) {
      setRows((r) => (r ? r.map((x) => (x.id === id ? { ...x, status, notes: notes !== undefined ? notes : x.notes } : x)) : r));
    }
  };

  const buildFallbackSummary = (c: CampaignCluster, sLang: SummaryLang): string => {
    const domainPart = c.domain ? c.domain : '';
    const regionPart = c.regions.length
      ? ` (${c.regions.map((r) => REGIONS.find((x) => x.id === r)?.labels[sLang as Lang] || r).join(', ')})`
      : '';
    switch (sLang) {
      case 'fr':
        return `Plusieurs signalements${regionPart} concernent une campagne d'arnaque${domainPart ? ` impliquant ${domainPart}` : ''}. Vérifiez toujours l'expéditeur avant de payer.`;
      case 'de':
        return `Mehrere Meldungen${regionPart} betreffen eine Betrugskampagne${domainPart ? ` mit ${domainPart}` : ''}. Prüfen Sie immer den Absender vor einer Zahlung.`;
      case 'it':
        return `Diverse segnalazioni${regionPart} riguardano una campagna di truffa${domainPart ? ` che coinvolge ${domainPart}` : ''}. Verificate sempre il mittente prima di pagare.`;
      case 'en':
      default:
        return `Several reports${regionPart} involve a scam campaign${domainPart ? ` using ${domainPart}` : ''}. Always verify the sender before paying.`;
    }
  };

  const buildFacts = (c: CampaignCluster, sLang: SummaryLang): string => {
    const regionNames = c.regions.map((r) => REGIONS.find((x) => x.id === r)?.labels[sLang as Lang] || r).join(', ');
    return [
      `Campaign cluster: ${c.count} user reports.`,
      c.domain ? `Domain involved: ${c.domain}.` : `Artifact kinds: ${c.kinds.join(', ')}.`,
      c.regions.length ? `Regions: ${regionNames}.` : '',
      `Channels: ${c.kinds.join(', ')}.`,
      'Draft a short public warning summary for app users about this scam campaign: 2-3 sentences, calm, no percentages.',
    ].filter(Boolean).join(' ');
  };

  // Campaigns: draft a multilingual summary via Apertus, save, approve.
  const draftSummary = async (c: CampaignCluster, sLang: SummaryLang) => {
    setDraftingHash(c.hash);
    setDraftMsg(null);
    const text = await draftCampaignSummary(buildFacts(c, sLang), sLang);
    setDraftingHash(null);
    if (text) {
      setDraftText((d) => ({ ...d, [`${c.hash}:${sLang}`]: text }));
    } else {
      setDraftText((d) => ({ ...d, [`${c.hash}:${sLang}`]: buildFallbackSummary(c, sLang) }));
      setDraftMsg(t.cmpDraftFallback);
    }
  };

  const draftAllLanguages = async (c: CampaignCluster) => {
    setDraftingHash(c.hash);
    setDraftMsg(null);
    const results: Partial<Record<SummaryLang, string>> = {};
    let usedFallback = false;
    for (const sLang of SUMMARY_LANGS) {
      const text = await draftCampaignSummary(buildFacts(c, sLang), sLang);
      if (text) {
        results[sLang] = text;
      } else {
        results[sLang] = buildFallbackSummary(c, sLang);
        usedFallback = true;
      }
    }
    setDraftText((d) => {
      const next = { ...d };
      for (const sLang of SUMMARY_LANGS) {
        next[`${c.hash}:${sLang}`] = results[sLang] || '';
      }
      return next;
    });
    setDraftingHash(null);
    if (usedFallback) setDraftMsg(t.cmpDraftFallback);
  };

  const saveSummary = async (c: CampaignCluster, sLang: SummaryLang, approve: boolean) => {
    const text = (draftText[`${c.hash}:${sLang}`] || '').trim();
    if (!text) return;
    setDraftingHash(c.hash);
    const existing = summaries.find((s) => s.artifact_hash === c.hash && s.lang === sLang);
    const payload = { artifact_hash: c.hash, lang: sLang, summary: text, approved: approve };
    const { error: err } = existing
      ? await supabase.from('campaign_summaries').update({ summary: text, approved: approve }).eq('id', existing.id)
      : await supabase.from('campaign_summaries').insert(payload);
    setDraftingHash(null);
    if (!err) {
      setDraftMsg(t.cmpSaved);
      await loadCampaigns();
    }
  };

  const toggleApproved = async (s: CampaignSummaryRow) => {
    await supabase.from('campaign_summaries').update({ approved: !s.approved }).eq('id', s.id);
    await loadCampaigns();
  };

  // Workbench: seed synthetic demo data (a full campaign burst).
  const seedWave = async () => {
    setWorkBusy('seed');
    setWorkMsg(null);
    const campaigns = [
      { rootDomain: 'pay-lausanne-zonesecure.ch', kind: 'parking_url' as const, region: 'vaud', risk: 'high' },
      { rootDomain: 'postfacture-paiementexpress.ch', kind: 'url' as const, region: 'geneve', risk: 'high' },
    ];
    for (const c of campaigns) {
      for (let i = 0; i < 4; i++) {
        await submitReport({ kind: c.kind, rootDomain: c.rootDomain, region: c.region, risk: c.risk, synthetic: true });
      }
    }
    await Promise.all([loadRows(), loadProviderAlerts(), loadCampaigns()]);
    setWorkBusy(null);
    setWorkMsg(t.wbSeeded);
  };

  // Demo control (PRD FR-4.2): push reports toward one synthetic URL campaign
  // so it crosses the k >= 3 threshold live on the public radar.
  const simulateWave = async () => {
    setWorkBusy('sim');
    setWorkMsg(null);
    const target = SYNTHETIC_FRAUD_EVENTS.find((e) => e.artifactKey.startsWith('url:')) || SYNTHETIC_FRAUD_EVENTS[0];
    const domain = target.artifactKey.replace(/^url:/, '');
    const kind: 'parking_url' | 'url' = /park|pay/i.test(domain) ? 'parking_url' : 'url';
    for (let i = 0; i < 3; i++) {
      await submitReport({ kind, rootDomain: domain, region: target.region, risk: target.risk, synthetic: true });
    }
    await Promise.all([loadRows(), loadCampaigns()]);
    setWorkBusy(null);
    setWorkMsg(t.simulateDone);
  };

  const resetSynthetic = async () => {
    setWorkBusy('reset');
    setWorkMsg(null);
    const { error: err } = await supabase.from('scam_reports').delete().eq('synthetic', true);
    setWorkBusy(null);
    if (!err) {
      await Promise.all([loadRows(), loadCampaigns()]);
      setWorkMsg(t.wbReset);
    } else {
      setWorkMsg(err.message);
    }
  };

  const piiCheck = (): { ok: boolean; offending: number } => {
    // Verify no raw PII in admin views: artifact hashes must be 64-hex, no
    // names/IBANs/emails/phones in any row field we display.
    const list = rows || [];
    const bad = list.filter((r) =>
      !/^[0-9a-f]{64}$/.test(r.artifact_hash) ||
      /@|\+41|CH\d{2}[0-9]{6,}/i.test(`${r.root_domain || ''}${r.notes || ''}`),
    ).length;
    return { ok: bad === 0, offending: bad };
  };

  const createProviderAlert = async () => {
    if (!form.provider_name.trim() || !form.match_value.trim() || !form.reason.trim()) return;
    setWorkBusy('provider');
    const expires = new Date(Date.now() + Number(form.days || 7) * 24 * 3600 * 1000).toISOString();
    const { error: err } = await supabase.from('provider_alerts').insert({
      provider_name: form.provider_name.trim(),
      match_type: form.match_type,
      match_value: form.match_value.trim().toLowerCase(),
      region: form.region || null,
      severity: form.severity,
      reason: form.reason.trim(),
      expires_at: expires,
      active: true,
    });
    setWorkBusy(null);
    if (!err) {
      setShowForm(false);
      setForm({ provider_name: '', match_type: 'domain', match_value: '', region: '', severity: 'warning', reason: '', days: '7' });
      await loadProviderAlerts();
    }
  };

  const toggleProviderAlert = async (a: ProviderAlert) => {
    await supabase.from('provider_alerts').update({ active: !a.active }).eq('id', a.id);
    await loadProviderAlerts();
  };

  const deleteProviderAlert = async (id: string) => {
    await supabase.from('provider_alerts').delete().eq('id', id);
    await loadProviderAlerts();
  };

  if (checking) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <Loader2 className="animate-spin text-brand-400" size={32} />
      </div>
    );
  }

  if (!session) {
    if (!supabaseConfigured) {
      return (
        <div className="min-h-screen bg-slate-950 flex items-center justify-center px-4">
          <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-800 p-6 text-center">
            <ShieldAlert size={28} className="mx-auto text-brand-400 mb-3" />
            <p className="text-sm font-semibold text-slate-300 leading-snug">{t.adminNotConfigured}</p>
          </div>
        </div>
      );
    }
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
              className="w-full rounded-xl bg-brand-700 text-white font-bold py-3 disabled:opacity-40 hover:bg-brand-800 transition flex items-center justify-center gap-2"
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

  const filtered = (rows || []).filter((r) =>
    (filterKind === 'all' || r.artifact_kind === filterKind) &&
    (filterStatus === 'all' || r.status === filterStatus) &&
    (filterRegion === 'all' || r.region === filterRegion) &&
    (filterRisk === 'all' || r.risk === filterRisk) &&
    (!search.trim() || r.artifact_hash.includes(search.trim().toLowerCase()) || (r.root_domain || '').includes(search.trim().toLowerCase())),
  );
  const alertPageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safeAlertPage = Math.min(alertPage, alertPageCount);
  const campaignPageCount = Math.max(1, Math.ceil((clusters || []).length / PAGE_SIZE));
  const safeCampaignPage = Math.min(campaignPage, campaignPageCount);
  const pii = piiCheck();
  const statusLabel = (s: TriageStatus) =>
    s === 'new' ? t.statusNew : s === 'reviewing' ? t.statusReviewing : s === 'confirmed' ? t.statusConfirmed
      : s === 'escalated' ? t.statusEscalated : t.statusDismissed;

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="bg-slate-900 border-b border-slate-800 sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
          <ShieldAlert size={22} className="text-brand-400" />
          <h1 className="font-extrabold">{t.adminTitle}</h1>
          <button
            onClick={() => void signOut()}
            className="ml-auto flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-sm font-bold text-slate-300 hover:bg-slate-800 transition"
          >
            <LogOut size={15} /> {t.adminLogout}
          </button>
        </div>
        <div className="max-w-3xl mx-auto px-4 pb-3 flex flex-wrap gap-2">
          {([
            ['alerts', <Inbox key="i" size={15} />, t.tabAlerts],
            ['campaigns', <Layers key="c" size={15} />, t.tabCampaigns],
            ['workbench', <Database key="d" size={15} />, t.tabWorkbench],
            ['provider', <Megaphone key="m" size={15} />, t.tabProvider],
          ] as [Tab, React.ReactNode, string][]).map(([id, icon, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-bold transition ${tab === id ? 'bg-brand-700 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
            >
              {icon} {label}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-5">
        {/* ===== Alerts tab ===== */}
        {tab === 'alerts' && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1.5"><ScanLine size={13} /> {t.adminScanTotal}</p>
                <p className="mt-1 text-4xl font-extrabold text-sky-400">{scanTotal ?? '—'}</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1.5"><ShieldAlert size={13} /> {t.adminScanFlagged}</p>
                <p className="mt-1 text-4xl font-extrabold text-red-400">{scanFlagged ?? '—'}</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1.5"><BarChart3 size={13} /> {t.adminTotal}</p>
                <p className="mt-1 text-4xl font-extrabold text-brand-400">{total ?? '—'}</p>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400 flex items-center gap-1.5"><RefreshCw size={13} /> {t.adminLast24h}</p>
                <p className="mt-1 text-4xl font-extrabold text-amber-400">{last24h ?? '—'}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <select value={filterKind} onChange={(e) => setFilterKind(e.target.value)} className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm font-semibold">
                <option value="all">{t.filterAllKinds}</option>
                <option value="qr_bill">qr_bill</option>
                <option value="parking_url">parking_url</option>
                <option value="url">url</option>
                <option value="sms">sms</option>
                <option value="voice">voice</option>
              </select>
              <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm font-semibold">
                <option value="all">{t.filterAllStatus}</option>
                {ALL_STATUS.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
              </select>
              <select value={filterRegion} onChange={(e) => setFilterRegion(e.target.value)} className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm font-semibold">
                <option value="all">{t.paAllRegions}</option>
                {REGIONS.map((r) => <option key={r.id} value={r.id}>{r.labels[lang]}</option>)}
              </select>
              <select value={filterRisk} onChange={(e) => setFilterRisk(e.target.value)} className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm font-semibold">
                <option value="all">{t.filterAllRisks}</option>
                <option value="low">LOW</option>
                <option value="uncertain">UNCERTAIN</option>
                <option value="high">HIGH</option>
              </select>
              <button onClick={() => void loadRows()} className="ml-auto p-2 rounded-lg hover:bg-slate-800 transition" aria-label="refresh">
                <RefreshCw size={18} />
              </button>
            </div>

            {rows === null && <Loader2 className="animate-spin text-brand-400 mx-auto mt-8" size={28} />}
            {rows !== null && filtered.length === 0 && <p className="text-slate-400 font-semibold">{t.adminEmpty}</p>}

            <div className="space-y-2">
              {filtered.slice((safeAlertPage - 1) * PAGE_SIZE, safeAlertPage * PAGE_SIZE).map((r) => {
                const region = REGIONS.find((x) => x.id === r.region);
                return (
                  <div key={r.id} className="rounded-xl bg-slate-900 border border-slate-800 p-4 space-y-2">
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-xs text-slate-400 truncate">{r.artifact_hash.slice(0, 20)}…</p>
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
                          {r.synthetic && <span className="ml-2 rounded-full px-2 py-0.5 text-xs bg-violet-500/20 text-violet-300">{t.syntheticTag}</span>}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {region ? region.labels[lang] : '—'} · {new Date(r.created_at).toLocaleDateString()}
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
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ALL_STATUS.map((s) => (
                        <button
                          key={s}
                          onClick={() => void setTriage(r.id, s)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                            r.status === s ? STATUS_STYLE[s] : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                          }`}
                        >
                          {statusLabel(s)}
                        </button>
                      ))}
                      <button
                        onClick={() => { setNotesFor(notesFor === r.id ? null : r.id); setNotesDraft(r.notes || ''); }}
                        className="ml-auto flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold bg-slate-800 text-slate-300 hover:bg-slate-700 transition"
                      >
                        <Eye size={12} /> {t.notesButton}
                      </button>
                    </div>
                    {notesFor === r.id && (
                      <div>
                        <textarea
                          value={notesDraft}
                          onChange={(e) => setNotesDraft(e.target.value)}
                          rows={2}
                          placeholder={t.notesPlaceholder}
                          className="w-full rounded-lg bg-slate-800 border border-slate-700 p-2 text-sm"
                        />
                        <button
                          onClick={() => { void setTriage(r.id, r.status, notesDraft); setNotesFor(null); }}
                          className="mt-1 flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-bold hover:bg-brand-800 transition"
                        >
                          <CheckCircle2 size={13} /> {t.notesSave}
                        </button>
                      </div>
                    )}
                    {r.notes && notesFor !== r.id && (
                      <p className="text-xs text-slate-400 italic"><XCircle size={11} className="inline mr-1 -mt-0.5" />{r.notes}</p>
                    )}
                  </div>
                );
              })}
            </div>

            {filtered.length > PAGE_SIZE && (
              <div className="flex items-center justify-center gap-4 pb-16">
                <button
                  onClick={() => setAlertPage((p) => Math.max(1, p - 1))}
                  disabled={safeAlertPage <= 1}
                  className="p-2 rounded-lg bg-slate-800 text-slate-300 disabled:opacity-30 hover:bg-slate-700 transition"
                  aria-label={t.prevPage}
                >
                  <ChevronLeft size={18} />
                </button>
                <span className="text-sm font-bold text-slate-400">
                  {t.pageOf.replace('{n}', String(safeAlertPage)).replace('{total}', String(alertPageCount))}
                </span>
                <button
                  onClick={() => setAlertPage((p) => Math.min(alertPageCount, p + 1))}
                  disabled={safeAlertPage >= alertPageCount}
                  className="p-2 rounded-lg bg-slate-800 text-slate-300 disabled:opacity-30 hover:bg-slate-700 transition"
                  aria-label={t.nextPage}
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            )}
          </>
        )}

        {/* ===== Campaigns tab ===== */}
        {tab === 'campaigns' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-500 flex items-start gap-1.5"><Layers size={13} className="mt-0.5 flex-shrink-0" /> {t.cmpHint}</p>
            {locations !== null && locations.length > 0 && (
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <h3 className="font-extrabold text-sm flex items-center gap-2 mb-2">
                  <MapPin size={15} className="text-orange-400" /> {t.wbHotspots}
                </h3>
                <SwitzerlandMap
                  lang={lang}
                  counts={{}}
                  points={Object.entries(
                    locations.reduce<Record<string, { lat: number; lon: number; count: number }>>((acc, l) => {
                      const k = `${l.lat.toFixed(3)}:${l.lon.toFixed(3)}`;
                      acc[k] = acc[k] || { lat: l.lat, lon: l.lon, count: 0 };
                      acc[k].count += 1;
                      return acc;
                    }, {}),
                  ).map(([, v]) => v)}
                />
                <p className="mt-2 text-xs text-slate-500">{t.wbHotspotsHint.replace('{n}', String(locations.length))}</p>
              </div>
            )}
            {draftMsg && <p className="text-sm font-semibold text-brand-300">{draftMsg}</p>}
            {clusters === null && <Loader2 className="animate-spin text-brand-400 mx-auto mt-8" size={28} />}
            {clusters !== null && clusters.length === 0 && <p className="text-slate-400 font-semibold">{t.cmpEmpty}</p>}
            {clusters !== null && clusters.slice((safeCampaignPage - 1) * PAGE_SIZE, safeCampaignPage * PAGE_SIZE).map((c) => {
              const sLang = draftLang[c.hash] || 'fr';
              const key = `${c.hash}:${sLang}`;
              const clusterSummaries = summaries.filter((s) => s.artifact_hash === c.hash);
              const reached = c.count >= 3;
              return (
                <div key={c.hash} className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-sm">
                        {c.count} {t.cmpClusterReports}
                        {c.variants > 1 && <span className="ml-2 rounded-full bg-amber-500/20 text-amber-300 px-2 py-0.5 text-xs font-bold">{c.variants} {t.cmpVariants}</span>}
                        {c.domain && <span className="text-brand-400"> · {c.domain}</span>}
                      </p>
                      <p className="text-xs text-slate-500 font-mono truncate">{c.hash.slice(0, 24)}…</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${reached ? 'bg-red-500/20 text-red-300' : 'bg-slate-700/50 text-slate-400'}`}>
                          {reached ? t.cmpThresholdReached : t.cmpThresholdPending}
                        </span>
                        {c.kinds.map((k) => <span key={k} className="rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-300">{k}</span>)}
                        {c.regions.map((r) => {
                          const reg = REGIONS.find((x) => x.id === r);
                          return reg ? <span key={r} className="rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-300">{reg.labels[lang]}</span> : null;
                        })}
                        {c.synthetic && <span className="rounded-full px-2 py-0.5 text-xs bg-violet-500/20 text-violet-300">{t.syntheticTag}</span>}
                      </div>
                    </div>
                    <span className="text-xs text-slate-500 flex-shrink-0">{new Date(c.lastAt).toLocaleDateString()}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={sLang}
                      onChange={(e) => setDraftLang((d) => ({ ...d, [c.hash]: e.target.value as SummaryLang }))}
                      className="rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs font-bold"
                      aria-label={t.cmpLangLabel}
                    >
                      {SUMMARY_LANGS.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}
                    </select>
                    <button
                      onClick={() => void draftSummary(c, sLang)}
                      disabled={draftingHash === c.hash}
                      className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold hover:bg-slate-700 transition disabled:opacity-40"
                    >
                      {draftingHash === c.hash ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />} {t.cmpDraftButton}
                    </button>
                    <button
                      onClick={() => void draftAllLanguages(c)}
                      disabled={draftingHash === c.hash}
                      className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold hover:bg-slate-700 transition disabled:opacity-40"
                    >
                      {draftingHash === c.hash ? <Loader2 size={13} className="animate-spin" /> : <Layers size={13} />} {t.cmpDraftAll}
                    </button>
                    {draftingHash === c.hash && <span className="text-xs text-slate-400">{t.cmpDrafting}</span>}
                  </div>

                  <textarea
                    value={draftText[key] ?? clusterSummaries.find((s) => s.lang === sLang)?.summary ?? ''}
                    onChange={(e) => setDraftText((d) => ({ ...d, [key]: e.target.value }))}
                    rows={3}
                    placeholder={t.cmpDraftPlaceholder}
                    className="w-full rounded-lg bg-slate-800 border border-slate-700 p-2.5 text-sm"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => void saveSummary(c, sLang, false)}
                      disabled={draftingHash === c.hash || !(draftText[key] ?? '').trim()}
                      className="flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-bold hover:bg-brand-800 transition disabled:opacity-40"
                    >
                      <CheckCircle2 size={13} /> {t.cmpSave}
                    </button>
                    {clusterSummaries.filter((s) => s.lang === sLang).map((s) => (
                      <button
                        key={s.id}
                        onClick={() => void toggleApproved(s)}
                        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${s.approved ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
                      >
                        <ThumbsUp size={13} /> {s.approved ? t.cmpApproved : t.cmpApprove} · {s.lang.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}

            {clusters !== null && clusters.length > PAGE_SIZE && (
              <div className="flex items-center justify-center gap-4">
                <button
                  onClick={() => setCampaignPage((p) => Math.max(1, p - 1))}
                  disabled={safeCampaignPage <= 1}
                  className="p-2 rounded-lg bg-slate-800 text-slate-300 disabled:opacity-30 hover:bg-slate-700 transition"
                  aria-label={t.prevPage}
                >
                  <ChevronLeft size={18} />
                </button>
                <span className="text-sm font-bold text-slate-400">
                  {t.pageOf.replace('{n}', String(safeCampaignPage)).replace('{total}', String(campaignPageCount))}
                </span>
                <button
                  onClick={() => setCampaignPage((p) => Math.min(campaignPageCount, p + 1))}
                  disabled={safeCampaignPage >= campaignPageCount}
                  className="p-2 rounded-lg bg-slate-800 text-slate-300 disabled:opacity-30 hover:bg-slate-700 transition"
                  aria-label={t.nextPage}
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            )}
          </div>
        )}

        {/* ===== Data Workbench tab ===== */}
        {tab === 'workbench' && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
              <h3 className="font-extrabold flex items-center gap-2"><Sparkles size={18} className="text-amber-400" /> {t.wbDemoTools}</h3>
              <p className="text-xs text-slate-500 leading-snug">{t.simulateHelp}</p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => void seedWave()}
                  disabled={workBusy !== null}
                  className="flex items-center justify-center gap-2 rounded-xl bg-brand-700 text-white font-bold py-3 disabled:opacity-40 hover:bg-brand-800 transition text-sm"
                >
                  {workBusy === 'seed' ? <Loader2 size={16} className="animate-spin" /> : <Waves size={16} />} {t.wbSeed}
                </button>
                <button
                  onClick={() => void simulateWave()}
                  disabled={workBusy !== null}
                  className="flex items-center justify-center gap-2 rounded-xl bg-amber-600 text-white font-bold py-3 disabled:opacity-40 hover:bg-amber-500 transition text-sm"
                >
                  {workBusy === 'sim' ? <Loader2 size={16} className="animate-spin" /> : <Zap size={16} />} {t.simulateButton}
                </button>
                <button
                  onClick={() => void resetSynthetic()}
                  disabled={workBusy !== null}
                  className="flex items-center justify-center gap-2 rounded-xl border border-red-500/50 text-red-300 font-bold py-3 disabled:opacity-40 hover:bg-red-500/10 transition text-sm"
                >
                  {workBusy === 'reset' ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} {t.wbResetButton}
                </button>
              </div>
              {workMsg && <p className="text-sm font-semibold text-brand-300">{workMsg}</p>}
            </div>

            <div className={`rounded-2xl border-2 p-5 ${pii.ok ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-red-500/60 bg-red-500/10'}`}>
              <h3 className="font-extrabold flex items-center gap-2">
                {pii.ok ? <CheckCircle2 size={18} className="text-emerald-400" /> : <XCircle size={18} className="text-red-400" />} {t.wbPiiCheck}
              </h3>
              <p className="mt-1.5 text-sm text-slate-300 leading-snug">
                {pii.ok ? t.wbPiiOk : t.wbPiiBad.replace('{n}', String(pii.offending))}
              </p>
            </div>

            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
              <div className="relative">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.wbSearch}
                  className="w-full rounded-xl bg-slate-800 border border-slate-700 pl-10 pr-4 py-3 text-sm"
                />
              </div>
              <p className="text-xs text-slate-500">{t.wbSearchHint}</p>
            </div>
          </div>
        )}

        {/* ===== Provider alerts tab ===== */}
        {tab === 'provider' && (
          <div className="space-y-4">
            <button
              onClick={() => setShowForm((v) => !v)}
              className="flex items-center gap-2 rounded-xl bg-brand-700 text-white font-bold px-4 py-3 hover:bg-brand-800 transition text-sm"
            >
              <Plus size={16} /> {t.paCreate}
            </button>

            {showForm && (
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3 animate-pop">
                <input
                  value={form.provider_name}
                  onChange={(e) => setForm({ ...form, provider_name: e.target.value })}
                  placeholder={t.paName}
                  className="w-full rounded-xl bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select value={form.match_type} onChange={(e) => setForm({ ...form, match_type: e.target.value })} className="rounded-xl bg-slate-800 border border-slate-700 px-3 py-2.5 text-sm">
                    <option value="domain">{t.paMatchDomain}</option>
                    <option value="iid">{t.paMatchIid}</option>
                  </select>
                  <input
                    value={form.match_value}
                    onChange={(e) => setForm({ ...form, match_value: e.target.value })}
                    placeholder={form.match_type === 'domain' ? 'pay-example.ch' : '09000'}
                    className="rounded-xl bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <select value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} className="rounded-xl bg-slate-800 border border-slate-700 px-3 py-2.5 text-sm">
                    <option value="">{t.paAllRegions}</option>
                    {REGIONS.map((r) => <option key={r.id} value={r.id}>{r.labels[lang]}</option>)}
                  </select>
                  <select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value })} className="rounded-xl bg-slate-800 border border-slate-700 px-3 py-2.5 text-sm">
                    <option value="info">{t.paSeverityInfo}</option>
                    <option value="warning">{t.paSeverityWarning}</option>
                    <option value="high">{t.paSeverityHigh}</option>
                  </select>
                  <input
                    type="number"
                    min="1"
                    value={form.days}
                    onChange={(e) => setForm({ ...form, days: e.target.value })}
                    className="rounded-xl bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm"
                    aria-label={t.paDays}
                  />
                </div>
                <textarea
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  rows={2}
                  placeholder={t.paReason}
                  className="w-full rounded-xl bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm"
                />
                <button
                  onClick={() => void createProviderAlert()}
                  disabled={workBusy !== null || !form.provider_name.trim() || !form.match_value.trim() || !form.reason.trim()}
                  className="w-full rounded-xl bg-brand-700 text-white font-bold py-3 disabled:opacity-40 hover:bg-brand-800 transition text-sm"
                >
                  {workBusy === 'provider' ? <Loader2 size={16} className="animate-spin mx-auto" /> : t.paPublish}
                </button>
              </div>
            )}

            {alerts === null && <Loader2 className="animate-spin text-brand-400 mx-auto mt-8" size={28} />}
            {alerts !== null && alerts.length === 0 && <p className="text-slate-400 font-semibold">{t.paEmpty}</p>}

            {alerts !== null && alerts.map((a) => {
              const expired = a.expires_at <= new Date().toISOString();
              return (
                <div key={a.id} className={`rounded-xl border p-4 space-y-2 ${a.active && !expired ? 'bg-slate-900 border-amber-500/40' : 'bg-slate-900/50 border-slate-800 opacity-60'}`}>
                  <div className="flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm">{a.provider_name}</p>
                      <p className="text-xs text-slate-400 font-mono truncate">{a.match_type}: {a.match_value}</p>
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                      a.severity === 'high' ? 'bg-red-500/20 text-red-300' : a.severity === 'warning' ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-500/20 text-slate-300'
                    }`}>{a.severity}</span>
                  </div>
                  <p className="text-sm text-slate-300 leading-snug">{a.reason}</p>
                  <p className="text-xs text-slate-500">{t.providerAlertExpiry}: {new Date(a.expires_at).toLocaleString()}{expired && ` · ${t.paExpired}`}</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => void toggleProviderAlert(a)}
                      className="flex-1 rounded-lg bg-slate-800 px-3 py-2 text-xs font-bold hover:bg-slate-700 transition"
                    >
                      {a.active ? t.paDeactivate : t.paActivate}
                    </button>
                    <button
                      onClick={() => void deleteProviderAlert(a.id)}
                      className="rounded-lg px-3 py-2 text-xs font-bold text-red-400 hover:bg-red-500/10 transition"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <button
        onClick={() => navigate('/scan')}
        className="fixed bottom-4 right-4 rounded-full bg-brand-700 text-white font-bold px-5 py-3 shadow-lg hover:bg-brand-800 transition text-sm"
      >
        {dict[lang].appName}
      </button>
    </div>
  );
}
