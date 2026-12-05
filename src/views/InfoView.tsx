import { ShieldAlert, Lock, Scale, Globe2, ShieldCheck } from 'lucide-react';
import type { Dict } from '../lib/i18n';
import { setConsent, useConsent } from '../lib/consent';

export default function InfoView({ t }: { t: Dict }) {
  const consent = useConsent();
  return (
    <div className="animate-slide-up space-y-4">
      <div className="rounded-3xl bg-white border-2 border-slate-200 p-6">
        <div className="w-12 h-12 rounded-2xl bg-brand-100 flex items-center justify-center">
          <Lock size={24} className="text-brand-700" />
        </div>
        <h2 className="mt-3 text-xl font-extrabold text-slate-900">{t.privacyTitle}</h2>
        <p className="mt-2 text-slate-700 leading-relaxed">{t.privacyBody}</p>
        <ul className="mt-4 space-y-2 text-sm text-slate-700">
          <li className="flex gap-2"><Scale size={18} className="text-brand-700 flex-shrink-0 mt-0.5" /> nLPD / FADP Art. 5, 6, 19 &amp; 21 — avis indicatif, décision humaine</li>
          <li className="flex gap-2"><Globe2 size={18} className="text-brand-700 flex-shrink-0 mt-0.5" /> Infomaniak (Suisse) — aucune donnée personnelle hors de Suisse</li>
          <li className="flex gap-2"><ShieldAlert size={18} className="text-brand-700 flex-shrink-0 mt-0.5" /> Empreintes anonymisées, agrégation k ≥ 3, aucun profil individuel</li>
        </ul>
      </div>

      <div className="rounded-3xl bg-white border-2 border-slate-200 p-6">
        <div className="flex items-center gap-3">
          <ShieldCheck size={24} className={consent ? 'text-emerald-600' : 'text-slate-400'} />
          <h2 className="text-xl font-extrabold text-slate-900">{t.consentTitle}</h2>
        </div>
        <p className="mt-2 text-slate-700 leading-relaxed">{t.consentBody}</p>
        <p className="mt-3 text-sm font-bold text-slate-900">
          {consent ? t.consentStatusOn : t.consentStatusOff}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            onClick={() => setConsent(true)}
            className={`rounded-2xl font-bold py-4 text-lg transition active:scale-[0.99] ${
              consent ? 'bg-emerald-600 text-white' : 'bg-white border-2 border-slate-300 text-slate-800 hover:border-emerald-500'
            }`}
          >
            {t.consentAllow}
          </button>
          <button
            onClick={() => setConsent(false)}
            className={`rounded-2xl font-bold py-4 text-lg transition active:scale-[0.99] ${
              consent === false ? 'bg-slate-700 text-white' : 'bg-white border-2 border-slate-300 text-slate-800 hover:border-slate-500'
            }`}
          >
            {t.consentDeny}
          </button>
        </div>
      </div>

      <div className="rounded-3xl bg-white border-2 border-slate-200 p-6">
        <h2 className="text-xl font-extrabold text-slate-900">{t.aboutTitle}</h2>
        <p className="mt-2 text-slate-700 leading-relaxed">{t.aboutBody}</p>
        <a
          href="tel:0842144144"
          className="mt-4 block text-center rounded-2xl bg-brand-700 text-white font-bold text-lg py-4 hover:bg-brand-800 transition"
        >
          TCS Assista — 0842 144 144
        </a>
      </div>

      <p className="text-center text-xs text-slate-500 px-4 pb-4">{t.footer}</p>
    </div>
  );
}
