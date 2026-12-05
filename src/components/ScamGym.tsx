import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Flame,
  Lock,
  Medal,
  QrCode,
  RotateCcw,
  ScanLine,
  Target,
  Volume2,
  XCircle,
} from 'lucide-react';
import type { Dict, Lang } from '../lib/i18n';
import { speakFallback, stopSpeech, useVoiceMode } from '../lib/voice';
import { playGymCue } from '../lib/audioFeedback';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { useCountUp } from '../hooks/useCountUp';
import { Confetti } from './Confetti';
import { PracticeQr } from './PracticeQr';
import { PRACTICE_ROUNDS, type PracticePart, type PracticeRound } from '../lib/practiceData';
import {
  BADGES,
  completeGym,
  flameSize,
  getProgress,
  levelDetails,
  recordGymAnswer,
  streakWeeks,
  type BadgeId,
  type Progress,
} from '../lib/progress';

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
      fr: 'Allô, c’est votre petit-fils. Je suis en détention, envoie 5000 francs par Twint tout de suite, ne préviens personne.',
      de: 'Hallo, hier ist Ihr Enkel. Ich sitze in Haft, schicke sofort 5000 Franken per Twint, sag es niemandem.',
      it: 'Pronto, sono Suo nipote. Sono stato arrestato, mandi subito 5000 franchi con Twint, non lo dica a nessuno.',
      en: 'Hello, this is your grandson. I have been detained, send 5,000 francs by Twint right away, tell no one.',
      es: 'Ola, soy Su nieto. Estoy detenido, mande ya 5000 francos por Twint, no se lo diga a nadie.',
      rm: 'Tgei, quei es Voss nepot. Jau sun en arrest, trametti ulteriur 5000 francs cun Twint, di quai a nagin.',
    },
  },
];

type Step =
  | { type: 'mc'; scenario: Scenario; index: number }
  | { type: 'tap'; round: PracticeRound };

const STEPS: Step[] = [
  ...SCENARIOS.map((scenario, index) => ({ type: 'mc' as const, scenario, index })),
  ...PRACTICE_ROUNDS.map((round) => ({ type: 'tap' as const, round })),
];
const TOTAL = STEPS.length;

const BADGE_ICONS: Record<BadgeId, typeof ScanLine> = {
  'first-check': ScanLine,
  'first-parking-qr': QrCode,
  'first-pdf': FileText,
  'three-fakes': Target,
  'four-week-streak': Flame,
};

const BADGE_KEYS: Record<BadgeId, keyof Dict> = {
  'first-check': 'progBadgeFirstCheck',
  'first-parking-qr': 'progBadgeFirstParking',
  'first-pdf': 'progBadgeFirstPdf',
  'three-fakes': 'progBadgeThreeFakes',
  'four-week-streak': 'progBadgeFourWeek',
};

const PART_LABELS: Record<PracticePart, keyof Dict> = {
  payee: 'payee',
  iban: 'iban',
  amount: 'amount',
  domain: 'domain',
};

function fmt(template: string, vars: Record<string, string>): string {
  return Object.entries(vars).reduce((acc, [k, v]) => acc.replace(`{${k}}`, v), template);
}

function partValue(round: PracticeRound, part: PracticePart): string {
  switch (part) {
    case 'payee':
      return round.payee;
    case 'iban':
      return round.iban ?? '';
    case 'amount':
      return round.amount;
    case 'domain':
      return round.domain ?? '';
  }
}

