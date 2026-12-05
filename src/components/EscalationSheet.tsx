import { useEffect, useState } from 'react';
import { Copy, FileText, Phone, X } from 'lucide-react';
import type { Dict, Lang } from '../lib/i18n';

interface Props {
  t: Dict;
  onClose: () => void;
  summary: {
    date: string;
    kind: string;
    risk: string;
    flags: string[];
    reasons: string[];
    artifactHash: string;
    iban?: string;
    rootDomain?: string | null;
    lang?: Lang;
  };
}

const KIND_LABEL: Partial<Record<string, keyof Dict>> = {
  qr_bill: 'kindQrBill',
  parking_url: 'kindParking',
  url: 'kindUrl',
  voice: 'kindVoice',
};

export default function EscalationSheet({ t, onClose, summary }: Props) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const kindKey = KIND_LABEL[summary.kind];
  const kindLabel = kindKey ? (t[kindKey] as string) : summary.kind;
  const riskLabel =
    summary.risk === 'high'
      ? t.riskHigh
      : summary.risk === 'uncertain'
        ? t.riskUncertain
        : summary.risk === 'low'
          ? t.riskLow
          : summary.risk;
  const trimmedHash = summary.artifactHash.trim();

  const text = [
    `${t.evidenceBody} — TCS Vigie`,
    `${t.evDate}: ${summary.date}`,
    `${t.evType}: ${kindLabel}`,
    `${t.evRisk}: ${riskLabel}`,
    summary.iban ? `${t.iban}: ${summary.iban}` : null,
    summary.rootDomain ? `${t.domain}: ${summary.rootDomain}` : null,
    '',
    ...summary.reasons.map((r) => `- ${r}`),
    trimmedHash ? '' : null,
    trimmedHash ? `${t.evHash}: ${trimmedHash}` : null,
    '',
    `${t.evContact}: TCS Assista 0842 144 144 — www.tcs.ch`,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus('copied');
      setTimeout(() => setCopyStatus('idle'), 2500);
    } catch {
      setCopyStatus('error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="escalation-sheet-title"
        className="bg-surface rounded-t-[24px] sm:rounded-[24px] border border-border w-full max-w-lg max-h-[85vh] overflow-y-auto p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2
            id="escalation-sheet-title"
            className="font-display text-xl font-extrabold flex items-center gap-2 text-ink min-w-0"
          >
            <FileText className="text-tcs-blue flex-shrink-0" />
            <span className="truncate">{t.evidenceTitle}</span>
          </h2>
          <button
            onClick={onClose}
            className="p-2.5 rounded-[10px] hover:bg-surface-muted text-ink flex-shrink-0"
            aria-label={t.closeLabel}
          >
            <X size={22} />
          </button>
        </div>

        <pre className="mt-4 whitespace-pre-wrap break-words text-sm bg-surface-muted border border-border rounded-[16px] p-4 font-mono leading-relaxed text-ink">
          {text}
        </pre>

        <div className="mt-4 grid gap-3">
          <button
            onClick={copy}
            className="w-full rounded-[16px] border-2 border-tcs-blue bg-tcs-yellow text-ink font-bold text-lg py-4 px-4 flex items-center justify-center gap-2 hover:bg-tcs-yellow-hover active:scale-[0.98] transition"
          >
            <Copy size={20} className="text-tcs-blue flex-shrink-0" />
            <span>{t.copySummary}</span>
          </button>
          {copyStatus === 'copied' && (
            <p role="status" className="text-center text-tcs-blue font-semibold text-sm">
              {t.evidenceCopied}
            </p>
          )}
          {copyStatus === 'error' && (
            <p role="alert" className="text-center text-tcs-red-deep font-semibold text-sm">
              {t.evidenceCopyFailed}
            </p>
          )}
          <a
            href="tel:0842144144"
            className="w-full rounded-[16px] border-2 border-tcs-blue bg-surface text-tcs-blue font-bold text-base py-3.5 px-4 flex items-center justify-center gap-2 hover:bg-brand-50 transition"
          >
            <Phone size={20} className="flex-shrink-0" />
            <span>{t.callAssista}</span>
          </a>
        </div>
      </div>
    </div>
  );
}
