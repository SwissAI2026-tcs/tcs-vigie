import { useEffect, useRef, useState } from 'react';
import { Settings, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { LANGS, type Dict, type Lang } from '../lib/i18n';
import { setConsent, useConsent } from '../lib/consent';
import { setVoiceMode, useVoiceMode } from '../lib/voice';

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
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const consent = useConsent();
  const voiceMode = useVoiceMode();

  // Position the panel in the viewport, not relative to the trigger: on
  // narrow screens a right-anchored dropdown renders off-canvas.
  useEffect(() => {
    if (!open || !btnRef.current) return;
    const r = btnRef.current.getBoundingClientRect();
    const w = Math.min(320, window.innerWidth - 16);
    const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8));
    setPos({ left, top: r.bottom + 8 });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onScroll = () => setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative ml-auto">
      <button
        ref={btnRef}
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

      {open && pos && (
        <div
          className="fixed z-50 overflow-y-auto rounded-2xl bg-white text-slate-900 shadow-xl border border-slate-200 p-4"
          style={{ left: pos.left, top: pos.top, width: 'min(20rem, calc(100vw - 1rem))', maxHeight: '70dvh' }}
        >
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
            <button
              type="button"
              role="switch"
              aria-checked={voiceMode}
              onClick={() => setVoiceMode(!voiceMode)}
              className="flex w-full items-center justify-between gap-3 rounded-xl py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                {voiceMode ? (
                  <Volume2 size={18} className="text-brand-700 flex-shrink-0" />
                ) : (
                  <VolumeX size={18} className="text-slate-400 flex-shrink-0" />
                )}
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-slate-900">{t.voiceModeLabel}</span>
                  <span className="block text-sm text-slate-600">{voiceMode ? t.voiceModeOn : t.voiceModeOff}</span>
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-7 w-12 flex-shrink-0 items-center rounded-full transition-colors ${
                  voiceMode ? 'bg-brand-700' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    voiceMode ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          </div>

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