export default function ScamGym({ lang, t }: Props) {
  const [started, setStarted] = useState(false);
  const [step, setStep] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [sessionPoints, setSessionPoints] = useState(0);
  const [newBadges, setNewBadges] = useState<BadgeId[]>([]);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [picked, setPicked] = useState<'A' | 'B' | PracticePart | null>(null);
  const [done, setDone] = useState(false);
  const [progress, setProgress] = useState<Progress>(() => getProgress());
  const [confetti, setConfetti] = useState(false);
  const voiceMode = useVoiceMode();
  const reducedMotion = usePrefersReducedMotion();
  const feedbackRef = useRef<HTMLDivElement | null>(null);

  const displayPoints = useCountUp(progress.points, !reducedMotion);
  const level = levelDetails(progress.points);
  const streak = streakWeeks(progress.activityWeeks);

  useEffect(() => () => stopSpeech(), []);

  useEffect(() => {
    if (!feedback) return;
    feedbackRef.current?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'nearest',
    });
  }, [feedback, reducedMotion]);

  useEffect(() => {
    if (!done || reducedMotion) {
      setConfetti(false);
      return;
    }
    setConfetti(false);
    const timer = window.setTimeout(() => setConfetti(true), 350);
    return () => window.clearTimeout(timer);
  }, [done, reducedMotion]);

  const current = STEPS[step];
  const mc = current?.type === 'mc' ? current : null;
  const tap = current?.type === 'tap' ? current : null;

  const registerAnswer = (ok: boolean) => {
    playGymCue(ok ? 'correct' : 'wrong');
    const result = recordGymAnswer(ok);
    setProgress(result.progress);
    if (ok) {
      setCorrectCount((c) => c + 1);
      setSessionPoints((p) => p + result.pointsAwarded);
      setNewBadges((prev) => [...prev, ...result.newBadges.filter((b) => !prev.includes(b))]);
    }
  };

  const answerMc = (choice: 'A' | 'B') => {
    if (feedback || !mc) return;
    const ok = choice === mc.scenario.correct;
    const explain = t[`gymExplain${mc.index + 1}` as keyof Dict] as string;
    setPicked(choice);
    setFeedback(ok ? 'correct' : 'wrong');
    registerAnswer(ok);
    if (voiceMode) {
      void speakFallback(`${ok ? t.gymCorrect : t.gymWrong} ${explain}`, lang);
    }
  };

  const answerTap = (part: PracticePart) => {
    if (feedback || !tap) return;
    const ok = part === tap.round.answer;
    setPicked(part);
    setFeedback(ok ? 'correct' : 'wrong');
    registerAnswer(ok);
  };

  const advance = () => {
    stopSpeech();
    setFeedback(null);
    setPicked(null);
    if (step + 1 < TOTAL) {
      setStep((s) => s + 1);
    } else {
      const result = completeGym();
      setProgress(result.progress);
      setNewBadges((prev) => [...prev, ...result.newBadges.filter((b) => !prev.includes(b))]);
      setDone(true);
    }
  };

  const restart = () => {
    stopSpeech();
    setStarted(true);
    setStep(0);
    setCorrectCount(0);
    setSessionPoints(0);
    setNewBadges([]);
    setDone(false);
    setFeedback(null);
    setPicked(null);
    setProgress(getProgress());
    setConfetti(false);
  };

  const quit = () => {
    stopSpeech();
    setStarted(false);
    setStep(0);
    setCorrectCount(0);
    setSessionPoints(0);
    setNewBadges([]);
    setDone(false);
    setFeedback(null);
    setPicked(null);
  };

  const levelName = t[`progLevel${level.id[0].toUpperCase()}${level.id.slice(1)}` as keyof Dict] as string;
  const levelPercent = Math.round(level.progress * 100);

  if (!started) {
    return (
      <div className="rounded-[24px] bg-surface border border-border p-6 space-y-4">
        <div className="flex items-center gap-3">
          <Target size={28} className="text-tcs-blue flex-shrink-0" />
          <h2 className="font-display text-2xl font-extrabold text-ink">{t.gymTitle}</h2>
        </div>
        <p className="text-base text-slate-600 leading-relaxed text-pretty">{t.gymIntro}</p>
        <p className="text-sm font-semibold text-slate-600">{t.gymSelfPaced}</p>
        <div className="rounded-[16px] border border-border bg-surface-muted p-4 space-y-2">
          <p className="text-sm font-bold uppercase tracking-wide text-slate-600">{t.progLevel}</p>
          <p className="text-lg font-extrabold text-ink">
            {levelName} · {displayPoints} {t.progPoints}
          </p>
          <div
            className="h-3 w-full overflow-hidden rounded-full bg-border"
            role="progressbar"
            aria-label={t.progLevel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={levelPercent}
          >
            <div className="gym-progress-fill h-full rounded-full bg-tcs-blue" style={{ width: `${levelPercent}%` }} />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <Flame
              size={Math.max(18, flameSize(streak) - 10)}
              className={streak > 0 ? 'text-tcs-blue' : 'text-border'}
              aria-hidden="true"
            />
            <p className="text-sm font-bold text-ink">
              {streak > 0
                ? fmt(streak === 1 ? t.progStreakOne : t.progStreakWeeks, { n: String(streak) })
                : t.progStreakNone}
            </p>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">{t.progPrivacy}</p>
        </div>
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
      <div className="relative overflow-hidden rounded-[24px] bg-surface border border-border p-6 space-y-4">
        {confetti && !reducedMotion ? <Confetti /> : null}
        <div className="flex items-center gap-3">
          <Medal size={28} className="text-tcs-blue flex-shrink-0" />
          <h2 className="font-display text-2xl font-extrabold text-ink">{t.gymDone}</h2>
        </div>
        <p className="text-lg font-bold text-tcs-blue">
          {t.gymScoreOf.replace('{ok}', String(correctCount)).replace('{total}', String(TOTAL))}
        </p>
        <p className="text-base font-bold text-ink">
          {fmt(t.progSessionPoints, { points: String(sessionPoints) })}
        </p>

        <div className="rounded-[16px] border border-border bg-surface-muted p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold uppercase tracking-wide text-slate-600">{t.progLevel}</p>
            <p className="text-base font-extrabold text-ink">{levelName}</p>
          </div>
          <p className="text-xl font-extrabold text-tcs-blue">
            {displayPoints} {t.progPoints}
          </p>
          <div
            className="h-3 w-full overflow-hidden rounded-full bg-border"
            role="progressbar"
            aria-label={t.progLevel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={levelPercent}
          >
            <div className="gym-progress-fill h-full rounded-full bg-tcs-blue" style={{ width: `${levelPercent}%` }} />
          </div>
          <div className="flex items-center gap-2">
            <Flame
              size={Math.max(18, flameSize(streak) - 10)}
              className={streak > 0 ? 'text-tcs-blue' : 'text-border'}
              aria-hidden="true"
            />
            <p className="text-sm font-bold text-ink">
              {streak > 0
                ? fmt(streak === 1 ? t.progStreakOne : t.progStreakWeeks, { n: String(streak) })
                : t.progStreakNone}
            </p>
          </div>
        </div>

        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-slate-600 mb-2">{t.progBadges}</p>
          <ul className="grid grid-cols-2 gap-2 list-none p-0 m-0">
            {BADGES.map((badge) => {
              const unlocked = progress.badges.includes(badge);
              const isNew = newBadges.includes(badge);
              const Icon = BADGE_ICONS[badge];
              return (
                <li
                  key={badge}
                  className={`min-w-0 rounded-[14px] border p-3 ${
                    unlocked ? 'border-tcs-blue bg-surface' : 'border-border bg-surface-muted'
                  } ${isNew ? 'ring-2 ring-tcs-yellow' : ''}`}
                >
                  <Icon
                    size={22}
                    className={`flex-shrink-0 ${unlocked ? 'text-tcs-blue' : 'text-border'}`}
                    aria-hidden="true"
                  />
                  <p className="m-0 mt-1 text-sm font-bold text-ink break-words">
                    {String(t[BADGE_KEYS[badge]])}
                    {isNew ? ` · ${t.progNew}` : ''}
                  </p>
                  {!unlocked ? (
                    <p className="m-0 mt-1 flex items-center gap-1 text-xs text-slate-600">
                      <Lock size={12} className="flex-shrink-0 text-tcs-blue" aria-hidden="true" />
                      {t.progLocked}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">{t.progPrivacy}</p>

        <button
          onClick={restart}
          className="w-full rounded-[16px] border-2 border-tcs-blue bg-tcs-yellow text-ink font-bold text-lg py-4 px-5 flex items-center justify-center gap-2 hover:bg-tcs-yellow-hover active:scale-[0.99] transition"
        >
          <RotateCcw size={20} className="text-tcs-blue flex-shrink-0" />
          <span>{t.gymAgain}</span>
        </button>
        <button
          onClick={quit}
          className="w-full rounded-[16px] border-2 border-tcs-blue bg-surface text-tcs-blue font-bold text-base py-3 px-5 hover:bg-brand-50 active:scale-[0.99] transition"
        >
          {t.back}
        </button>
      </div>
    );
  }

  const cardMotion =
    feedback && !reducedMotion ? (feedback === 'correct' ? 'gym-bounce' : 'gym-shake') : '';

  return (
    <div className="rounded-[24px] bg-surface border border-border p-4 sm:p-5 space-y-5 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold uppercase tracking-wide text-slate-600">
          {t.gymScenario} {step + 1} / {TOTAL}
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
        {STEPS.map((s, i) => (
          <span
            key={s.type === 'mc' ? `mc-${s.index}` : `tap-${s.round.id}`}
            className={`h-2.5 flex-1 rounded-sm transition-colors ${
              i < step ? 'bg-tcs-blue' : i === step ? 'bg-tcs-yellow border border-tcs-blue' : 'bg-border'
            }`}
          />
        ))}
      </div>

      {mc && voiceMode && (
        <button
          type="button"
          onClick={() => void speakFallback(mc.scenario.voiceText[lang], lang)}
          className="inline-flex max-w-full items-center gap-2 rounded-[12px] bg-surface-muted border-2 border-border text-tcs-blue font-bold px-4 py-3 text-left hover:border-tcs-blue active:scale-[0.99] transition"
        >
          <Volume2 size={20} className="flex-shrink-0" />
          <span>{t.gymPlayVoice}</span>
        </button>
      )}

      {mc && (
        <>
          <p className="text-xl font-bold leading-snug text-ink break-words">
            {t[`gymQ${mc.index + 1}` as keyof Dict] as string}
          </p>

          <div className="flex flex-col gap-3 min-w-0">
            {(['A', 'B'] as const).map((choice) => {
              const isPicked = picked === choice;
              const showAsCorrect = feedback !== null && choice === mc.scenario.correct;
              const showAsWrong = feedback === 'wrong' && isPicked;
              return (
                <button
                  key={choice}
                  type="button"
                  disabled={feedback !== null}
                  onClick={() => answerMc(choice)}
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
                    <span className="pt-0.5 min-w-0 break-words">{t[`gymQ${mc.index + 1}${choice}` as keyof Dict] as string}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {tap && (
        <>
          <p className="text-sm font-bold text-slate-600">{t.gymTapHint}</p>
          <div
            className={`rounded-[24px] border border-border bg-surface p-4 ${cardMotion}`}
            data-round={tap.round.id}
            data-feedback={feedback ?? ''}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-base font-bold text-ink">
                  {tap.round.kind === 'bill' ? t.gymBill : t.gymParking}
                </p>
                <p className="mt-1 inline-block rounded-full border border-tcs-blue bg-verdict-caution-soft px-2 py-0.5 text-xs font-bold text-tcs-blue">
                  {t.gymDemoBadge}
                </p>
              </div>
              <PracticeQr seed={tap.round.id} />
            </div>

            <div className="mt-4 flex flex-col gap-3">
              {(['payee', 'iban', 'amount', 'domain'] as const).map((part) => {
                const value = partValue(tap.round, part);
                if (!value) return null;
                const isAnswer = tap.round.answer === part;
                const isPicked = picked === part;
                const showAsCorrect = feedback !== null && isAnswer;
                const showAsWrong = feedback === 'wrong' && isPicked && !isAnswer;
                return (
                  <button
                    key={part}
                    type="button"
                    disabled={feedback !== null}
                    onClick={() => answerTap(part)}
                    className={`w-full rounded-[16px] border-2 px-4 py-3 text-left transition disabled:cursor-default ${
                      showAsCorrect
                        ? 'border-tcs-blue bg-brand-50'
                        : showAsWrong
                          ? 'border-tcs-red bg-verdict-danger-soft'
                          : feedback !== null
                            ? 'border-border bg-surface opacity-70'
                            : 'border-border bg-surface hover:border-tcs-blue hover:bg-brand-50'
                    }`}
                  >
                    <span className="flex items-center justify-between gap-3 min-w-0">
                      <span className="text-sm font-bold uppercase tracking-wide text-slate-600">
                        {String(t[PART_LABELS[part]])}
                      </span>
                      {showAsCorrect ? (
                        <CheckCircle2 size={18} className="flex-shrink-0 text-tcs-blue" />
                      ) : showAsWrong ? (
                        <XCircle size={18} className="flex-shrink-0 text-tcs-red" />
                      ) : null}
                    </span>
                    <span className="mt-1 block text-base font-bold text-ink break-words">{value}</span>
                    {part === 'payee' && tap.round.accountHolder ? (
                      <span className="mt-1 block text-sm text-slate-600 break-words">
                        {fmt(t.gymAccountHolder, { name: tap.round.accountHolder })}
                      </span>
                    ) : null}
                    {part === 'domain' && tap.round.officialDomain ? (
                      <span className="mt-1 block text-sm text-slate-600 break-words">
                        {fmt(t.gymOfficialDomain, { domain: tap.round.officialDomain })}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {feedback && (
        <div
          ref={feedbackRef}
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
          <p className="text-base font-normal text-ink leading-relaxed">
            {mc
              ? (t[`gymExplain${mc.index + 1}` as keyof Dict] as string)
              : tap
                ? (t[tap.round.whyKey] as string)
                : ''}
          </p>
          <button
            type="button"
            onClick={advance}
            className="mt-2 w-full rounded-[16px] border-2 border-tcs-blue bg-tcs-yellow text-ink font-bold text-lg py-4 px-5 hover:bg-tcs-yellow-hover active:scale-[0.99] transition"
          >
            {step + 1 < TOTAL ? t.gymNext : t.gymFinish}
          </button>
        </div>
      )}
    </div>
  );
}
