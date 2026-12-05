import { ShieldCheck, Share2 } from 'lucide-react';
import type { Dict } from '../lib/i18n';

// One-time neutral first-run opt-in screen. Both answers carry equal visual
// weight (neither preselected) and either one proceeds to the scan — consent
// can be changed later in Info.
export default function ConsentScreen({
  t,
  onChoose,
}: {
  t: Dict;
  onChoose: (choice: 'yes' | 'no') => void;
}) {
  return (
    <section className="min-h-[60dvh] flex items-start sm:items-center" aria-labelledby="optin-title">
      <div className="w-full rounded-[24px] bg-surface border border-border p-6">
        <div className="w-12 h-12 rounded-[14px] bg-tcs-blue flex items-center justify-center">
          <ShieldCheck size={24} className="text-white" />
        </div>
        <h2 id="optin-title" className="font-display mt-3 text-xl font-extrabold text-ink">
          {t.optInTitle}
        </h2>
        <p className="mt-2 text-slate-700 leading-relaxed text-balance">{t.optInBody}</p>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onChoose('yes')}
            className="flex items-center justify-center gap-2 rounded-[14px] bg-surface border-2 border-border text-ink font-bold py-4 px-3 text-lg hover:border-tcs-blue active:scale-[0.99] transition"
          >
            <Share2 size={18} className="text-tcs-blue flex-shrink-0" />
            <span>{t.optInYes}</span>
          </button>
          <button
            type="button"
            onClick={() => onChoose('no')}
            className="flex items-center justify-center gap-2 rounded-[14px] bg-surface border-2 border-border text-ink font-bold py-4 px-3 text-lg hover:border-tcs-blue active:scale-[0.99] transition"
          >
            <span>{t.optInNo}</span>
          </button>
        </div>

        <details className="mt-4 rounded-[16px] border border-border bg-surface-muted p-4">
          <summary className="cursor-pointer text-base font-bold text-tcs-blue underline underline-offset-2">
            {t.optInWhatShared}
          </summary>
          <p className="m-0 mt-3 text-sm text-slate-700 leading-relaxed">{t.optInWhatSharedText}</p>
        </details>
      </div>
    </section>
  );
}
