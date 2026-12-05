import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Camera, ImagePlus, ClipboardPaste, FileText, Send, Loader2, Sparkles, Mic, Megaphone, Square, WifiOff, Navigation, ChevronDown, Shield, Radar as RadarIcon, ScanLine,
} from 'lucide-react';
import { LANGS, dict, type Lang } from '../lib/i18n';
import { decodePayload, decodeImageFile } from '../lib/decode';
import type { DecodedPayload } from '../lib/decode';
import { assessRisk, hasBrokenQrBillFlag } from '../lib/risk';
import type { RiskResult, RiskTier } from '../lib/risk';
import { playNeutralCue, playVerdictCue, unlockAudio } from '../lib/audioFeedback';
import { buildRadarArtifact, REGIONS } from '../lib/privacy';
import { lookupRadarHit, submitReport, matchProviderAlerts, recordScanEvent } from '../lib/radar';
import type { ProviderAlert } from '../lib/radar';
import { runForensics, analyzeContactDomainFlags } from '../engine/forensicAnalyzer';
import type { ForensicFlag } from '../engine/forensicAnalyzer';
import { runAiAnalysis, analyzeImage, transcribeAudio, speakWithCloud, resolveShortLink } from '../lib/ai';
import type { AiAnalysis } from '../lib/ai';
import { getVoiceMode, speak, stopSpeech, useVoiceMode } from '../lib/voice';
import { demoPayload } from '../lib/demo';
import { getActiveAlerts } from '../lib/threatSnapshot';
import { sanitizeForAi } from '../lib/promptInjection';
import { queueReport, flushOutbox, getQueuedCount, type OutboxReport } from '../lib/outbox';
import { getConsent, setConsent } from '../lib/consent';
import { getDefaultRegion, nearestCoveredRegion, setDefaultRegion, useDefaultRegion } from '../lib/region';
import { findAppHandoffProvider } from '../lib/appHandoff';
import CameraScanner from '../components/CameraScanner';
import ResultCard from '../components/ResultCard';
import { extractPdf, warmPdfAssets } from '../lib/pdfExtract';
import type { PdfSignals } from '../lib/pdfExtract';
import { recordScan } from '../lib/progress';

type Stage = 'input' | 'context' | 'result';
type BusyKind = 'local' | 'cloud' | 'image' | 'audio' | 'pdf' | null;
type ReportState = 'idle' | 'sending' | 'done' | 'queued' | 'error';

const STORE_KEY = 'vigie:scan-state';
const EVIDENCE_KEY = 'vigie:evidence';
const SCAN_STATE_EVENT = 'vigie:scan-state';

// In-flight analyses deliberately survive unmount (tab switches): the
// promise keeps running and persists its result directly, then broadcasts
// so a remounted ScanView picks it up.
function persistScanState(s: Stage, a: Analysis | null, r: ReportState) {
  try {
    if (a) {
      sessionStorage.setItem(STORE_KEY, JSON.stringify({ stage: s, analysis: a, reportState: r }));
    } else {
      sessionStorage.removeItem(STORE_KEY);
    }
  } catch {
    // Storage blocked/full — persistence is best-effort only.
  }
  window.dispatchEvent(new Event(SCAN_STATE_EVENT));
}

interface Analysis {
  payload: DecodedPayload;
  risk: RiskResult;
  ai: AiAnalysis | null;
  extractedText: string | null;
  radarHits: number;
  radarCheck: 'match' | 'different' | null;
  artifactHash: string | null;
  expecting: boolean | null;
  providerAlerts: ProviderAlert[];
  forensicDetails: string[];
  pdfFlags: ForensicFlag[];
  pdfSpecimen: boolean;
  gps: { lat: number; lon: number } | null;
}

// Removes debtor / personal references / named entities before any cloud call (FADP Art. 5/6).
function stripPii(text: string): string {
  return text
    .split(/\r?\n/)
    .filter((l) => !/^\/? (ADR|ULT|ULTSTR|ULTPST|ULTCTRY|UDR|UDRSTR|UDRPST|UDRCTRY)\b/i.test(l))
    .join('\n')
    .replace(/\/[A-Z]{2}\d{19}/g, '/IBAN-REDACTED')
    .replace(/\b[0-9]{6,27}\b/g, '[REF]')
    .replace(/(MDT|S1|S2|S3|S4|S5|S6|S7|S8|S9|S10|S11)[./][^\n\r]*/g, '[BILLING-INFO]');
}

