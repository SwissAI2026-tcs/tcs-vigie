import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ExternalLink, Info, OctagonX, Shield, Smartphone, TriangleAlert, Volume2, VolumeX } from 'lucide-react';
import type { Dict } from '../lib/i18n';
import { langFromPath } from '../lib/langFromPath';
import { loadSnapshot } from '../lib/threatSnapshot';
import { threatListsUpdatedLabel } from '../lib/feedDate';
import type { RiskResult } from '../lib/risk';
import { nextSteps } from '../lib/risk';
import type { DecodedPayload } from '../lib/decode';
import type { AiAnalysis } from '../lib/ai';
import { resolveAppHandoff } from '../lib/appHandoff';
import { resolveBankByIid } from '../data/swissBanks';

interface Props {
  t: Dict;
  payload: DecodedPayload;
  risk: RiskResult;
  ai: AiAnalysis | null;
  extractedText?: string | null;
  voiceMode: boolean;
  speaking: boolean;
  pdfSpecimen?: boolean;
  onSpeak: () => void;
  onStopSpeak: () => void;
}

const TIER_STYLE = {
  low: {
    card: 'border-2 border-tcs-blue bg-surface text-ink',
    eyebrow: 'text-tcs-blue',
    title: 'text-ink',
    desc: 'text-ink',
    icon: Shield,
    badge: 'h-14 w-14 rounded-full border-2 border-tcs-blue bg-white text-tcs-blue flex items-center justify-center',
    iconSize: 28,
    voiceBtn: 'border-2 border-tcs-blue bg-tcs-yellow text-ink hover:bg-tcs-yellow-hover',
  },
  uncertain: {
    card: 'bg-tcs-yellow text-ink warning-enter',
    eyebrow: 'text-ink/80',
    title: 'text-ink',
    desc: 'text-ink',
    icon: TriangleAlert,
    badge: 'text-ink flex items-center justify-center',
    iconSize: 44,
    voiceBtn: 'border-2 border-tcs-blue bg-tcs-blue text-white hover:bg-tcs-blue-deep',
  },
  high: {
    card: 'bg-tcs-red text-white warning-enter',
    eyebrow: 'text-white/90',
    title: 'text-white',
    desc: 'text-white',
    icon: OctagonX,
    badge: 'text-white flex items-center justify-center',
    iconSize: 44,
    voiceBtn: 'border-2 border-white bg-white text-tcs-red-deep hover:bg-tcs-yellow hover:text-ink hover:border-tcs-yellow',
  },
} as const;

function BigField({ label, value, danger, ok, breakAll = false }: { label: string; value: string; danger?: boolean; ok?: boolean; breakAll?: boolean }) {
  return (
    <div className={`rounded-[14px] px-4 py-3 border ${danger ? 'border-2 border-tcs-red bg-verdict-danger-soft' : ok ? 'border-2 border-tcs-blue bg-brand-50' : 'border-border bg-surface'}`}>
      <div className="text-sm font-semibold text-ink uppercase tracking-wide">{label}</div>
      <div className={`text-xl sm:text-2xl font-extrabold leading-tight ${breakAll ? 'break-all' : 'break-words'} font-display ${danger ? 'text-tcs-red-deep' : 'text-ink'}`}>{value}</div>
    </div>
  );
}

