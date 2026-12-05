import { useEffect, useRef, useState } from 'react';
import { Bell, BellOff, Check, Languages, Settings, Share2, Volume2, VolumeX } from 'lucide-react';
import { LANGS, formatConsentDate, type Dict, type Lang } from '../lib/i18n';
import { setConsent, useConsent, useConsentRecord } from '../lib/consent';
import { setVoiceMode, useVoiceMode } from '../lib/voice';
import { setSoundFx, useSoundFx } from '../lib/audioFeedback';
import { REGIONS } from '../lib/privacy';
import { setDefaultRegion, useDefaultRegion } from '../lib/region';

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
  const consentRecord = useConsentRecord();
  const voiceMode = useVoiceMode();
  const soundFx = useSoundFx();
  const defaultRegion = useDefaultRegion();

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
    const onScroll = (e: Event) => {
      if (ref.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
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
        className="relative rounded-[12px] bg-white border-2 border-white p-2.5 text-tcs-blue hover:bg-tcs-yellow hover:text-ink transition"
      >
        <Settings size={20} />
        {consent === null && (
          <span
            className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-tcs-yellow border-2 border-tcs-blue"
            title={t.consentStatusOff}
          />
        )}
      </button>

      {open && pos && (
        <div
          className="fixed z-50 overflow-y-auto rounded-[16px] bg-surface text-ink shadow-xl border-2 border-border p-4"
          style={{ left: pos.left, top: pos.top, width: 'min(20rem, calc(100vw - 1rem))', maxHeight: '70dvh' }}
        >
          <label className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-slate-600">
            <Languages size={16} className="text-tcs-blue flex-shrink-0" />
            <span>{t.languageLabel}</span>
          </label>
          <select
            value={lang}
            onChange={(e) => onLangChange(e.target.value as Lang)}
            className="mt-1 w-full rounded-[12px] border-2 border-border px-3 py-3 text-base font-semibold bg-surface text-ink"
            aria-label={t.languageLabel}
          >
            {LANGS.map((l) => (
              <option key={l.id} value={l.id}>{l.label}</option>
            ))}
          </select>

          <div className="mt-4 border-t border-border pt-4">
            <label htmlFor="config-default-region" className="block text-sm font-bold uppercase tracking-wide text-slate-600">
              {t.defaultRegionLabel}
            </label>
            <select
              id="config-default-region"
              value={defaultRegion}
              onChange={(e) => setDefaultRegion(e.target.value)}
              className="mt-1 w-full rounded-[12px] border-2 border-border px-3 py-3 text-base font-semibold bg-surface text-ink"
            >
              <option value="">{t.defaultRegionNone}</option>
              {REGIONS.map((r) => (
                <option key={r.id} value={r.id}>{r.labels[lang]}</option>
              ))}
            </select>
          </div>

          <div className="mt-4 border-t border-border pt-4">
            <button
              type="button"
              role="switch"
              aria-checked={voiceMode}
              onClick={() => setVoiceMode(!voiceMode)}
              className="flex w-full items-center justify-between gap-3 rounded-xl py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tcs-blue"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                {voiceMode ? (
                  <Volume2 size={18} className="text-tcs-blue flex-shrink-0" />
                ) : (
                  <VolumeX size={18} className="text-slate-500 flex-shrink-0" />
                )}
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-ink">{t.voiceModeLabel}</span>
                  <span className="block text-sm text-slate-600">{voiceMode ? t.voiceModeOn : t.voiceModeOff}</span>
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-7 w-12 flex-shrink-0 items-center rounded-full transition-colors ${
                  voiceMode ? 'bg-tcs-blue' : 'bg-slate-300'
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

          <div className="mt-4 border-t border-border pt-4">
            <button
              type="button"
              role="switch"
              aria-checked={soundFx}
              onClick={() => setSoundFx(!soundFx)}
              className="flex w-full items-center justify-between gap-3 rounded-xl py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tcs-blue"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                {soundFx ? (
                  <Bell size={18} className="text-tcs-blue flex-shrink-0" />
                ) : (
                  <BellOff size={18} className="text-slate-500 flex-shrink-0" />
                )}
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-ink">{t.soundFxLabel}</span>
                  <span className="block text-sm text-slate-600">{soundFx ? t.soundFxOn : t.soundFxOff}</span>
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-7 w-12 flex-shrink-0 items-center rounded-full transition-colors ${
                  soundFx ? 'bg-tcs-blue' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    soundFx ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          </div>

          <div className="mt-4 border-t border-border pt-4">
            <div className="flex items-center gap-2">
              <Share2 size={18} className={consent ? 'text-tcs-blue flex-shrink-0' : 'text-slate-500 flex-shrink-0'} />
              <p className="text-sm font-bold text-ink">
                {consent ? t.consentStatusOn : t.consentStatusOff}
              </p>
            </div>
            <p className="mt-2 text-sm text-slate-600 leading-snug">{t.consentBody}</p>
            {consentRecord && (
              <p className="mt-1.5 text-sm text-slate-600 leading-snug">
                {t.consentDecidedOn.replace('{date}', formatConsentDate(consentRecord.decidedAt, lang))}
              </p>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                onClick={() => setConsent(true)}
                className={`flex items-center justify-center gap-1.5 rounded-[12px] font-bold py-3.5 px-2 text-base transition active:scale-[0.99] ${
                  consent ? 'border-[3px] border-tcs-blue bg-tcs-yellow text-ink' : 'border-2 border-border bg-surface text-ink hover:border-tcs-blue'
                }`}
              >
                <span>{t.consentAllow}</span>
                {consent ? <Check size={18} className="text-tcs-blue flex-shrink-0" /> : null}
              </button>
              <button
                onClick={() => setConsent(false)}
                className={`flex items-center justify-center gap-1.5 rounded-[12px] font-bold py-3.5 px-2 text-base transition active:scale-[0.99] ${
                  consent === false ? 'border-[3px] border-tcs-blue bg-tcs-yellow text-ink' : 'border-2 border-border bg-surface text-ink hover:border-tcs-blue'
                }`}
              >
                <span>{t.consentDeny}</span>
                {consent === false ? <Check size={18} className="text-tcs-blue flex-shrink-0" /> : null}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
