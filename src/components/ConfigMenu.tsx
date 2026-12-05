import { useEffect, useRef, useState } from 'react';
import { Settings, ShieldCheck } from 'lucide-react';
import { LANGS, type Dict, type Lang } from '../lib/i18n';
import { setConsent, useConsent } from '../lib/consent';

export default function ConfigMenu({
  t,
  lang,
  onLangChange,
}: {
  t: Dict;
  lang: Lang;
  onLangChange: (l: Lang) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const consent = useConsent();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative ml-auto">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={t.settingsLabel}
        aria-expanded={open}
        aria-haspopup="true"
        className="relative rounded-xl bg-brand-800/70 border border-brand-600 p-3 text-white hover:bg-brand-700 transition"
      >
        <Settings size={20} />
        {consent === null && (
          <span
            className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-verdict-caution border-2 border-brand-950"
            title={t.consentStatusOff}
          />
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] max-h-[70dvh] overflow-y-auto rounded-2xl bg-white text-slate-900 shadow-xl border border-slate-200 p-4 z-50">
          <label className="block text-sm font-bold uppercase tracking-wide text-slate-500">
            {t.languageLabel}
          </label>
          <select
            value={lang}
            onChange={(e) => onLangChange(e.target.value as Lang)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 text-base font-semibold bg-white"
            aria-label={t.languageLabel}
          >
            {LANGS.map((l) => (
              <option key={l.id} value={l.id}>{l.label}</option>
            ))}
          </select>

          <div className="mt-4 border-t border-slate-200 pt-4">
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} className={consent ? 'text-verdict-safe' : 'text-slate-400'} />
              <p className="text-sm font-bold text-slate-900">
                {consent ? t.consentStatusOn : t.consentStatusOff}
              </p>
            </div>
            <p className="mt-2 text-sm text-slate-600 leading-snug">{t.consentBody}</p>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                onClick={() => setConsent(true)}
                className={`rounded-xl font-bold py-3.5 text-base transition active:scale-[0.99] ${
                  consent ? 'bg-verdict-safe text-white' : 'bg-white border-2 border-slate-300 text-slate-800 hover:border-verdict-safe'
                }`}
              >
                {t.consentAllow}
              </button>
              <button
                onClick={() => setConsent(false)}
                className={`rounded-xl font-bold py-3.5 text-base transition active:scale-[0.99] ${
                  consent === false ? 'bg-slate-700 text-white' : 'bg-white border-2 border-slate-300 text-slate-800 hover:border-slate-500'
                }`}
              >
                {t.consentDeny}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
