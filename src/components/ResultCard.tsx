import { AlertTriangle, CheckCircle2, HelpCircle, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import type { Dict } from '../lib/i18n';
import type { RiskResult } from '../lib/risk';
import { nextSteps } from '../lib/risk';
import type { DecodedPayload } from '../lib/decode';
import type { AiAnalysis } from '../lib/ai';

interface Props {
  t: Dict;
  payload: DecodedPayload;
  risk: RiskResult;
  ai: AiAnalysis | null;
  extractedText?: string | null;
  speaking: boolean;
  onSpeak: () => void;
  onStopSpeak: () => void;
}

const TIER_STYLE = {
  low: { bg: 'bg-emerald-50', border: 'border-emerald-300', text: 'text-emerald-800', icon: CheckCircle2, badge: 'bg-emerald-600' },
  uncertain: { bg: 'bg-amber-50', border: 'border-amber-300', text: 'text-amber-900', icon: HelpCircle, badge: 'bg-amber-500' },
  high: { bg: 'bg-red-50', border: 'border-red-300', text: 'text-red-900', icon: AlertTriangle, badge: 'bg-red-600' },
} as const;

function BigField({ label, value, danger, ok }: { label: string; value: string; danger?: boolean; ok?: boolean }) {
  return (
    <div className={`rounded-xl px-4 py-3 border-2 ${danger ? 'border-red-400 bg-red-50' : ok ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-white'}`}>
      <div className="text-sm font-semibold text-slate-500 uppercase tracking-wide">{label}</div>
      <div className={`text-2xl font-extrabold leading-tight break-all ${danger ? 'text-red-800' : 'text-slate-900'}`}>{value}</div>
    </div>
  );
}

export default function ResultCard({ t, payload, risk, ai, extractedText, speaking, onSpeak, onStopSpeak }: Props) {
  const tier = TIER_STYLE[risk.tier];
  const TierIcon = tier.icon;
  const steps = nextSteps(risk.tier, payload.kind);

  return (
    <div className="animate-slide-up space-y-4">
      <div className={`rounded-2xl border-2 ${tier.border} ${tier.bg} p-5`}>
        <div className="flex items-center gap-3">
          <span className={`${tier.badge} text-white rounded-full p-2`}>
            <TierIcon size={28} strokeWidth={2.4} />
          </span>
          <div>
            <div className="text-sm font-bold uppercase tracking-wide text-slate-500">{t.riskTitle}</div>
            <div className={`text-3xl font-extrabold ${tier.text}`}>
              {risk.tier === 'low' ? t.riskLow : risk.tier === 'uncertain' ? t.riskUncertain : t.riskHigh}
            </div>
          </div>
          <button
            onClick={speaking ? onStopSpeak : onSpeak}
            title={ai?.detectedLang === 'gsw' ? t.gswVoiceNote : undefined}
            className="ml-auto rounded-full bg-brand-700 text-white p-4 hover:bg-brand-800 active:scale-95 transition"
            aria-label={speaking ? t.stopReading : t.readAloud}
          >
            {speaking ? <VolumeX size={26} /> : <Volume2 size={26} />}
          </button>
        </div>
        <p className={`mt-3 text-lg leading-snug font-medium ${tier.text}`}>
          {risk.tier === 'low' ? t.riskLowDesc : risk.tier === 'uncertain' ? t.riskUncertainDesc : t.riskHighDesc}
        </p>
      </div>

      <div className="grid gap-3">
        {payload.qrBill && (
          <>
            <BigField label={t.payee} value={payload.qrBill.fields.creditorName || '—'} danger={!payload.qrBill.fields.creditorName} />
            <BigField label={t.iban} value={payload.qrBill.fields.iban} danger={!payload.qrBill.fields.ibanValid || payload.qrBill.flags.some((f) => f.id === 'iban_foreign')} />
            <div className="grid grid-cols-2 gap-3">
              <BigField label={t.amount} value={payload.qrBill.fields.amount !== null ? `${payload.qrBill.fields.amount.toFixed(2)} ${payload.qrBill.fields.currency || ''}` : '—'} danger={payload.qrBill.flags.some((f) => f.id === 'amount_high')} />
              <BigField label={t.qrRef} value={
                payload.qrBill.fields.qrReferenceValid === true
                  ? t.qrRefValidShort
                  : payload.qrBill.fields.qrReferenceValid === false
                    ? t.qrRefInvalidShort
                    : payload.qrBill.fields.refType || '—'
              } danger={payload.qrBill.fields.qrReferenceValid === false} ok={payload.qrBill.fields.qrReferenceValid === true} />
            </div>
          </>
        )}
        {payload.url && (
          <>
            <BigField label={t.domain} value={payload.url.rootDomain || payload.url.url} danger={!payload.url.onAllowlist} ok={payload.url.onAllowlist} />
            <div className="grid grid-cols-2 gap-3">
              <BigField label="HTTPS" value={payload.url.isHttps ? t.yes : t.no} danger={!payload.url.isHttps} />
              <BigField label={t.operator} value={payload.url.onAllowlist ? t.operatorKnown : t.operatorUnknown} danger={!payload.url.onAllowlist} ok={payload.url.onAllowlist} />
            </div>
          </>
        )}
      </div>

      {extractedText && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <p className="text-sm font-semibold text-slate-500 uppercase tracking-wide">{t.aiImageNote}</p>
          <p className="mt-2 text-sm font-semibold text-slate-700">{t.aiTextExtracted}</p>
          <p className="mt-1 text-base leading-snug text-slate-800 whitespace-pre-wrap break-words">{extractedText.length > 600 ? `${extractedText.slice(0, 600)}…` : extractedText}</p>
        </div>
      )}

      <div className="rounded-2xl bg-white border border-slate-200 p-5">
        <h3 className="font-bold text-lg flex items-center gap-2 text-slate-900">
          <ShieldCheck size={20} className="text-brand-700" /> {t.whyTitle}
        </h3>
        <ul className="mt-3 space-y-2">
          {risk.reasons.map((r, i) => (
            <li key={`${r.id}-${i}`} className="flex items-start gap-2 text-base leading-snug">
              <span className={`mt-1 h-2.5 w-2.5 rounded-full flex-shrink-0 ${r.severity === 'high' ? 'bg-red-500' : r.severity === 'medium' ? 'bg-amber-500' : r.severity === 'good' ? 'bg-emerald-500' : 'bg-slate-300'}`} />
              <span className="text-slate-800">{t.reason_short[r.id] || r.id}</span>
            </li>
          ))}
          {ai?.explanation && (
            <li className="flex items-start gap-2 text-base leading-snug border-t pt-3 mt-3 border-slate-100">
              <span className="mt-1 h-2.5 w-2.5 rounded-full flex-shrink-0 bg-brand-500" />
              <span className="text-slate-800 italic">{ai.explanation}</span>
            </li>
          )}
          {!ai?.explanation && ai !== null && (
            <li className="flex items-start gap-2 text-base leading-snug border-t pt-3 mt-3 border-slate-100">
              <span className="mt-1 h-2.5 w-2.5 rounded-full flex-shrink-0 bg-slate-300" />
              <span className="text-slate-500 italic">{t.aiExplanationFallback}</span>
            </li>
          )}
          {ai?.detectedLang === 'gsw' && (
            <li className="flex items-start gap-2 text-base leading-snug border-t pt-3 mt-3 border-slate-100">
              <span className="mt-1 h-2.5 w-2.5 rounded-full flex-shrink-0 bg-brand-500" />
              <span className="text-slate-600 italic">{t.gswNote}</span>
            </li>
          )}
        </ul>
      </div>

      <div className="rounded-2xl bg-brand-950 text-white p-5">
        <h3 className="font-bold text-lg">{t.nextStepsTitle}</h3>
        <ol className="mt-3 space-y-2">
          {steps.map((s, i) => (
            <li key={s} className="flex items-start gap-3 text-base leading-snug">
              <span className="flex-shrink-0 h-7 w-7 rounded-full bg-brand-600 flex items-center justify-center font-bold text-sm">{i + 1}</span>
              <span className="pt-0.5">{t.step[s] || s}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
