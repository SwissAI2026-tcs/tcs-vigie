import { useEffect, useState } from 'react';
import { CheckCircle2, Medal, RotateCcw, Target, Volume2, XCircle } from 'lucide-react';
import type { Dict, Lang } from '../lib/i18n';
import { speakFallback, stopSpeech, useVoiceMode } from '../lib/voice';
import { playGymCue } from '../lib/audioFeedback';

interface Props {
  lang: Lang;
  t: Dict;
}

interface Scenario {
  key: string;
  correct: 'A' | 'B';
  voiceText: Record<Lang, string>;
}

const SCENARIOS: Scenario[] = [
  {
    key: 'qr_bill',
    correct: 'B',
    voiceText: {
      fr: 'Facture QR : nouvelle commande, IBAN allemand, montant 2850 francs. Payez avant vendredi.',
      de: 'QR-Rechnung: neue Bestellung, deutsche IBAN, Betrag 2850 Franken. Zahlen Sie bis Freitag.',
      it: 'Fattura QR: nuovo ordine, IBAN tedesco, importo 2850 franchi. Paghi entro venerdì.',
      en: 'QR bill: new order, German IBAN, amount 2,850 francs. Pay before Friday.',
      es: 'Factura QR: nuevo pedido, IBAN alemán, importe 2850 francos. Pague antes del viernes.',
      rm: 'Factura QR: nova ordinaziun, IBAN tudestg, monta 2850 francs. Pagiai fin venderdi.',
    },
  },
  {
    key: 'parking_url',
    correct: 'B',
    voiceText: {
      fr: 'Parcmètre : paiement obligatoire par QR-code sur parking-paiement-point-ch.',
      de: 'Parkautomat: Zahlung nur per QR-Code auf parking-paiement-point-ch.',
      it: 'Parcometro: pagamento obbligatorio con QR-code su parking-paiement-punto-ch.',
      en: 'Parking meter: payment only by QR code on parking-paiement-dot-ch.',
      es: 'Parquímetro: pago solo con código QR en parking-paiement-punto-ch.',
      rm: 'Parkometra: pajament be cun code QR sin parking-paiement-punct-ch.',
    },
  },
  {
    key: 'vishing',
    correct: 'B',
    voiceText: {
      fr: 'Allô, c\u2019est votre petit-fils. Je suis en détention, envoie 5000 francs par Twint tout de suite, ne préviens personne.',
      de: 'Hallo, hier ist Ihr Enkel. Ich sitze in Haft, schicke sofort 5000 Franken per Twint, sag es niemandem.',
      it: 'Pronto, sono Suo nipote. Sono stato arrestato, mandi subito 5000 franchi con Twint, non lo dica a nessuno.',
      en: 'Hello, this is your grandson. I have been detained, send 5,000 francs by Twint right away, tell no one.',
      es: 'Ola, soy Su nieto. Estoy detenido, mande ya 5000 francos por Twint, no se lo diga a nadie.',
      rm: 'Tgei, quei es Voss nepot. Jau sun en arrest, trametti ulteriur 5000 francs cun Twint, di quai a nagin.',
    },
  },
];

