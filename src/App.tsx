import { HashRouter, Route, Routes, useLocation, useNavigate, Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import {
  Wifi, WifiOff, ScanLine, Radar as RadarIcon, Target, Info,
} from 'lucide-react';
import ConfigMenu from './components/ConfigMenu';
import ConsentScreen from './components/ConsentScreen';
import { setConsent, useConsent } from './lib/consent';
import { LANG_IDS, dict, type Lang } from './lib/i18n';
import ScanView from './views/ScanView';
import RadarView from './views/RadarView';
import InfoView from './views/InfoView';
import AdminView from './views/AdminView';
import ScamGym from './components/ScamGym';
import EscalationSheet from './components/EscalationSheet';
import { langFromPath } from './lib/langFromPath';

interface EvidenceState {
  date: string;
  kind: string;
  risk: string;
  flags: string[];
  reasons: string[];
  artifactHash: string;
  iban?: string;
  rootDomain?: string | null;
  lang?: Lang;
}

const EVIDENCE_KEY = 'vigie:evidence';

function readStoredEvidence(): EvidenceState | null {
  try {
    const raw = sessionStorage.getItem(EVIDENCE_KEY);
    return raw ? (JSON.parse(raw) as EvidenceState) : null;
  } catch {
    return null;
  }
}

function DataflowView() {
  return (
    <div className="min-h-screen bg-white">
      <iframe
        src="/dataflow.html"
        title="Data flow"
        className="w-full h-[100dvh] border-0"
      />
    </div>
  );
}

function EscalatePage() {
  const location = useLocation();
  // Refresh/back loses location.state — fall back to the sessionStorage copy
  // ScanView writes before navigating, and honour the evidence's own language.
  // ScanView clears EVIDENCE_KEY when starting a new scan or resetting.
  const state = (location.state as EvidenceState | null) ?? readStoredEvidence();
  const lang = state?.lang && (LANG_IDS as string[]).includes(state.lang) ? state.lang : langFromPath(location.pathname);
  const t = dict[lang];

  if (!state) return <Navigate to="/" replace />;

  return (
    <div className="min-h-screen bg-surface-muted">
      <main className="max-w-xl mx-auto px-4 py-8">
        <EscalationSheet t={t} summary={state} onClose={() => history.back()} />
      </main>
    </div>
  );
}

type View = 'scan' | 'radar' | 'gym' | 'info';

function viewFromPath(pathname: string, base: string): View {
  const sub = pathname.startsWith(base) ? pathname.slice(base.length) : pathname;
  if (sub.startsWith('/radar')) return 'radar';
  if (sub.startsWith('/gym')) return 'gym';
  if (sub.startsWith('/info')) return 'info';
  return 'scan';
}

function Shell() {
  const location = useLocation();
  const navigate = useNavigate();
  const lang = langFromPath(location.pathname);
  const t = dict[lang];
  const base = `/${lang}`;
  const view = viewFromPath(location.pathname, base);
  const consent = useConsent();
  const [online, setOnline] = useState(navigator.onLine);

  // Keep <html lang> in sync so screen readers and hyphenation follow the UI language.
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  useEffect(() => {
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;

    navigator.serviceWorker.register('/sw.js').catch(() => {});

    let reloading = false;
    const checkForUpdate = async () => {
      if (reloading) return;
      try {
        const res = await fetch('/version.json', { cache: 'no-store' });
        if (!res.ok) return;
        const { buildId } = await res.json();
        if (!buildId || buildId === __APP_BUILD_ID__) return;

        reloading = true;
        const reg = await navigator.serviceWorker.getRegistration();
        await reg?.update().catch(() => {});
        // Wait for the new worker to take control before reloading.
        if (navigator.serviceWorker.controller) {
          await new Promise<void>((resolve) => {
            navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true });
            setTimeout(resolve, 3000);
          });
        }
        window.location.reload();
      } catch {
        // Offline or transient error — try again on next check.
      }
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') checkForUpdate();
    };

    const interval = setInterval(checkForUpdate, 60_000);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', checkForUpdate);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', checkForUpdate);
    };
  }, []);

  if (location.pathname.endsWith('/dataflow')) return <DataflowView />;
  if (location.pathname.endsWith('/escalate')) return <EscalatePage />;
  if (location.pathname.endsWith('/admin')) return <AdminView />;

  const tabs = [
    { id: 'scan', label: t.scanTab, icon: ScanLine, path: `${base}/scan` },
    { id: 'radar', label: t.radarTab, icon: RadarIcon, path: `${base}/radar` },
    { id: 'gym', label: t.gymTab, icon: Target, path: `${base}/gym` },
    { id: 'info', label: t.infoTab, icon: Info, path: `${base}/info` },
  ] as const;

  return (
    <div className="min-h-screen bg-surface-muted">
      <header className="tcs-header bg-tcs-blue text-white sm:sticky sm:top-0 z-40 border-b border-white/15">
        <div className="max-w-xl mx-auto px-4 pt-4 pb-3 flex flex-wrap items-center gap-x-2.5 gap-y-2">
          <div className="w-10 h-10 rounded-[10px] bg-tcs-blue border border-white/25 flex items-center justify-center flex-shrink-0" aria-hidden="true">
            <svg viewBox="0 0 36 36" className="w-8 h-8">
              <circle cx="18" cy="18" r="12" fill="none" stroke="#ffeb00" strokeWidth="4" />
              <circle cx="18" cy="18" r="4" fill="#ffeb00" />
            </svg>
          </div>
          <div className="min-w-0 flex-1 basis-36">
            <h1 className="font-display text-2xl font-extrabold leading-tight">{t.appName}</h1>
            <p className="hidden min-[400px]:block text-sm text-white/85 truncate">{t.tagline}</p>
          </div>
          <ConfigMenu
            t={t}
            lang={lang}
            onLangChange={(l) => navigate(`/${l}/${view}`, { replace: true })}
          />
          <span className={`flex items-center gap-1 text-sm font-bold px-2.5 py-1 rounded-full ${!online ? 'bg-tcs-yellow text-ink' : 'bg-white/15 text-white border border-white/30'}`}>
            {!online ? <WifiOff size={12} /> : <Wifi size={12} />}
            {!online ? t.offline : t.online}
          </span>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 py-5 pb-28">
        {view === 'scan' && (consent === null ? (
          <ConsentScreen t={t} onChoose={(choice) => setConsent(choice === 'yes')} />
        ) : (
          <ScanView lang={lang} />
        ))}
        {view === 'radar' && <RadarView lang={lang} t={t} />}
        {view === 'gym' && <ScamGym lang={lang} t={t} />}
        {view === 'info' && <InfoView t={t} lang={lang} />}
      </main>

      <nav className="fixed bottom-0 inset-x-0 z-40 bg-surface border-t-2 border-border" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="max-w-xl mx-auto grid grid-cols-4">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = view === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => navigate(tab.path)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-1 min-h-[68px] py-2.5 px-1 text-sm font-bold transition min-w-0 ${active ? 'bg-tcs-yellow text-ink' : 'bg-surface text-ink hover:bg-surface-muted'}`}
              >
                <Icon size={26} className="text-tcs-blue flex-shrink-0" strokeWidth={active ? 2.4 : 2} />
                <span className="whitespace-normal break-words max-w-full leading-tight text-center">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="*" element={<Shell />} />
      </Routes>
    </HashRouter>
  );
}