export default function ScanView({ lang }: { lang: Lang }) {
  const navigate = useNavigate();
  const location = useLocation();
  const t = dict[lang];
  const locale = LANGS.find((l) => l.id === lang)?.voice ?? 'fr-CH';
  const [stored] = useState(() => {
    try {
      const raw = sessionStorage.getItem(STORE_KEY);
      return raw
        ? (JSON.parse(raw) as { stage?: Stage; analysis?: Analysis | null; reportState?: ReportState })
        : null;
    } catch {
      return null;
    }
  });
  const [stage, setStage] = useState<Stage>(
    stored?.analysis && (stored.stage === 'context' || stored.stage === 'result') ? stored.stage : 'input',
  );
  const [cameraOn, setCameraOn] = useState(false);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [busy, setBusy] = useState<BusyKind>(null);
  const [busyElapsed, setBusyElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(stored?.analysis ?? null);
  const [reportState, setReportState] = useState<ReportState>(stored?.reportState ?? 'idle');
  // Artifact hash carried over from a Radar alert card ("Vérifier dans Scanner").
  const [expectedRadarHash, setExpectedRadarHash] = useState<string | null>(null);
  const [contextBusy, setContextBusy] = useState(false);
  const defaultRegion = useDefaultRegion();
  const [region, setRegion] = useState<string>(() => {
    if (stored?.analysis?.payload.kind === 'parking_url') {
      return stored.analysis.gps ? nearestCoveredRegion(stored.analysis.gps.lat, stored.analysis.gps.lon) : '';
    }
    return getDefaultRegion();
  });
  const [gpsReportBusy, setGpsReportBusy] = useState(false);
  const [gpsReportError, setGpsReportError] = useState(false);
  const [consentAsk, setConsentAsk] = useState(false);
  const [gpsAsk, setGpsAsk] = useState<{ answer: boolean | null } | null>(null);
  const [gpsDeclined, setGpsDeclined] = useState(false);
  const imgRef = useRef<HTMLInputElement>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLInputElement>(null);
  const [speaking, setSpeaking] = useState(false);
  const speakSeq = useRef(0);
  const voiceMode = useVoiceMode();
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  // Verdict haptic/audio cue fires once per distinct verdict per analysis —
  // not again when the same result is re-rendered or restored.
  const verdictCueRef = useRef<{ analysis: Analysis | null; tier: RiskTier | null }>({ analysis: null, tier: null });
  const cueVerdict = (a: Analysis) => {
    if (verdictCueRef.current.analysis === a && verdictCueRef.current.tier === a.risk.tier) return;
    verdictCueRef.current = { analysis: a, tier: a.risk.tier };
    playVerdictCue(a.risk.tier);
  };

  const startAbort = () => {
    abortRef.current?.abort();
    abortRef.current = new AbortController();
  };
  const cancelAnalysis = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    stopSpeech();
    setSpeaking(false);
    setBusy(null);
    setNotice(t.cancelled);
  };

  // Elapsed seconds on long waits so a slow cloud call doesn't read as frozen.
  useEffect(() => {
    if (!busy) {
      setBusyElapsed(0);
      return;
    }
    const id = window.setInterval(() => setBusyElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(id);
  }, [busy]);

  // Keep the in-flight check across tab switches and refreshes.
  useEffect(() => {
    try {
      if (analysis) {
        sessionStorage.setItem(STORE_KEY, JSON.stringify({ stage, analysis, reportState }));
      } else {
        sessionStorage.removeItem(STORE_KEY);
      }
    } catch {
      // Storage blocked/full — persistence is best-effort only.
    }
  }, [stage, analysis, reportState]);

  useEffect(() => {
    const on = () => {
      try {
        const raw = sessionStorage.getItem(STORE_KEY);
        if (!raw) return;
        const s = JSON.parse(raw) as { stage?: Stage; analysis?: Analysis | null; reportState?: ReportState };
        if (!s.analysis) return;
        setAnalysis(s.analysis);
        if (s.stage === 'context' || s.stage === 'result') setStage(s.stage);
        if (s.reportState) setReportState(s.reportState);
      } catch {
        // Corrupt storage — ignore.
      }
    };
    window.addEventListener(SCAN_STATE_EVENT, on);
    return () => window.removeEventListener(SCAN_STATE_EVENT, on);
  }, []);

  // Parking QR codes resolve region from current GPS; bills/messages reuse the saved default.
  useEffect(() => {
    setGpsReportError(false);
    if (analysis?.payload.kind === 'parking_url') {
      setRegion(analysis.gps ? nearestCoveredRegion(analysis.gps.lat, analysis.gps.lon) : '');
    } else {
      setRegion(getDefaultRegion());
    }
  }, [analysis?.payload.kind, analysis?.gps?.lat, analysis?.gps?.lon]);

  useEffect(() => {
    if (analysis?.payload.kind !== 'parking_url') {
      setRegion(defaultRegion);
    }
  }, [defaultRegion, analysis?.payload.kind]);

  const offlineRef = useRef(!navigator.onLine);
  offlineRef.current = !navigator.onLine;
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [pendingReports, setPendingReports] = useState(0);

  useEffect(() => {
    const on = () => { offlineRef.current = false; setIsOffline(false); };
    const off = () => { offlineRef.current = true; setIsOffline(true); };
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  // FR-1: warm the PDF reader assets while online so airplane-mode PDF checks
  // work without a prior PDF upload.
  useEffect(() => {
    void warmPdfAssets();
  }, []);

  // PWA share target: content shared from another app (SMS, mail, browser)
  // lands here as ?url= or ?text= and prefills the paste box for one tap.
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const sharedUrl = params.get('url');
      const sharedText = params.get('text');
      const raw = sharedUrl || sharedText;
      if (!raw) return;
      setPasteMode(true);
      setPasteText(raw);
      params.delete('url');
      params.delete('text');
      const qs = params.toString();
      window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
    } catch {
      // Share intake must never break the normal scan flow.
    }
  }, []);

  // Radar handoff: ?radar=<artifact_hash> marks this scan as a verification of
  // a specific community alert. The hash is already public (radar_summary);
  // we keep it for the session and strip it from the URL.
  useEffect(() => {
    try {
      const params = new URLSearchParams(location.search);
      const h = params.get('radar');
      if (!h || !/^[0-9a-f]{64}$/.test(h)) return;
      setExpectedRadarHash(h);
      params.delete('radar');
      const qs = params.toString();
      navigate({ pathname: location.pathname, search: qs ? `?${qs}` : '' }, { replace: true });
    } catch {
      // Handoff intake must never break the normal scan flow.
    }
  }, [location.search, location.pathname, navigate]);

  // FR-1: keep the queued-offline-report count fresh and sync on reconnect.
  useEffect(() => {
    void getQueuedCount().then(setPendingReports);
    const on = () => {
      void flushOutbox(async (r) => {
        if (getConsent() !== true) return false;
        const { submitReport } = await import('../lib/radar');
        const outcome = await submitReport({ kind: r.kind, iban: r.iban, creditorName: r.creditorName, rootDomain: r.rootDomain, region: r.region, risk: r.risk, synthetic: false, extractedText: r.extractedText, lat: r.lat, lon: r.lon });
        return outcome.ok;
      }).then((n) => { if (n > 0) setPendingReports(0); else void getQueuedCount().then(setPendingReports); });
    };
    window.addEventListener('online', on);
    const refreshCount = () => void getQueuedCount().then(setPendingReports);
    window.addEventListener('vigie:outbox-changed', refreshCount);
    void getQueuedCount().then(setPendingReports);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('vigie:outbox-changed', refreshCount);
    };
  }, []);

  const runAnalysis = useCallback(async (payload: DecodedPayload, extractedText: string | null = null, pdf: PdfSignals | null = null, source: 'pdf' | 'demo' | null = null) => {
    try {
      sessionStorage.removeItem(EVIDENCE_KEY);
    } catch {
      // Storage blocked — ignore.
    }
    startAbort();
    const signal = abortRef.current?.signal;
    setBusy('local');
    setError(null);
    setNotice(null);
    setGpsReportBusy(false);
    setGpsReportError(false);
    stopSpeech();
    setSpeaking(false);
    await new Promise((r) => setTimeout(r, 150));
    if (signal?.aborted) return;

    // FR-2: resolve shorteners server-side and judge the destination domain.
    if (!offlineRef.current && payload.url?.isShortener) {
      const resolved = await resolveShortLink(payload.url.url.startsWith('http') ? payload.url.url : `http://${payload.url.url}`, signal);
      if (signal?.aborted) return;
      if (resolved) {
        payload.url = { ...payload.url, rootDomain: resolved.finalDomain };
        payload.raw = `${payload.raw} -> ${resolved.finalUrl}`;
      }
    }

    const forensics = runForensics({
      kind: payload.kind,
      qrBill: payload.qrBill,
      url: payload.url,
      raw: extractedText || payload.raw,
      isParkingish: payload.kind === 'parking_url',
      gps: null,
    });

    const alerts = await getActiveAlerts();
    if (signal?.aborted) return;
    const matchedAlerts = matchProviderAlerts(alerts, {
      rootDomain: payload.url?.rootDomain,
      iid: payload.qrBill ? payload.qrBill.fields.iban.slice(4, 9) : null,
    });

    // PDF integrity + contact-domain signals (issue #3): tamper ids and the
    // neutral specimen mark come from the file itself; contact domains are
    // checked against the same active alerts used for URL forensics.
    const pdfFlags: ForensicFlag[] = [];
    if (pdf) {
      for (const id of pdf.tamper) pdfFlags.push({ id, severity: 'medium' });
      if (pdf.specimen) pdfFlags.push({ id: 'pdf_specimen', severity: 'low' });
      pdfFlags.push(...analyzeContactDomainFlags(pdf.contactDomains, alerts));
    }

    const artifact = buildRadarArtifact({
      kind: payload.kind,
      iban: payload.qrBill?.fields.iban,
      creditorName: payload.qrBill?.fields.creditorName,
      rootDomain: payload.url?.rootDomain,
      url: payload.url?.url,
    });
    // Server-side keyed hash (PRD privacy hardening): the client sends only
    // the artifact key; the HMAC is computed in the database. Gated by the
    // opt-in consent — no pseudonymised signal leaves the device otherwise.
    const share = getConsent() === true;
    const lookupRan = !offlineRef.current && share;
    const hit = lookupRan ? await lookupRadarHit(artifact) : null;
    if (signal?.aborted) return;
    const radarCount = hit?.report_count || 0;
    // Verification mode: the scanned artifact's server-side hash either is or
    // isn't the alert the user came from the Radar to check.
    const radarCheck = expectedRadarHash && lookupRan
      ? (hit?.artifact_hash === expectedRadarHash ? 'match' : 'different')
      : null;

    const isPureCleanAllowlistedUrl =
      !!payload.url &&
      payload.url.onAllowlist &&
      payload.url.isHttps &&
      !payload.url.isShortener &&
      payload.raw.trim() === payload.url.url.trim() &&
      matchedAlerts.length === 0 &&
      !forensics.flags.some((f) => f.severity === 'high' || f.severity === 'medium');

    let ai: AiAnalysis | null = null;
    if (!offlineRef.current && payload.kind !== 'qr_bill' && !isPureCleanAllowlistedUrl) {
      setBusy(extractedText ? 'image' : 'cloud');
      // Prompt-injection hygiene: strip hidden chars / injected instructions
      // BEFORE any LLM call and surface the flag locally.
      const clean = sanitizeForAi(stripPii(payload.raw));
      const outcome = await runAiAnalysis(payload.raw, lang, clean.text, signal);
      if (signal?.aborted) return;
      if (outcome.analysis) ai = outcome.analysis;
      if (clean.injectionFlagged) {
        ai = ai || { flags: [], explanation: null };
        ai.flags = [...ai.flags, 'prompt_injection'];
      }
    }
    forensics.flags.push(...pdfFlags);

    const riskInput = {
      kind: payload.kind,
      qrBill: payload.qrBill,
      url: payload.url,
      aiFlags: ai?.flags || [],
      forensicFlags: forensics.flags.map((f) => f.id),
      providerAlertSeverities: matchedAlerts.map((a) => a.severity),
      expectingPayment: null,
      radarHits: radarCount,
    };

    setBusy(null);
    const risk = assessRisk(riskInput);
    const next: Analysis = {
      payload,
      risk,
      ai,
      extractedText,
      radarHits: radarCount,
      radarCheck,
      artifactHash: hit?.artifact_hash || null,
      expecting: null,
      providerAlerts: matchedAlerts,
      forensicDetails: forensics.flags.map((f) => (f.detail ? `${f.id}:${f.detail}` : f.id)),
      pdfFlags,
      pdfSpecimen: !!pdf?.specimen,
      gps: null,
    };
    const isBrokenQrBill = payload.kind === 'qr_bill' && hasBrokenQrBillFlag(payload.qrBill);
    const isUnparseableQrBill =
      payload.kind === 'qr_bill' &&
      !isBrokenQrBill &&
      !!payload.qrBill?.flags.some((f) => f.id === 'qr_invalid');
    const nextStage: Stage = isBrokenQrBill || isUnparseableQrBill ? 'result' : 'context';

    setAnalysis(next);
    persistScanState(nextStage, next, 'idle');
    setStage(nextStage);
    setReportState('idle');
    if (isBrokenQrBill) {
      cueVerdict(next);
    } else if (isUnparseableQrBill) {
      verdictCueRef.current = { analysis: next, tier: next.risk.tier };
      playNeutralCue();
    }
    if (!offlineRef.current && share) void recordScanEvent(payload.kind, risk.tier);
    // Local, privacy-safe progression: silent +10 for a unique artifact
    // (one-way fingerprint of kind + IBAN / domain — never bill content).
    // Reporting, consent changes and demo scans never award points.
    if (source !== 'demo') {
      recordScan(
        [
          source === 'pdf' ? 'pdf' : payload.kind,
          payload.qrBill?.fields.iban ?? payload.url?.rootDomain ?? payload.raw.slice(0, 160),
        ],
        source === 'pdf' ? 'pdf' : payload.kind,
      );
    }
  }, [lang, expectedRadarHash]);

  const handleContext = async (answer: boolean | null, gpsConsent?: boolean) => {
    if (!analysis || contextBusy) return;
    unlockAudio();

    // FR-1.4: coarse GPS feeds only the parking/url zone check. The browser
    // permission dialog is raised only after an explicit in-UI consent on the
    // context screen — never as a surprise mid-answer.
    const wantsGps =
      analysis.gps === null &&
      !gpsDeclined &&
      (analysis.payload.kind === 'parking_url' || analysis.payload.kind === 'url') &&
      'geolocation' in navigator &&
      !!navigator.geolocation;
    if (wantsGps && gpsConsent === undefined) {
      setGpsAsk({ answer });
      return;
    }
    if (wantsGps && gpsConsent === false) setGpsDeclined(true);
    const doGps = wantsGps && gpsConsent !== false;
    let gps = analysis.gps;
    if (doGps) {
      setContextBusy(true);
      gps = await new Promise<{ lat: number; lon: number } | null>((resolve) => {
        const timer = setTimeout(() => resolve(null), 5000);
        navigator.geolocation.getCurrentPosition(
          (pos) => { clearTimeout(timer); resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }); },
          () => { clearTimeout(timer); resolve(null); },
          { timeout: 4500, maximumAge: 0 },
        );
      });
      setContextBusy(false);
    }

    // Re-run forensics with the position so zone-mismatch flags join the verdict.
    let forensicDetails = analysis.forensicDetails;
    if (doGps) {
      const forensics = runForensics({
        kind: analysis.payload.kind,
        qrBill: analysis.payload.qrBill,
        url: analysis.payload.url,
        raw: analysis.extractedText || analysis.payload.raw,
        isParkingish: analysis.payload.kind === 'parking_url',
        gps,
      });
      forensics.flags.push(...(analysis.pdfFlags || []));
      forensicDetails = forensics.flags.map((f) => (f.detail ? `${f.id}:${f.detail}` : f.id));
    }

    const updated = assessRisk({
      kind: analysis.payload.kind,
      qrBill: analysis.payload.qrBill,
      url: analysis.payload.url,
      aiFlags: analysis.ai?.flags || [],
      forensicFlags: forensicDetails.map((d) => d.split(':')[0]),
      providerAlertSeverities: analysis.providerAlerts.map((a) => a.severity),
      expectingPayment: answer,
      radarHits: analysis.radarHits,
    });
    const next: Analysis = { ...analysis, risk: updated, expecting: answer, gps, forensicDetails };
    setAnalysis(next);
    persistScanState('result', next, reportState);
    setStage('result');
    cueVerdict(next);
  };

  const handleSpeak = async () => {
    if (!analysis || !getVoiceMode()) return;
    const seq = ++speakSeq.current;
    setSpeaking(true);
    const tierLabel = analysis.risk.tier === 'low' ? t.riskLow : analysis.risk.tier === 'uncertain' ? t.riskUncertain : t.riskHigh;
    const fields = analysis.payload.qrBill
      ? ` ${t.payee}: ${analysis.payload.qrBill.fields.creditorName}. ${t.amount}: ${analysis.payload.qrBill.fields.amount?.toFixed(2) ?? '—'} ${analysis.payload.qrBill.fields.currency}. ${t.iban}: ${analysis.payload.qrBill.fields.iban}.`
      : analysis.payload.url
        ? ` ${t.domain}: ${analysis.payload.url.rootDomain || analysis.payload.url.url}.`
        : '';
    // Schwizerdütsch understood, answered in High German: when the server
    // detected dialect, the spoken explanation is the German one in de-CH.
      const gsw = analysis.ai?.detectedLang === 'gsw';
      const summaryText = gsw
        ? `Risiko: ${tierLabel}. ${analysis.risk.reasons.map((r) => t.reason_short[r.id] || r.id).join('. ')}${fields}`
        : `${t.riskTitle}: ${tierLabel}. ${analysis.risk.reasons.map((r) => t.reason_short[r.id] || r.id).join('. ')}${fields}`;
    let cloud = null;
    if (!navigator.onLine || gsw) cloud = null;
    else cloud = await speakWithCloud(summaryText, lang).catch(() => null);
    if (seq !== speakSeq.current || !getVoiceMode()) return;
    await speak(summaryText, gsw ? 'de' : lang, cloud);
    if (seq === speakSeq.current) setSpeaking(false);
  };

  const handleStopSpeak = () => {
    speakSeq.current += 1;
    stopSpeech();
    setSpeaking(false);
  };

  const handleReport = async () => {
    if (!analysis || !region) return;
    if (getConsent() !== true) {
      setConsentAsk(true);
      return;
    }
    setConsentAsk(false);
    setReportState('sending');
    const report: OutboxReport = {
      kind: analysis.payload.kind,
      iban: analysis.payload.qrBill?.fields.iban,
      creditorName: analysis.payload.qrBill?.fields.creditorName,
      rootDomain: analysis.payload.url?.rootDomain,
      region: region || null,
      risk: analysis.risk.tier,
      extractedText: analysis.extractedText,
      lat: analysis.gps?.lat,
      lon: analysis.gps?.lon,
      createdAt: new Date().toISOString(),
    };
    if (offlineRef.current) {
      // FR-1: queue in IndexedDB; synced automatically when back online.
      // Honest copy: nothing has been sent yet — it is stored on-device.
      await queueReport(report);
      setPendingReports((n) => n + 1);
      setReportState('queued');
      return;
    }
    const outcome = await submitReport({
      kind: report.kind,
      iban: report.iban,
      creditorName: report.creditorName,
      rootDomain: report.rootDomain,
      region: report.region,
      risk: report.risk,
      extractedText: report.extractedText,
      lat: report.lat,
      lon: report.lon,
    });
    setReportState(outcome.ok ? 'done' : 'error');
  };

  const detectParkingGps = async () => {
    if (!analysis || gpsReportBusy) return;
    unlockAudio();
    if (!('geolocation' in navigator) || !navigator.geolocation) {
      setGpsReportError(true);
      return;
    }
    setGpsReportBusy(true);
    setGpsReportError(false);
    const gps = await new Promise<{ lat: number; lon: number } | null>((resolve) => {
      const timer = setTimeout(() => resolve(null), 5000);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          clearTimeout(timer);
          resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        },
        () => {
          clearTimeout(timer);
          resolve(null);
        },
        { timeout: 4500, maximumAge: 0 },
      );
    });
    if (!gps) {
      setGpsReportBusy(false);
      setGpsReportError(true);
      return;
    }
    const forensics = runForensics({
      kind: analysis.payload.kind,
      qrBill: analysis.payload.qrBill,
      url: analysis.payload.url,
      raw: analysis.extractedText || analysis.payload.raw,
      isParkingish: analysis.payload.kind === 'parking_url',
      gps,
    });
    forensics.flags.push(...(analysis.pdfFlags || []));
    const forensicDetails = forensics.flags.map((f) => (f.detail ? `${f.id}:${f.detail}` : f.id));
    const updated = assessRisk({
      kind: analysis.payload.kind,
      qrBill: analysis.payload.qrBill,
      url: analysis.payload.url,
      aiFlags: analysis.ai?.flags || [],
      forensicFlags: forensicDetails.map((d) => d.split(':')[0]),
      providerAlertSeverities: analysis.providerAlerts.map((a) => a.severity),
      expectingPayment: analysis.expecting,
      radarHits: analysis.radarHits,
    });
    const next: Analysis = { ...analysis, risk: updated, gps, forensicDetails };
    setAnalysis(next);
    persistScanState('result', next, reportState);
    setRegion(nearestCoveredRegion(gps.lat, gps.lon));
    setGpsReportBusy(false);
    cueVerdict(next);
  };

  const buildEvidence = () => {
    if (!analysis) return null;
    return {
      date: new Date().toLocaleString(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
      kind: analysis.payload.kind,
      risk: analysis.risk.tier,
      flags: analysis.risk.reasons.map((r) => r.id),
      reasons: analysis.risk.reasons.map((r) => t.reason_short[r.id] || r.id),
      artifactHash: analysis.artifactHash || '',
      iban: analysis.payload.qrBill?.fields.iban,
      rootDomain: analysis.payload.url?.rootDomain,
      lang,
    };
  };

  // The evidence sheet must survive refresh/back: keep a sessionStorage copy
  // and carry the user's language so /escalate never falls back to French.
  const goEvidence = () => {
    const ev = buildEvidence();
    if (!ev) return;
    try {
      sessionStorage.setItem(EVIDENCE_KEY, JSON.stringify(ev));
    } catch {
      // Storage blocked — navigation still works via location.state.
    }
    navigate(`/${lang}/escalate`, { state: ev });
  };

  const onDecode = useCallback((raw: string) => {
    setCameraOn(false);
    const payload = decodePayload(raw);
    if (!payload) {
      setError(t.nothingFound);
      playNeutralCue();
      return;
    }
    void runAnalysis(payload);
  }, [runAnalysis, t]);

  const onImage = async (file: File) => {
    // Some platforms let a PDF through accept="image/*" — route it correctly.
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      void onPdf(file);
      return;
    }
    startAbort();
    const signal = abortRef.current?.signal;
    setBusy('local');
    setError(null);
    setNotice(null);
    setGpsReportBusy(false);
    setGpsReportError(false);
    const { payload, error: err } = await decodeImageFile(file);
    if (signal?.aborted) return;
    if (payload) {
      void runAnalysis(payload);
      return;
    }
    // No QR in the image: FR-3.1 — let the Swiss vision model read the notice.
    if (offlineRef.current) {
      setBusy(null);
      setError(err === 'no_qr' ? t.decodeError : t.cameraError);
      playNeutralCue();
      return;
    }
    setBusy('image');
    const outcome = await analyzeImage(file, lang, signal);
    if (signal?.aborted) return;
    setBusy(null);
    if (!outcome.analysis) {
      setError(outcome.error === 'offline' ? t.aiOfflineNote : t.aiUnavailable);
      playNeutralCue();
      return;
    }
    const text = outcome.analysis.text.trim();
    if (!text) {
      setError(t.decodeError);
      playNeutralCue();
      return;
    }
    const inner = decodePayload(text);
    const payload2: DecodedPayload = inner
      ? { ...inner }
      : { raw: text, qrBill: null, url: null, kind: 'sms' as const };
    await runAnalysis(payload2, text);
  };

  const onPdf = async (file: File) => {
    startAbort();
    const signal = abortRef.current?.signal;
    setBusy('pdf');
    const outcome = await extractPdf(file);
    if (signal?.aborted) return;
    setBusy(null);
    if (outcome.error) {
      setError(t.pdfError);
      playNeutralCue();
      return;
    }
    if (outcome.payload) {
      void runAnalysis(outcome.payload, outcome.text, outcome.pdf, 'pdf');
      return;
    }
    // Image-only (scanned) PDF: read page 1 with the vision model when online,
    // mirroring the screenshot path; offline, ask for a photo of the QR code.
    if (outcome.pageImageBase64) {
      if (!navigator.onLine) {
        setError(t.pdfScanned);
        playNeutralCue();
        return;
      }
      setBusy('image');
      const vision = await analyzeImage(
        new File([await (await fetch(`data:image/jpeg;base64,${outcome.pageImageBase64}`)).blob()], 'page.jpg', { type: 'image/jpeg' }),
        lang,
        signal,
      );
      if (signal?.aborted) return;
      setBusy(null);
      if (!vision.analysis || !vision.analysis.text.trim()) {
        setError(t.pdfScanned);
        playNeutralCue();
        return;
      }
      const text = vision.analysis.text.trim();
      await runAnalysis({ raw: text, qrBill: null, url: null, kind: 'sms' as const }, text, outcome.pdf, 'pdf');
      return;
    }
    const text = (outcome.text || '').trim();
    if (!text) {
      setError(t.pdfError);
      playNeutralCue();
      return;
    }
    // Text extracted but no QR payload: treat the notice text as an SMS.
    await runAnalysis({ raw: text, qrBill: null, url: null, kind: 'sms' as const }, text, outcome.pdf, 'pdf');
  };

  const onAudio = async (file: File) => {
    if (!navigator.onLine) {
      setError(t.aiOfflineNote);
      return;
    }
    startAbort();
    setBusy('audio');
    const { text, error: err } = await transcribeAudio(file, lang, abortRef.current?.signal);
    if (abortRef.current?.signal.aborted) return;
    setBusy(null);
    if (err === 'too_large') {
      setError(t.audioTooLarge);
      return;
    }
    if (!text) {
      setError(err === 'offline' ? t.aiOfflineNote : t.audioError);
      return;
    }
    const inner = decodePayload(text);
    const payload: DecodedPayload = inner
      ? { ...inner }
      : { raw: text, qrBill: null, url: null, kind: 'voice' as const };
    await runAnalysis(payload, text);
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  const toggleRecording = async () => {
    if (recording) {
      stopRecording();
      setRecording(false);
      return;
    }
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError(t.recordUnsupported);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '';
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
      recorder.onstop = () => {
        setRecording(false);
        const type = recorder.mimeType || mime || 'audio/webm';
        const ext = type.includes('mp4') ? 'm4a' : 'webm';
        const file = new File(chunks, `recording.${ext}`, { type });
        void onAudio(file);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError(t.recordDenied);
    }
  };

  const onPaste = () => {
    unlockAudio();
    const payload = decodePayload(pasteText);
    if (!payload) {
      setError(pasteText.trim() ? t.nothingFound : t.pasteError);
      if (pasteText.trim()) playNeutralCue();
      return;
    }
    setError(null);
    void runAnalysis(payload);
  };

  const reset = () => {
    verdictCueRef.current = { analysis: null, tier: null };
    stopSpeech();
    setSpeaking(false);
    stopRecording();
    try {
      sessionStorage.removeItem(EVIDENCE_KEY);
    } catch {
      // Storage blocked — ignore.
    }
    setStage('input');
    setAnalysis(null);
    setPasteText('');
    setPasteMode(false);
    setError(null);
    setCameraOn(false);
    setReportState('idle');
    setConsentAsk(false);
    setExpectedRadarHash(null);
    setGpsAsk(null);
    setGpsDeclined(false);
    setGpsReportBusy(false);
    setGpsReportError(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  useEffect(() => {
    stopSpeech();
    setSpeaking(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!voiceMode) {
      speakSeq.current += 1;
      stopSpeech();
      setSpeaking(false);
    }
  }, [voiceMode]);

  return (
    <div className="space-y-4 animate-slide-up">
        {!(stage === 'input' && cameraOn) && isOffline && stage === 'input' && (
          <div className="rounded-[16px] bg-verdict-caution-soft border border-border border-l-4 border-l-tcs-yellow px-4 py-3 text-ink font-bold text-sm flex items-center gap-2">
            <WifiOff size={18} className="text-verdict-caution-deep flex-shrink-0" /> {t.offlineChecksOnly}
          </div>
        )}
        {!(stage === 'input' && cameraOn) && pendingReports > 0 && (
          <div className="rounded-[16px] bg-brand-50 border border-tcs-blue/40 px-4 py-3 text-ink font-semibold text-sm">
            {t.pendingReports.replace('{n}', String(pendingReports))}
          </div>
        )}
        {!(stage === 'input' && cameraOn) && expectedRadarHash && stage === 'input' && (
          <div className="rounded-[16px] bg-brand-50 border border-tcs-blue/40 px-4 py-3 flex items-center gap-2.5 text-ink font-semibold text-sm">
            <RadarIcon size={18} className="flex-shrink-0 text-tcs-blue" /> {t.radarVerifyHint}
          </div>
        )}
        {stage === 'input' && (
          <div className="space-y-4">
            <input
              ref={imgRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onImage(f);
                e.currentTarget.value = '';
              }}
            />

            {cameraOn ? (
              <CameraScanner
                active
                t={t}
                onDecode={onDecode}
                onCancel={() => setCameraOn(false)}
                onError={() => { setCameraOn(false); setError(t.cameraError); }}
                onChoosePhoto={() => { setCameraOn(false); imgRef.current?.click(); }}
              />
            ) : (
              <>
                <div>
                  <h2 className="font-display text-2xl font-extrabold text-ink text-balance">{t.scanTitle}</h2>
                  <p className="mt-1 text-slate-600 leading-snug text-balance">{t.scanHelp}</p>
                </div>

                <div className="grid gap-3">
                  <button
                    onClick={() => {
                      unlockAudio();
                      setPasteMode(false);
                      setError(null);
                      setNotice(null);
                      setCameraOn(true);
                    }}
                    className="flex items-center gap-4 rounded-[20px] border-2 border-tcs-blue bg-tcs-yellow text-ink p-5 text-left font-bold text-lg hover:bg-tcs-yellow-hover active:translate-y-px transition"
                  >
                    <Camera size={28} className="text-tcs-blue flex-shrink-0" /> {t.startCamera}
                  </button>

                  <button
                    type="button"
                    onClick={() => { unlockAudio(); imgRef.current?.click(); }}
                    className="flex w-full items-center gap-4 rounded-[20px] bg-surface border-2 border-border p-5 text-left font-bold text-lg text-ink hover:border-tcs-blue active:scale-[0.99] transition"
                  >
                    <ImagePlus size={28} className="text-tcs-blue flex-shrink-0" />
                    {t.uploadImage}
                  </button>

                  <button onClick={() => setPasteMode((v) => !v)}
                    className="flex items-center gap-4 rounded-[20px] bg-surface border-2 border-border p-5 text-left font-bold text-lg text-ink hover:border-tcs-blue active:scale-[0.99] transition"
                  >
                    <ClipboardPaste size={28} className="text-tcs-blue flex-shrink-0" /> {t.pasteText}
                  </button>
                </div>

                <details className="group rounded-[20px] bg-surface border-2 border-border">
                  <summary className="flex items-center gap-4 p-5 text-left font-bold text-lg text-ink cursor-pointer list-none">
                    <FileText size={28} className="text-tcs-blue flex-shrink-0" />
                    <span className="flex-1 min-w-0 leading-snug break-words">{t.moreInputs}</span>
                    <ChevronDown size={22} className="text-tcs-blue transition-transform group-open:rotate-180 flex-shrink-0" />
                  </summary>
                  <div className="grid gap-3 px-5 pb-5 min-w-0">
                    <input
                      ref={pdfRef}
                      type="file"
                      accept="application/pdf,.pdf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void onPdf(f);
                        e.currentTarget.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => { unlockAudio(); pdfRef.current?.click(); }}
                      className="w-full flex items-center gap-3 rounded-[16px] bg-surface border-2 border-border p-4 text-left font-bold text-base text-ink hover:border-tcs-blue active:scale-[0.99] transition"
                    >
                      <FileText size={24} className="text-tcs-blue flex-shrink-0" />
                      <span className="min-w-0 leading-snug break-words">{t.uploadPdf}</span>
                    </button>

                    {!isOffline && (
                      <div className="flex items-stretch gap-3 min-w-0">
                        <input
                          ref={audioRef}
                          type="file"
                          accept="audio/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void onAudio(f);
                            e.currentTarget.value = '';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => audioRef.current?.click()}
                          className="flex-1 min-w-0 flex items-center gap-3 rounded-[16px] bg-surface border-2 border-border p-4 text-left font-bold text-base text-ink hover:border-tcs-blue active:scale-[0.99] transition"
                        >
                          <Mic size={24} className="text-tcs-blue flex-shrink-0" />
                          <span className="min-w-0 leading-snug break-words">{t.uploadAudio}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void toggleRecording()}
                          title={recording ? t.stopRecording : t.recordButton}
                          aria-label={recording ? t.stopRecording : t.recordButton}
                          aria-pressed={recording}
                          className={`flex-shrink-0 w-14 min-h-[56px] rounded-[16px] flex items-center justify-center transition active:scale-[0.99] ${
                            recording
                              ? 'bg-tcs-red text-white shadow-md shadow-tcs-red/30'
                              : 'bg-surface border-2 border-border hover:border-tcs-red/70'
                          }`}
                        >
                          {recording ? (
                            <Square size={20} fill="currentColor" aria-hidden="true" />
                          ) : (
                            <span
                              className="h-5 w-5 rounded-full bg-tcs-red ring-4 ring-tcs-red/20"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </details>

                {pasteMode && (
                  <div className="rounded-[20px] bg-surface border-2 border-border p-4">
                    <textarea
                      value={pasteText}
                      onChange={(e) => setPasteText(e.target.value)}
                      placeholder={t.pastePlaceholder}
                      aria-label={t.pasteLabel}
                      rows={5}
                      className="w-full rounded-[12px] border border-slate-300 bg-surface p-3 text-base text-ink focus:outline-none focus:ring-2 focus:ring-tcs-blue"
                    />
                    <button
                      onClick={onPaste}
                      disabled={!pasteText.trim()}
                      className="mt-3 w-full rounded-[16px] border-2 border-tcs-blue bg-tcs-yellow text-ink font-bold py-3 disabled:opacity-40 hover:bg-tcs-yellow-hover transition"
                    >
                      {t.analyze}
                    </button>
                  </div>
                )}

                {busy && (
                  <div role="status" aria-live="polite" className="flex items-center gap-3 rounded-[20px] bg-brand-50 border border-tcs-blue/40 p-4 text-ink font-semibold">
                    <Loader2 className="animate-spin text-tcs-blue flex-shrink-0" size={20} />
                    <span className="flex-1">
                      {busy === 'cloud' ? t.analyzingCloud : busy === 'image' ? t.analyzingImage : busy === 'pdf' ? t.analyzingPdf : busy === 'audio' ? t.transcribing : t.analyzing}
                      {busyElapsed >= 5 ? ` · ${busyElapsed} s` : ''}
                    </span>
                    <button
                      onClick={cancelAnalysis}
                      className="flex-shrink-0 rounded-[10px] border border-tcs-blue px-3 py-1.5 text-sm font-bold text-tcs-blue hover:bg-brand-100 transition"
                    >
                      {t.cancel}
                    </button>
                  </div>
                )}

                {notice && (
                  <div role="status" className="rounded-[16px] bg-brand-50 border border-tcs-blue/40 p-4 text-ink font-semibold">
                    {notice}
                  </div>
                )}

                {error && (
                  <div role="alert" className="rounded-[16px] bg-verdict-danger-soft border-2 border-tcs-red p-4 text-ink font-semibold">
                    {error}
                  </div>
                )}

                <details className="group pt-1">
                  <summary className="mx-auto flex w-fit min-h-[44px] items-center justify-center gap-2 rounded-[12px] border border-border bg-surface px-4 py-3 text-sm font-bold text-ink hover:border-tcs-blue hover:text-tcs-blue transition cursor-pointer list-none">
                    <Sparkles size={16} className="text-tcs-blue flex-shrink-0" />
                    <span>{t.tryDemo}</span>
                    <ChevronDown size={18} className="text-tcs-blue transition-transform group-open:rotate-180 flex-shrink-0" />
                  </summary>
                  <div className="mt-3 flex flex-wrap gap-3">
                    <button
                      onClick={() => { unlockAudio(); void runAnalysis(demoPayload('bill'), null, null, 'demo'); }}
                      className="flex-1 min-w-[140px] rounded-[14px] bg-surface border-2 border-dashed border-slate-300 px-4 py-3 text-sm font-bold text-ink hover:border-tcs-blue hover:text-tcs-blue transition"
                    >
                      <Sparkles size={16} className="inline mr-1.5 -mt-0.5 text-tcs-blue" /> {t.demoBill}
                    </button>
                    <button
                      onClick={() => { unlockAudio(); void runAnalysis(demoPayload('parking'), null, null, 'demo'); }}
                      className="flex-1 min-w-[140px] rounded-[14px] bg-surface border-2 border-dashed border-slate-300 px-4 py-3 text-sm font-bold text-ink hover:border-tcs-blue hover:text-tcs-blue transition"
                    >
                      <Sparkles size={16} className="inline mr-1.5 -mt-0.5 text-tcs-blue" /> {t.demoParking}
                    </button>
                  </div>
                </details>
              </>
            )}
          </div>
        )}

        {stage === 'context' && analysis && (
          <div className="animate-slide-up space-y-6">
            <button
              onClick={() => setStage('input')}
              className="flex items-center gap-1.5 text-tcs-blue font-bold text-sm hover:text-tcs-blue-deep transition"
            >
              ← {t.back}
            </button>
            <div className="rounded-[24px] bg-surface border border-border p-6 text-center">
              <div className="rounded-[16px] bg-surface-muted border border-border p-4 text-left">
                {analysis.payload.qrBill && (
                  <>
                    <p className="text-sm font-bold uppercase tracking-wide text-slate-600">{t.payee}</p>
                    <p className="font-extrabold text-lg text-ink leading-snug break-words">
                      {analysis.payload.qrBill.fields.creditorName}
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
                      <div>
                        <span className="text-slate-600">{t.amount} </span>
                        <span className="font-bold text-ink">
                          {analysis.payload.qrBill.fields.amount != null
                            ? `${analysis.payload.qrBill.fields.amount.toFixed(2)} ${analysis.payload.qrBill.fields.currency}`
                            : '—'}
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-600">{t.iban} </span>
                        <span className="font-semibold text-ink break-all">
                          {analysis.payload.qrBill.fields.iban}
                        </span>
                      </div>
                    </div>
                  </>
                )}
                {analysis.payload.url && (
                  <>
                    <p className="text-sm font-bold uppercase tracking-wide text-slate-600">{t.domain}</p>
                    <p className="font-extrabold text-lg text-tcs-blue leading-snug break-all">
                      {analysis.payload.url.rootDomain || analysis.payload.url.url}
                    </p>
                    {analysis.payload.url.rootDomain && analysis.payload.url.rootDomain !== analysis.payload.url.url && (
                      <p className="mt-0.5 text-sm text-slate-600 break-all">{analysis.payload.url.url}</p>
                    )}
                  </>
                )}
                {!analysis.payload.qrBill && !analysis.payload.url && (
                  <p className="text-sm text-ink leading-snug whitespace-pre-line line-clamp-4">
                    {analysis.extractedText || analysis.payload.raw}
                  </p>
                )}
              </div>
              <h2 className="mt-4 font-display text-2xl font-extrabold leading-snug text-ink text-balance">
                {analysis.payload.kind === 'qr_bill' || analysis.payload.kind === 'parking_url' || !!findAppHandoffProvider(analysis.payload.url?.rootDomain)
                  ? t.contextQuestion
                  : t.contextQuestionMsg}
              </h2>
              {(analysis.payload.kind === 'parking_url' || analysis.payload.kind === 'url') && (
                <p className="mt-3 text-sm font-semibold text-slate-600 flex items-center justify-center gap-1.5">
                  <Navigation size={12} className="text-tcs-blue" /> {t.gpsNote}
                </p>
              )}
              {gpsAsk ? (
                <div className="mt-6 rounded-[20px] border-2 border-tcs-blue bg-brand-50 p-4 space-y-3">
                  <p className="font-bold text-ink">{t.gpsAskTitle}</p>
                  <p className="text-sm font-semibold text-slate-600 leading-snug">{t.youAnswered} {gpsAsk.answer === true ? t.yes : gpsAsk.answer === false ? t.no : t.notSure}</p>
                  <p className="text-sm font-semibold text-ink leading-snug">{t.gpsAskBody}</p>
                  <div className="grid gap-2.5">
                    <button
                      onClick={() => { const a = gpsAsk.answer; setGpsAsk(null); void handleContext(a, true); }}
                      disabled={contextBusy}
                      className="rounded-[14px] border-2 border-tcs-blue bg-tcs-yellow text-ink font-bold py-3.5 hover:bg-tcs-yellow-hover active:scale-[0.99] transition disabled:opacity-50"
                    >
                      {t.gpsAskYes}
                    </button>
                    <button
                      onClick={() => { const a = gpsAsk.answer; setGpsAsk(null); void handleContext(a, false); }}
                      disabled={contextBusy}
                      className="rounded-[14px] bg-surface border-2 border-border text-ink font-bold py-3.5 hover:border-tcs-blue active:scale-[0.99] transition disabled:opacity-50"
                    >
                      {t.gpsAskNo}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-6 grid gap-3">
                  <button
                    onClick={() => void handleContext(true)}
                    disabled={contextBusy}
                    className="rounded-[16px] border-2 border-tcs-blue bg-tcs-yellow text-ink font-bold text-lg py-4 px-4 hover:bg-tcs-yellow-hover active:scale-[0.98] transition disabled:opacity-50"
                  >
                    {t.contextYes}
                  </button>
                  <button
                    onClick={() => void handleContext(false)}
                    disabled={contextBusy}
                    className="rounded-[16px] border-2 border-tcs-blue bg-tcs-blue text-white font-bold text-lg py-4 px-4 hover:bg-tcs-blue-deep active:scale-[0.98] transition disabled:opacity-50"
                  >
                    {t.contextNo}
                  </button>
                  <button
                    onClick={() => void handleContext(null)}
                    disabled={contextBusy}
                    className="rounded-[16px] bg-surface border-2 border-border text-ink font-bold text-lg py-4 px-4 hover:border-tcs-blue active:scale-[0.98] transition disabled:opacity-50"
                  >
                    {t.contextNotSure}
                  </button>
                </div>
              )}
              {contextBusy && (
                <p role="status" className="mt-4 flex items-center justify-center gap-2 text-sm font-semibold text-slate-600">
                  <Loader2 className="animate-spin text-tcs-blue flex-shrink-0" size={18} /> {t.checkingArea}
                </p>
              )}
            </div>
          </div>
        )}

        {stage === 'result' && analysis && (
          <div className="space-y-4 pb-24">
            {analysis.providerAlerts.length > 0 && (
              <div className="rounded-[20px] border-2 border-tcs-yellow bg-verdict-caution-soft p-5 animate-pop">
                <h2 className="font-bold text-xl flex items-center gap-2 text-ink">
                  <Megaphone size={20} className="text-verdict-caution-deep" /> {t.providerAlertBanner}
                </h2>
                {analysis.providerAlerts.map((a) => (
                  <div key={a.id} className="mt-2">
                    <p className="font-bold text-ink text-lg">{a.provider_name}</p>
                    <p className="text-sm font-medium text-ink leading-snug">{a.reason}</p>
                    <p className="mt-1 text-sm font-semibold text-slate-600">{t.providerAlertExpiry}: {new Date(a.expires_at).toLocaleDateString(locale, { day: 'numeric', month: 'short' })}</p>
                  </div>
                ))}
              </div>
            )}

            {analysis.radarCheck === 'match' && (
              <div className="rounded-[20px] border-2 border-tcs-blue bg-brand-50 p-5" role="status">
                <p className="font-extrabold text-ink flex items-center gap-2">
                  <Shield size={22} className="flex-shrink-0 text-tcs-blue" /> {t.radarMatchTitle}
                </p>
                <p className="mt-1.5 text-sm font-semibold text-tcs-blue leading-snug">
                  {t.radarMatchBody.replace('{count}', String(analysis.radarHits))}
                </p>
              </div>
            )}
            {analysis.radarCheck === 'different' && (
              <div className="rounded-[20px] border-2 border-border bg-surface p-5" role="status">
                <p className="font-extrabold text-ink flex items-center gap-2">
                  <RadarIcon size={20} className="flex-shrink-0 text-tcs-blue" /> {t.radarMismatchTitle}
                </p>
                <p className="mt-1.5 text-sm font-semibold text-slate-600 leading-snug">{t.radarMismatchBody}</p>
              </div>
            )}

            <button
              onClick={() => { setGpsAsk(null); setStage('context'); }}
              className="flex items-center gap-1.5 text-tcs-blue font-bold text-sm hover:text-tcs-blue-deep transition"
            >
              ← {t.changeAnswer}
            </button>
            <ResultCard
              t={t}
              payload={analysis.payload}
              risk={analysis.risk}
              ai={analysis.ai}
              extractedText={analysis.extractedText}
              voiceMode={voiceMode}
              speaking={speaking}
              pdfSpecimen={analysis.pdfSpecimen}
              onSpeak={() => void handleSpeak()}
              onStopSpeak={handleStopSpeak}
            />

            {(analysis.risk.tier === 'high' || analysis.risk.tier === 'uncertain') && (() => {
              const isParking = analysis.payload.kind === 'parking_url';
              return (
              <div className="rounded-[24px] bg-surface border border-border p-5 space-y-3">
                <h2 className="font-bold text-xl flex items-center gap-2 text-ink">
                  <Send size={18} className="text-tcs-blue" /> {t.reportTitle}
                </h2>
                {isParking && analysis.gps && (
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-tcs-blue leading-snug">
                    <Navigation size={14} className="flex-shrink-0" /> {t.regionFromGps}
                  </p>
                )}
                {isParking && !analysis.gps && (
                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-slate-600 leading-snug">{t.regionParkingGpsHint}</p>
                    <button
                      type="button"
                      onClick={() => void detectParkingGps()}
                      disabled={gpsReportBusy}
                      className="inline-flex items-center gap-2 rounded-[12px] border-2 border-tcs-blue bg-surface px-3.5 py-2.5 text-sm font-bold text-tcs-blue hover:bg-brand-50 transition disabled:opacity-50"
                    >
                      {gpsReportBusy ? (
                        <Loader2 size={16} className="animate-spin flex-shrink-0" />
                      ) : (
                        <Navigation size={16} className="flex-shrink-0" />
                      )}
                      <span>{t.regionUseGps}</span>
                    </button>
                    {gpsReportError && (
                      <p role="alert" className="text-sm font-semibold text-tcs-red-deep">
                        {t.regionGpsFailed}
                      </p>
                    )}
                  </div>
                )}
                <label htmlFor="report-region" className="block text-sm font-bold text-slate-600">{t.regionLabel}</label>
                <select
                  id="report-region"
                  value={region}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRegion(val);
                    if (!isParking) setDefaultRegion(val);
                  }}
                  className="w-full rounded-[12px] border-2 border-border bg-surface p-3 text-base font-semibold text-ink"
                >
                  <option value="" disabled>{t.regionChoose}</option>
                  {REGIONS.map((r) => (
                    <option key={r.id} value={r.id}>{r.labels[lang]}</option>
                  ))}
                </select>
                {!region && <p className="text-sm font-semibold text-slate-600">{t.regionRequired}</p>}
                {consentAsk && (
                  <div className="rounded-[20px] border-2 border-tcs-blue bg-brand-50 p-4 space-y-3">
                    <p className="text-sm font-semibold text-ink leading-snug">{t.consentReportHint}</p>
                    <div className="grid gap-2.5">
                      <button
                        onClick={() => { setConsent(true); setConsentAsk(false); void handleReport(); }}
                        className="rounded-[14px] border-2 border-tcs-blue bg-tcs-yellow text-ink font-bold py-3.5 hover:bg-tcs-yellow-hover active:scale-[0.99] transition"
                      >
                        {t.consentAllow}
                      </button>
                      <button
                        onClick={() => { setConsent(false); setConsentAsk(false); }}
                        className="rounded-[14px] bg-surface border-2 border-border text-ink font-bold py-3.5 hover:border-tcs-blue active:scale-[0.99] transition"
                      >
                        {t.consentDeny}
                      </button>
                    </div>
                  </div>
                )}
                <button
                  onClick={() => void handleReport()}
                  disabled={reportState === 'sending' || reportState === 'done' || reportState === 'queued' || !region}
                  className="w-full rounded-[16px] bg-tcs-blue text-white font-bold text-lg py-4 disabled:opacity-50 hover:bg-tcs-blue-deep active:scale-[0.98] transition"
                >
                  {reportState === 'sending' ? t.sendingReport : reportState === 'done' ? t.reported : reportState === 'queued' ? t.reportQueued : t.reportButton}
                </button>
                {reportState === 'error' && (
                  <p className="text-sm text-tcs-red-deep font-semibold">{t.reportError}</p>
                )}
              </div>
              );
            })()}

            <button
              onClick={goEvidence}
              className="w-full rounded-[16px] border-2 border-tcs-blue bg-surface text-tcs-blue font-bold py-3.5 hover:bg-brand-50 transition"
            >
              {t.evidenceButton}
            </button>

            {typeof document !== 'undefined' &&
              createPortal(
                <div
                  className="fixed inset-x-0 z-30 bg-surface/95 border-t-2 border-border shadow-[0_-4px_12px_rgba(0,0,0,0.08)]"
                  style={{ bottom: 'var(--bottom-nav-h, 70px)' }}
                >
                  <div className="max-w-xl mx-auto px-4 py-2.5">
                    <button
                      type="button"
                      onClick={reset}
                      className="w-full min-h-[54px] flex items-center justify-center gap-2.5 rounded-[16px] border-2 border-tcs-blue bg-tcs-yellow text-ink font-bold text-lg px-5 py-3 hover:bg-tcs-yellow-hover active:scale-[0.98] transition"
                    >
                      <ScanLine size={22} className="text-tcs-blue flex-shrink-0" aria-hidden="true" />
                      <span>{t.newScan}</span>
                    </button>
                  </div>
                </div>,
                document.body,
              )}
          </div>
        )}

      </div>
  );
}