export default function ResultCard({ t, payload, risk, ai, extractedText, voiceMode, speaking, pdfSpecimen, onSpeak, onStopSpeak }: Props) {
  const tier = TIER_STYLE[risk.tier];
  const TierIcon = tier.icon;
  const steps = nextSteps(risk.tier, payload.kind);
  // On caution/danger the explanation and next steps matter more than the raw
  // fields — Ruth shouldn't have to scroll past the IBAN to reach "Que faire".
  const actionFirst = risk.tier !== 'low';
  const appHandoff = resolveAppHandoff(payload, risk);
  const qrIid = payload.qrBill && payload.qrBill.fields.ibanValid ? payload.qrBill.fields.iban.slice(4, 9) : null;
  const bankName = qrIid && /^\d+$/.test(qrIid) ? resolveBankByIid(qrIid)?.name || null : null;

  // Issue #7: freshness of the offline threat snapshot (shown only when one
  // exists). loadSnapshot re-verifies signed envelopes on every call.
  const lang = langFromPath(useLocation().pathname);
  const [snapshotSavedAt, setSnapshotSavedAt] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    void loadSnapshot().then((snap) => {
      if (active) setSnapshotSavedAt(snap.savedAt);
    });
    return () => {
      active = false;
    };
  }, []);
  const freshnessLabel = threatListsUpdatedLabel(
    snapshotSavedAt,
    lang,
    (key) => (t as unknown as Record<string, string>)[key] ?? key,
  );

  const fieldsGrid = (
    <div className="grid gap-3">
      {payload.qrBill && (
        <>
          <BigField label={t.payee} value={payload.qrBill.fields.creditorName || '—'} danger={!payload.qrBill.fields.creditorName} />
          <BigField label={t.iban} value={payload.qrBill.fields.iban} danger={!payload.qrBill.fields.ibanValid || payload.qrBill.flags.some((f) => f.id === 'iban_foreign')} breakAll />
          <div className="grid grid-cols-1 min-[440px]:grid-cols-2 gap-3">
            <BigField label={t.amount} value={payload.qrBill.fields.amount !== null ? `${payload.qrBill.fields.amount.toFixed(2)} ${payload.qrBill.fields.currency || ''}` : '—'} danger={payload.qrBill.flags.some((f) => f.id === 'amount_high')} />
            <BigField label={t.qrRef} value={
              payload.qrBill.fields.qrReferenceValid === true
                ? t.qrRefValidShort
                : payload.qrBill.fields.qrReferenceValid === false
                  ? t.qrRefInvalidShort
                  : t.qrRefUnknownShort
            } danger={payload.qrBill.fields.qrReferenceValid === false} ok={payload.qrBill.fields.qrReferenceValid === true} />
            {bankName && <BigField label={t.bank} value={bankName} ok />}
          </div>
        </>
      )}
      {payload.url && (
        <>
          <BigField label={t.domain} value={payload.url.rootDomain || payload.url.url} danger={!payload.url.onAllowlist} ok={payload.url.onAllowlist} breakAll />
          <div className="grid grid-cols-1 min-[440px]:grid-cols-2 gap-3">
            <BigField label="HTTPS" value={payload.url.isHttps ? t.yes : t.no} danger={!payload.url.isHttps} />
            <BigField label={t.operator} value={payload.url.onAllowlist ? t.operatorKnown : t.operatorUnknown} danger={!payload.url.onAllowlist} ok={payload.url.onAllowlist} />
          </div>
        </>
      )}
    </div>
  );

  const extractedDetails = extractedText && (
    <details className="rounded-[24px] bg-surface border border-border p-5 group">
      <summary className="cursor-pointer text-sm font-semibold text-ink uppercase tracking-wide list-none flex items-center justify-between">
        {t.aiImageNote}
        <span className="text-base normal-case font-bold text-tcs-blue group-open:hidden">{t.aiTextExtracted}</span>
      </summary>
      <p className="mt-3 text-sm font-semibold text-slate-700">{t.aiTextExtracted}</p>
      <p className="mt-1 text-base leading-snug text-ink whitespace-pre-wrap break-words">{extractedText.length > 600 ? `${extractedText.slice(0, 600)}…` : extractedText}</p>
    </details>
  );

  const whyCard = (
    <div className="rounded-[24px] bg-surface border border-border p-5">
      <h2 className="font-bold text-xl flex items-center gap-2 text-ink">
        <Info size={20} className="text-tcs-blue flex-shrink-0" /> {t.whyTitle}
      </h2>
      <ul className="mt-3 space-y-2">
        {risk.reasons.map((r, i) => (
          <li key={`${r.id}-${i}`} className="flex items-start gap-2 text-base leading-snug">
            <span className={`mt-1.5 h-2.5 w-2.5 rounded-full flex-shrink-0 ${r.severity === 'high' ? 'bg-tcs-red' : r.severity === 'medium' ? 'bg-tcs-yellow ring-1 ring-ink/30' : r.severity === 'good' ? 'bg-tcs-blue' : 'bg-slate-300'}`} />
            <span className="text-ink">{t.reason_short[r.id] || r.id}</span>
          </li>
        ))}
        {ai?.explanation && (
          <li className="flex items-start gap-2 text-base leading-snug border-t pt-3 mt-3 border-border">
            <span className="mt-1.5 h-2.5 w-2.5 rounded-full flex-shrink-0 bg-tcs-blue" />
            <span className="text-ink italic">{ai.explanation}</span>
          </li>
        )}
        {!ai?.explanation && ai !== null && (
          <li className="flex items-start gap-2 text-base leading-snug border-t pt-3 mt-3 border-border">
            <span className="mt-1.5 h-2.5 w-2.5 rounded-full flex-shrink-0 bg-slate-300" />
            <span className="text-slate-500 italic">{t.aiExplanationFallback}</span>
          </li>
        )}
        {ai?.detectedLang === 'gsw' && (
          <li className="flex items-start gap-2 text-base leading-snug border-t pt-3 mt-3 border-border">
            <span className="mt-1.5 h-2.5 w-2.5 rounded-full flex-shrink-0 bg-tcs-blue" />
            <span className="text-slate-600 italic">{t.gswNote}</span>
          </li>
        )}
      </ul>
    </div>
  );

  const stepsCard = (
    <div className="rounded-[24px] bg-tcs-blue text-white p-5">
      <h2 className="font-bold text-xl">{t.nextStepsTitle}</h2>
      <ol className="mt-3 space-y-2.5">
        {steps.map((s, i) => (
          <li key={s} className="flex items-start gap-3 text-base leading-snug">
            <span className="flex-shrink-0 h-7 w-7 rounded-full bg-tcs-yellow text-ink flex items-center justify-center font-bold text-sm">{i + 1}</span>
            <span className="pt-0.5">{t.step[s] || s}</span>
          </li>
        ))}
      </ol>
    </div>
  );

  return (
    <div className="animate-slide-up space-y-4">
      <div className={`rounded-[24px] ${tier.card} p-5`}>
        <div className="flex items-start gap-3.5">
          <span className={`${tier.badge} flex-shrink-0 mt-0.5`}>
            <TierIcon size={tier.iconSize} strokeWidth={2.2} />
          </span>
          <div className="min-w-0 flex-1">
            <div className={`text-sm font-bold uppercase tracking-wide ${tier.eyebrow}`}>{t.riskTitle}</div>
            <h2 className={`font-display font-bold text-3xl sm:text-5xl leading-tight break-words ${tier.title}`}>
              {risk.tier === 'low' ? t.riskLow : risk.tier === 'uncertain' ? t.riskUncertain : t.riskHigh}
            </h2>
          </div>
        </div>
        <p className={`mt-3 text-lg leading-snug font-semibold ${tier.desc}`}>
          {risk.tier === 'low' ? t.riskLowDesc : risk.tier === 'uncertain' ? t.riskUncertainDesc : t.riskHighDesc}
        </p>
        {pdfSpecimen && (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-sm font-semibold text-slate-600">
            <Info size={14} className="text-slate-500" /> {t.pdfSpecimenBadge}
          </p>
        )}
        {voiceMode && (
          <div className="mt-4">
            <button
              onClick={speaking ? onStopSpeak : onSpeak}
              title={ai?.detectedLang === 'gsw' ? t.gswVoiceNote : undefined}
              className={`inline-flex max-w-full items-center gap-2 rounded-[12px] px-4 py-3 text-left active:scale-95 transition ${tier.voiceBtn}`}
              aria-label={speaking ? t.stopReading : t.readAloud}
            >
              {speaking ? <VolumeX size={22} className="flex-shrink-0" /> : <Volume2 size={22} className="flex-shrink-0" />}
              <span className="font-bold text-sm leading-snug">{speaking ? t.stopReading : t.readAloud}</span>
            </button>
          </div>
        )}
      </div>

      {appHandoff && (
        <div className="rounded-[20px] bg-surface border-2 border-tcs-blue p-4 space-y-2.5">
          <a
            href={appHandoff.href}
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-3 rounded-[16px] border-2 border-tcs-blue bg-tcs-yellow text-ink px-5 py-4 text-xl font-bold hover:bg-tcs-yellow-hover active:scale-[0.99] transition"
          >
            <Smartphone size={22} className="text-tcs-blue flex-shrink-0" />
            <span>{t.openAppButton.replace('{app}', appHandoff.provider.appName)}</span>
            <ExternalLink size={20} className="text-tcs-blue flex-shrink-0" />
          </a>
          <p className="text-sm text-slate-600 leading-snug text-center">
            {t.openAppHint
              .replace('{app}', appHandoff.provider.appName)
              .replace('{host}', appHandoff.hostname)}
          </p>
        </div>
      )}

      {actionFirst ? whyCard : fieldsGrid}
      {actionFirst ? stepsCard : extractedDetails}
      {actionFirst ? fieldsGrid : whyCard}
      {actionFirst ? extractedDetails : stepsCard}

      {freshnessLabel && (
        <p className="text-center text-xs font-semibold text-slate-500 px-2">{freshnessLabel}</p>
      )}
    </div>
  );
}