export default function ScamGym({ lang, t }: Props) {
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [picked, setPicked] = useState<'A' | 'B' | null>(null);
  const [done, setDone] = useState(false);
  const voiceMode = useVoiceMode();

  useEffect(() => () => stopSpeech(), []);

  const scenario = SCENARIOS[index];
  const total = SCENARIOS.length;

  const answer = (choice: 'A' | 'B') => {
    if (feedback) return;
    const ok = choice === scenario.correct;
    const explain = t[`gymExplain${index + 1}` as keyof Dict] as string;
    setPicked(choice);
    setFeedback(ok ? 'correct' : 'wrong');
    playGymCue(ok ? 'correct' : 'wrong');
    if (ok) {
      setCorrectCount((c) => c + 1);
      if (voiceMode) void speakFallback(`${t.gymCorrect} ${explain}`, lang);
    } else if (voiceMode) {
      void speakFallback(`${t.gymWrong} ${explain}`, lang);
    }
  };

  const advance = () => {
    stopSpeech();
    setFeedback(null);
    setPicked(null);
    if (index + 1 < total) {
      setIndex((i) => i + 1);
    } else {
      setDone(true);
    }
  };

  const restart = () => {
    stopSpeech();
    setStarted(true);
    setIndex(0);
    setCorrectCount(0);
    setDone(false);
    setFeedback(null);
    setPicked(null);
  };

  const quit = () => {
    stopSpeech();
    setStarted(false);
    setIndex(0);
    setCorrectCount(0);
    setDone(false);
    setFeedback(null);
    setPicked(null);
  };

  if (!started) {
    return (
      <div className="rounded-[24px] bg-surface border border-border p-6 space-y-4">
        <div className="flex items-center gap-3">
          <Target size={28} className="text-tcs-blue flex-shrink-0" />
          <h2 className="font-display text-2xl font-extrabold text-ink">{t.gymTitle}</h2>
        </div>
        <p className="text-base text-slate-600 leading-relaxed text-pretty">{t.gymIntro}</p>
        <p className="text-sm font-semibold text-slate-600">{t.gymSelfPaced}</p>
        <button
          onClick={restart}
          className="w-full rounded-[16px] border-2 border-tcs-blue bg-tcs-yellow text-ink font-bold text-lg py-4 px-5 hover:bg-tcs-yellow-hover active:scale-[0.99] transition"
        >
          {t.gymStart}
        </button>
      </div>
    );
  }

  if (done) {
    return (
      <div className="rounded-[24px] bg-surface border border-border p-6 space-y-4">
        <div className="flex items-center gap-3">
          <Medal size={28} className="text-tcs-blue flex-shrink-0" />
          <h2 className="font-display text-2xl font-extrabold text-ink">{t.gymDone}</h2>
        </div>
        <p className="text-lg font-bold text-tcs-blue">
          {t.gymScoreOf.replace('{ok}', String(correctCount)).replace('{total}', String(total))}
        </p>
        <button
          onClick={restart}
          className="w-full rounded-[16px] border-2 border-tcs-blue bg-tcs-yellow text-ink font-bold text-lg py-4 px-5 flex items-center justify-center gap-2 hover:bg-tcs-yellow-hover active:scale-[0.99] transition"
        >
          <RotateCcw size={20} className="text-tcs-blue flex-shrink-0" />
          <span>{t.gymAgain}</span>
        </button>
      </div>
    );
  }

  const explain = t[`gymExplain${index + 1}` as keyof Dict] as string;

  return (
    <div className="rounded-[24px] bg-surface border border-border p-4 sm:p-5 space-y-5 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold uppercase tracking-wide text-slate-600">
          {t.gymScenario} {index + 1} / {total}
        </span>
        <button
          type="button"
          onClick={quit}
          className="text-sm font-bold text-tcs-blue hover:underline px-2 py-1"
        >
          {t.gymQuit}
        </button>
      </div>

      <div className="flex gap-1.5" aria-hidden="true">
        {SCENARIOS.map((_, i) => (
          <span
            key={i}
            className={`h-2.5 flex-1 rounded-sm transition-colors ${
              i < index ? 'bg-tcs-blue' : i === index ? 'bg-tcs-yellow border border-tcs-blue' : 'bg-border'
            }`}
          />
        ))}
      </div>

      {voiceMode && (
        <button
          type="button"
          onClick={() => void speakFallback(scenario.voiceText[lang], lang)}
          className="inline-flex max-w-full items-center gap-2 rounded-[12px] bg-surface-muted border-2 border-border text-tcs-blue font-bold px-4 py-3 text-left hover:border-tcs-blue active:scale-[0.99] transition"
        >
          <Volume2 size={20} className="flex-shrink-0" />
          <span>{t.gymPlayVoice}</span>
        </button>
      )}

      <p className="text-xl font-bold leading-snug text-ink break-words">
        {t[`gymQ${index + 1}` as keyof Dict] as string}
      </p>

      <div className="flex flex-col gap-3 min-w-0">
        {(['A', 'B'] as const).map((choice) => {
          const isPicked = picked === choice;
          const showAsCorrect = feedback !== null && choice === scenario.correct;
          const showAsWrong = feedback === 'wrong' && isPicked;
          return (
            <button
              key={choice}
              type="button"
              disabled={feedback !== null}
              onClick={() => answer(choice)}
              className={`w-full rounded-[16px] border-2 px-4 py-4 text-left font-bold text-base leading-snug transition disabled:cursor-default ${
                showAsCorrect
                  ? 'border-tcs-blue bg-brand-50 text-ink'
                  : showAsWrong
                    ? 'border-tcs-red bg-verdict-danger-soft text-ink'
                    : feedback !== null
                      ? 'border-border bg-surface text-slate-600'
                      : 'border-border bg-surface text-ink hover:border-tcs-blue hover:bg-brand-50'
              }`}
            >
              <span className="flex items-start gap-3 min-w-0">
                <span
                  className={`flex-shrink-0 h-8 w-8 rounded-[10px] flex items-center justify-center text-sm font-extrabold ${
                    showAsCorrect
                      ? 'bg-tcs-blue text-white'
                      : showAsWrong
                        ? 'bg-tcs-red text-white'
                        : 'bg-surface-muted text-tcs-blue'
                  }`}
                >
                  {showAsCorrect ? (
                    <CheckCircle2 size={18} />
                  ) : showAsWrong ? (
                    <XCircle size={18} />
                  ) : (
                    choice
                  )}
                </span>
                <span className="pt-0.5 min-w-0 break-words">{t[`gymQ${index + 1}${choice}` as keyof Dict] as string}</span>
              </span>
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-[20px] border border-border border-l-4 p-4 space-y-2 ${
            feedback === 'correct'
              ? 'border-l-tcs-blue bg-brand-50'
              : 'border-l-tcs-red bg-verdict-danger-soft'
          }`}
        >
          <p
            className={`font-bold text-base ${
              feedback === 'correct' ? 'text-tcs-blue' : 'text-tcs-red-deep'
            }`}
          >
            {feedback === 'correct' ? t.gymCorrect : t.gymWrong}
          </p>
          <p className="text-base font-normal text-ink leading-relaxed">{explain}</p>
          <button
            type="button"
            onClick={advance}
            className="mt-2 w-full rounded-[16px] border-2 border-tcs-blue bg-tcs-yellow text-ink font-bold text-lg py-4 px-5 hover:bg-tcs-yellow-hover active:scale-[0.99] transition"
          >
            {index + 1 < total ? t.gymNext : t.gymFinish}
          </button>
        </div>
      )}
    </div>
  );
}
