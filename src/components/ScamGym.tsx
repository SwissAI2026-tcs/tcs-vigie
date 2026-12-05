import { useEffect, useMemo, useState } from 'react';
import { Dumbbell, Volume2, Flame, Star, Trophy, Zap, RotateCcw, CheckCircle2, XCircle } from 'lucide-react';
import type { Lang, Dict } from '../lib/i18n';
import { speakFallback, stopSpeech, useVoiceMode } from '../lib/voice';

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

const QUESTION_TIME = 30;

function Confetti() {
  const bits = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        left: 6 + Math.random() * 88,
        delay: Math.random() * 0.35,
        color: ['#f59e0b', '#10b981', '#3b82f6', '#ef4444', '#8b5cf6'][i % 5],
        size: 6 + Math.random() * 6,
      })),
    [],
  );
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 h-24 overflow-hidden" aria-hidden>
      {bits.map((b, i) => (
        <span
          key={i}
          className="confetti-bit absolute block rounded-sm"
          style={{ left: `${b.left}%`, width: b.size, height: b.size * 0.6, background: b.color, animationDelay: `${b.delay}s` }}
        />
      ))}
    </div>
  );
}

export default function ScamGym({ lang, t }: Props) {
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [picked, setPicked] = useState<'A' | 'B' | null>(null);
  const [done, setDone] = useState(false);
  const [timeLeft, setTimeLeft] = useState(QUESTION_TIME);
  const voiceMode = useVoiceMode();

  useEffect(() => () => stopSpeech(), []);

  const scenario = SCENARIOS[index];
  const total = SCENARIOS.length;

  useEffect(() => {
    if (!started || done || feedback !== null) return;
    if (timeLeft <= 0) {
      // Out of time counts as a miss.
      setFeedback('wrong');
      setPicked(null);
      setStreak(0);
      const to = setTimeout(() => {
        setFeedback(null);
        setPicked(null);
        if (index + 1 < total) {
          setIndex((i) => i + 1);
          setTimeLeft(QUESTION_TIME);
        } else setDone(true);
      }, 1600);
      return () => clearTimeout(to);
    }
    const to = setTimeout(() => setTimeLeft((s) => s - 1), 1000);
    return () => clearTimeout(to);
  }, [started, done, feedback, timeLeft, index, total]);

  const answer = (choice: 'A' | 'B') => {
    if (feedback) return;
    const ok = choice === scenario.correct;
    setPicked(choice);
    setFeedback(ok ? 'correct' : 'wrong');
    if (ok) {
      setScore((s) => s + 10 + Math.min(timeLeft, 10) + streak * 5);
      setStreak((s) => s + 1);
      if (voiceMode) speakFallback(t.gymCorrect, lang);
    } else {
      setStreak(0);
      if (voiceMode) speakFallback(t.gymWrong, lang);
    }
    setTimeout(() => {
      setFeedback(null);
      setPicked(null);
      if (index + 1 < total) {
        setIndex((i) => i + 1);
        setTimeLeft(QUESTION_TIME);
      } else setDone(true);
    }, 1800);
  };

  const restart = () => {
    setStarted(true);
    setIndex(0);
    setScore(0);
    setStreak(0);
    setDone(false);
    setFeedback(null);
    setPicked(null);
    setTimeLeft(QUESTION_TIME);
    stopSpeech();
  };

  const timePct = Math.max(0, (timeLeft / QUESTION_TIME) * 100);
  const stars = score >= 55 ? 3 : score >= 35 ? 2 : score > 0 ? 1 : 0;

  if (!started) {
    return (
      <div className="animate-pop rounded-3xl bg-gradient-to-b from-brand-600 to-brand-800 p-1">
        <div className="rounded-[22px] bg-white px-6 py-10 text-center">
          <div className="mx-auto w-20 h-20 rounded-3xl bg-amber-100 flex items-center justify-center animate-float shadow-lg shadow-amber-200/50">
            <Dumbbell size={40} className="text-amber-600" />
          </div>
          <h2 className="font-display mt-5 text-3xl font-extrabold text-slate-900">{t.gymTitle}</h2>
          <p className="mt-2 text-lg text-slate-600 leading-snug">{t.gymIntro}</p>
          <div className="mt-6 flex items-center justify-center gap-6 text-sm font-bold text-slate-500">
            <span className="flex items-center gap-1.5"><Zap size={16} className="text-amber-500" /> +10</span>
            <span className="flex items-center gap-1.5"><Flame size={16} className="text-orange-500" /> +5</span>
            <span className="flex items-center gap-1.5"><Star size={16} className="text-amber-400" /> x3</span>
          </div>
          <button
            onClick={restart}
            className="mt-7 w-full rounded-2xl bg-gradient-to-b from-amber-400 to-amber-500 text-amber-950 font-extrabold text-xl py-5 shadow-lg shadow-amber-300/60 hover:from-amber-300 hover:to-amber-400 active:scale-[0.97] transition"
          >
            {t.gymStart}
          </button>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div className="animate-pop rounded-3xl bg-gradient-to-b from-brand-600 to-brand-800 p-1 relative overflow-hidden">
        {stars > 0 && <Confetti />}
        <div className="rounded-[22px] bg-white px-6 py-10 text-center">
          <div className="mx-auto w-20 h-20 rounded-full bg-emerald-100 flex items-center justify-center animate-pop">
            <Trophy size={40} className="text-emerald-600" />
          </div>
          <h2 className="font-display mt-4 text-3xl font-extrabold text-slate-900">{t.gymDone}</h2>
          <div className="mt-4 flex items-center justify-center gap-2">
            {[1, 2, 3].map((s) => (
              <Star
                key={s}
                size={44}
                className={`animate-star ${s <= stars ? 'text-amber-400' : 'text-slate-200'}`}
                style={{ animationDelay: `${0.2 + s * 0.25}s` }}
                fill={s <= stars ? 'currentColor' : 'none'}
              />
            ))}
          </div>
          <p className="mt-4 text-xl font-extrabold text-brand-700">
            {t.gymScore} : <span className="text-3xl">{score}</span>
          </p>
          <button
            onClick={restart}
            className="mt-7 w-full rounded-2xl bg-brand-700 text-white font-extrabold text-lg py-4 flex items-center justify-center gap-2 hover:bg-brand-800 active:scale-[0.98] transition"
          >
            <RotateCcw size={20} /> {t.gymAgain}
          </button>
        </div>
      </div>
    );
  }

  const timeCritical = timeLeft <= 10;

  return (
    <div className="animate-pop rounded-3xl bg-gradient-to-b from-brand-600 to-brand-800 p-1">
      <div className="rounded-[22px] bg-white px-5 py-6">
        {/* Top bar: progress + score + streak */}
        <div className="flex items-center gap-3">
          <div className="flex gap-1.5 flex-1">
            {SCENARIOS.map((_, i) => (
              <span key={i} className={`h-3 flex-1 rounded-full transition-colors duration-300 ${i < index ? 'bg-emerald-500' : i === index ? 'bg-amber-400' : 'bg-slate-200'}`} />
            ))}
          </div>
          <span className="flex items-center gap-1 text-sm font-extrabold text-brand-700">
            <Zap size={16} className="text-amber-500" /> {score}
          </span>
          <span className={`flex items-center gap-1 text-sm font-extrabold transition ${streak >= 2 ? 'text-orange-600' : 'text-slate-300'}`}>
            <Flame size={16} className={streak >= 2 ? 'text-orange-500' : 'text-slate-300'} /> {streak}
          </span>
        </div>

        {/* Timer bar */}
        <div className="mt-4 h-2.5 rounded-full bg-slate-100 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-1000 ease-linear ${timeCritical ? 'bg-red-500' : 'bg-emerald-500'}`}
            style={{ width: `${timePct}%` }}
          />
        </div>

        <div className="mt-2 flex items-center justify-between">
          <span className="text-sm font-bold uppercase tracking-wide text-slate-400">
            {t.gymScenario} {index + 1} / {total}
          </span>
          <span className={`text-sm font-extrabold tabular-nums ${timeCritical ? 'text-red-600' : 'text-slate-500'}`}>
            {timeLeft}s
          </span>
        </div>

        {voiceMode && (
          <button
            onClick={() => speakFallback(scenario.voiceText[lang], lang)}
            className="mt-4 flex items-center gap-2 rounded-full bg-brand-50 border-2 border-brand-200 text-brand-800 font-bold px-5 py-3 hover:bg-brand-100 hover:border-brand-300 active:scale-95 transition"
          >
            <Volume2 size={20} /> {t.gymPlayVoice}
          </button>
        )}

        <p className="mt-5 text-xl font-extrabold leading-snug text-slate-900">{t[`gymQ${index + 1}` as keyof Dict] as string}</p>

        <div className="mt-6 grid gap-3">
          {(['A', 'B'] as const).map((choice) => {
            const isPicked = picked === choice;
            const showAsCorrect = feedback && choice === scenario.correct;
            const showAsWrong = feedback === 'wrong' && isPicked;
            return (
              <button
                key={choice}
                disabled={feedback !== null}
                onClick={() => answer(choice)}
                className={`w-full rounded-2xl border-[3px] px-5 py-5 text-left font-bold text-lg leading-snug transition-all duration-200 active:scale-[0.98] disabled:cursor-default ${
                  showAsCorrect
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-900 animate-flash-correct'
                    : showAsWrong
                      ? `border-red-500 bg-red-50 text-red-900 ${feedback ? 'animate-shake' : ''}`
                      : feedback
                        ? 'border-slate-100 bg-slate-50 text-slate-400'
                        : 'border-slate-200 bg-white text-slate-900 hover:border-brand-400 hover:bg-brand-50'
                }`}
              >
                <span className="flex items-center gap-3">
                  <span
                    className={`flex-shrink-0 h-9 w-9 rounded-xl flex items-center justify-center text-base font-extrabold ${
                      showAsCorrect
                        ? 'bg-emerald-500 text-white'
                        : showAsWrong
                          ? 'bg-red-500 text-white'
                          : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {showAsCorrect ? <CheckCircle2 size={20} /> : showAsWrong ? <XCircle size={20} /> : choice}
                  </span>
                  {t[`gymQ${index + 1}${choice}` as keyof Dict] as string}
                </span>
              </button>
            );
          })}
        </div>

        {feedback && (
          <div className={`mt-5 rounded-2xl px-5 py-4 font-extrabold text-lg text-center animate-pop ${feedback === 'correct' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
            {feedback === 'correct' ? (
              <span className="flex items-center justify-center gap-2">
                <Star size={22} className="text-amber-500" fill="currentColor" /> {t.gymCorrect} +{10 + Math.min(timeLeft, 10) + (streak - 1) * 5}
              </span>
            ) : (
              t.gymWrong
            )}
          </div>
        )}
      </div>
    </div>
  );
}
