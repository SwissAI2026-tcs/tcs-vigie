import { Check, Globe2, Lock, Phone, Scale, Share2, ShieldAlert } from 'lucide-react';
import type { Dict, Lang } from '../lib/i18n';
import { formatConsentDate } from '../lib/i18n';
import { setConsent, useConsent, useConsentRecord } from '../lib/consent';

export default function InfoView({ t, lang }: { t: Dict; lang: Lang }) {
  const consent = useConsent();
  const consentRecord = useConsentRecord();
  return (
    <div className="animate-slide-up space-y-4">
      <div className="rounded-[24px] bg-surface border border-border p-6">
        <div className="w-12 h-12 rounded-[14px] bg-tcs-blue flex items-center justify-center">
          <Lock size={24} className="text-white" />
        </div>
        <h2 className="font-display mt-3 text-xl font-extrabold text-ink">{t.privacyTitle}</h2>
        <p className="mt-2 text-slate-700 leading-relaxed text-balance">{t.privacyBody}</p>
        <ul className="mt-4 space-y-2 text-sm text-slate-700">
          <li className="flex gap-2"><Scale size={18} className="text-tcs-blue flex-shrink-0 mt-0.5" /> {t.privacyBulletLegal}</li>
          <li className="flex gap-2"><Globe2 size={18} className="text-tcs-blue flex-shrink-0 mt-0.5" /> {t.privacyBulletInfra}</li>
          <li className="flex gap-2"><ShieldAlert size={18} className="text-tcs-blue flex-shrink-0 mt-0.5" /> {t.privacyBulletRadar}</li>
        </ul>
      </div>

      <div className="rounded-[24px] bg-surface border border-border p-6">
        <div className="flex items-center gap-3">
          <Share2 size={24} className={consent ? 'text-tcs-blue flex-shrink-0' : 'text-slate-500 flex-shrink-0'} />
          <h2 className="font-display text-xl font-extrabold text-ink">{t.consentTitle}</h2>
        </div>
        <p className="mt-2 text-slate-700 leading-relaxed">{t.consentBody}</p>
        <p className="mt-3 text-sm font-bold text-ink">
          {consent ? t.consentStatusOn : t.consentStatusOff}
        </p>
        {consentRecord && (
          <p className="mt-1 text-sm text-slate-600">
            {t.consentDecidedOn.replace('{date}', formatConsentDate(consentRecord.decidedAt, lang))}
          </p>
        )}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            onClick={() => setConsent(true)}
            className={`flex items-center justify-center gap-2 rounded-[14px] font-bold py-4 px-3 text-lg transition active:scale-[0.99] ${
              consent ? 'border-[3px] border-tcs-blue bg-tcs-yellow text-ink' : 'bg-surface border-2 border-border text-ink hover:border-tcs-blue'
            }`}
          >
            <span>{t.consentAllow}</span>
            {consent ? <Check size={20} className="text-tcs-blue flex-shrink-0" /> : null}
          </button>
          <button
            onClick={() => setConsent(false)}
            className={`flex items-center justify-center gap-2 rounded-[14px] font-bold py-4 px-3 text-lg transition active:scale-[0.99] ${
              consent === false ? 'border-[3px] border-tcs-blue bg-tcs-yellow text-ink' : 'bg-surface border-2 border-border text-ink hover:border-tcs-blue'
            }`}
          >
            <span>{t.consentDeny}</span>
            {consent === false ? <Check size={20} className="text-tcs-blue flex-shrink-0" /> : null}
          </button>
        </div>
      </div>

      <div className="rounded-[24px] bg-surface border border-border p-6">
        <h2 className="font-display text-xl font-extrabold text-ink">{t.aboutTitle}</h2>
        <p className="mt-2 text-slate-700 leading-relaxed">{t.aboutBody}</p>
        <a
          href="tel:0842144144"
          className="mt-4 flex items-center justify-center gap-2 text-center rounded-[16px] border-2 border-tcs-blue bg-tcs-yellow text-ink font-bold text-lg py-4 px-4 hover:bg-tcs-yellow-hover transition"
        >
          <Phone size={20} className="text-tcs-blue flex-shrink-0" />
          <span>TCS Assista — 0842 144 144</span>
        </a>
      </div>

      <p className="text-center text-sm text-slate-600 px-4 pb-4">{t.footer}</p>
    </div>
  );
}
