import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, FileText, X } from 'lucide-react';
import type { Dict } from '../lib/i18n';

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
  };
}

export default function EscalationSheet({ t, onClose, summary }: Props) {
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();

  const text = [
    `${t.evidenceBody} — TCS Vigie`,
    `Date/Heure: ${summary.date}`,
    `Type: ${summary.kind}`,
    `Risque / Risiko: ${summary.risk}`,
    summary.iban ? `IBAN: ${summary.iban}` : null,
    summary.rootDomain ? `Domaine: ${summary.rootDomain}` : null,
    `Indicateurs: ${summary.flags.join(', ')}`,
    '',
    ...summary.reasons.map((r) => `- ${r}`),
    '',
    `Empreinte anonyme (SHA-256): ${summary.artifactHash}`,
    '',
    'Contact: TCS Assista 0842 144 144 — www.tcs.ch',
  ].filter(Boolean).join('\n');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // clipboard unavailable — text stays visible for manual copy
      setCopied(true);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" onClick={onClose}>
      <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-lg max-h-[85vh] overflow-y-auto p-6 animate-slide-up" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-extrabold flex items-center gap-2 text-slate-900">
            <FileText className="text-brand-700" /> {t.evidenceTitle}
          </h2>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-slate-100" aria-label="close">
            <X size={22} />
          </button>
        </div>

        <pre className="mt-4 whitespace-pre-wrap text-sm bg-slate-50 border border-slate-200 rounded-xl p-4 font-mono leading-relaxed text-slate-800">{text}</pre>

        <div className="mt-4 grid gap-3">
          <button
            onClick={copy}
            className="w-full rounded-2xl bg-brand-700 text-white font-bold text-lg py-4 flex items-center justify-center gap-2 hover:bg-brand-800 active:scale-[0.98] transition"
          >
            <Copy size={20} /> {t.evidenceButton}
          </button>
          {copied && <p className="text-center text-emerald-700 font-semibold">{t.evidenceCopied}</p>}
          <button
            onClick={() => navigate('/info')}
            className="w-full rounded-2xl border-2 border-brand-700 text-brand-800 font-bold py-3 hover:bg-brand-50 transition"
          >
            TCS Assista — 0842 144 144
          </button>
        </div>
      </div>
    </div>
  );
}
