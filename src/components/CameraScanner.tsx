import { useEffect, useRef, useState } from 'react';
import { Flashlight, FlashlightOff, ImagePlus, X } from 'lucide-react';
import type { Dict } from '../lib/i18n';
import { unlockAudio } from '../lib/audioFeedback';
import { playScanBeep, scanCanvasSource } from '../lib/qrScan';
import type { ScanResult } from '../lib/qrScan';

const SCAN_MAX_SIDE = 720;
const SCAN_INTERVAL_MS = 250;
const LOCK_HOLD_MS = 700;

interface Props {
  active: boolean;
  onDecode: (raw: string) => void;
  onError: () => void;
  onCancel?: () => void;
  onChoosePhoto?: () => void;
  t: Dict;
}

export default function CameraScanner({ active, onDecode, onError, onCancel, onChoosePhoto, t }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const timerRef = useRef<number>(0);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<{ width: number; height: number; videoWidth: number; videoHeight: number } | null>(null);
  const activeRef = useRef(false);
  const lockedRef = useRef(false);
  const torchOnRef = useRef(false);
  const onDecodeRef = useRef(onDecode);
  onDecodeRef.current = onDecode;
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;
  const [torchOn, setTorchOn] = useState(false);
  const [torchCapable, setTorchCapable] = useState(false);
  const [locked, setLocked] = useState(false);
  const [cameraError, setCameraError] = useState(false);

  useEffect(() => {
    const stopTracks = () => {
      window.clearTimeout(timerRef.current);
      activeRef.current = false;
      streamRef.current?.getTracks().forEach((tr) => {
        try {
          tr.stop();
        } catch {
          // Track may already be ended.
        }
      });
      streamRef.current = null;
      trackRef.current = null;
      const video = videoRef.current;
      if (video) video.srcObject = null;
    };

    activeRef.current = active;
    if (!active) {
      stopTracks();
      setTorchOn(false);
      setTorchCapable(false);
      setLocked(false);
      lockedRef.current = false;
      setCameraError(false);
      return;
    }

    setCameraError(false);
    setLocked(false);
    lockedRef.current = false;
    let cancelled = false;

    const onHidden = () => {
      if (document.hidden) {
        stopTracks();
        onCancelRef.current?.();
      }
    };
    const onPageHide = () => stopTracks();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancelRef.current?.();
    };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('keydown', onKeyDown);

    const release = () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('keydown', onKeyDown);
      stopTracks();
    };

    const drawBox = (found: ScanResult) => {
      const loc = found.location;
      const overlay = overlayRef.current;
      const frame = frameRef.current;
      const video = videoRef.current;
      if (!loc || !overlay || !frame || !video || !frame.videoWidth || !frame.videoHeight) return;
      const rect = overlay.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      overlay.width = Math.round(rect.width * dpr);
      overlay.height = Math.round(rect.height * dpr);
      const ctx = overlay.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Video uses object-cover: scale to fill, crop the overflow.
      const scale = Math.max(rect.width / frame.videoWidth, rect.height / frame.videoHeight);
      const offX = (rect.width - frame.videoWidth * scale) / 2;
      const offY = (rect.height - frame.videoHeight * scale) / 2;
      const map = (p: { x: number; y: number }) => {
        const sx = found.region.sx + (p.x / found.region.cw) * found.region.sw;
        const sy = found.region.sy + (p.y / found.region.ch) * found.region.sh;
        const vx = sx * (frame.videoWidth / frame.width);
        const vy = sy * (frame.videoHeight / frame.height);
        return { x: vx * scale + offX, y: vy * scale + offY };
      };
      const corners = [loc.topLeftCorner, loc.topRightCorner, loc.bottomRightCorner, loc.bottomLeftCorner];
      if (corners.some((p) => !p)) return;
      const pts = corners.map((p) => map(p as { x: number; y: number }));
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.lineJoin = 'round';
      ctx.lineWidth = 9;
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#35f28a';
      ctx.stroke();
    };

    const lockOn = async (found: ScanResult) => {
      lockedRef.current = true;
      activeRef.current = false;
      window.clearTimeout(timerRef.current);
      setLocked(true);
      drawBox(found);
      playScanBeep();
      try {
        navigator.vibrate?.(80);
      } catch {
        // Vibration unsupported — ignore.
      }
      await new Promise((r) => setTimeout(r, LOCK_HOLD_MS));
      if (!lockedRef.current) return;
      lockedRef.current = false;
      onDecodeRef.current(found.data);
    };

    const scanLoop = async () => {
      if (!activeRef.current || lockedRef.current) return;
      const started = performance.now();
      const video = videoRef.current;
      const vw = video?.videoWidth ?? 0;
      const vh = video?.videoHeight ?? 0;
      if (video && vw && vh) {
        try {
          if (!scanCanvasRef.current) scanCanvasRef.current = document.createElement('canvas');
          const canvas = scanCanvasRef.current;
          const scale = Math.min(1, SCAN_MAX_SIDE / Math.max(vw, vh));
          canvas.width = Math.max(1, Math.round(vw * scale));
          canvas.height = Math.max(1, Math.round(vh * scale));
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            frameRef.current = { width: canvas.width, height: canvas.height, videoWidth: vw, videoHeight: vh };
            const found = await scanCanvasSource(canvas, canvas.width, canvas.height);
            if (found && activeRef.current) {
              void lockOn(found);
              return;
            }
          }
        } catch {
          // A bad frame just means the next tick tries again.
        }
      }
      const elapsed = performance.now() - started;
      timerRef.current = window.setTimeout(() => void scanLoop(), Math.max(0, SCAN_INTERVAL_MS - elapsed));
    };

    (async () => {
      try {
        unlockAudio();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        const track = stream.getVideoTracks()[0] ?? null;
        trackRef.current = track;
        const caps = track?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
        setTorchCapable(!!caps?.torch);
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }
        activeRef.current = true;
        void scanLoop();
      } catch {
        if (!cancelled) {
          activeRef.current = false;
          setCameraError(true);
          onError();
        }
      }
    })();

    return release;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const toggleTorch = async () => {
    const track = trackRef.current;
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      torchOnRef.current = next;
      setTorchOn(next);
    } catch {
      setTorchCapable(false);
    }
  };

  return (
    <div className="relative rounded-[20px] overflow-hidden bg-black w-full h-[calc(100svh-12rem)] min-h-[360px] max-h-[720px]">
      <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
      <canvas
        ref={overlayRef}
        aria-hidden="true"
        className={`absolute inset-0 w-full h-full pointer-events-none ${locked ? 'animate-pulse' : ''}`}
      />
      {!cameraError && (
        <div className="absolute inset-8 border-2 border-white/90 rounded-[20px] pointer-events-none" />
      )}
      {cameraError ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 p-5 text-center">
          <p className="text-white font-bold text-base">{t.cameraError}</p>
          {onChoosePhoto && (
            <button
              type="button"
              onClick={onChoosePhoto}
              className="flex items-center gap-2 rounded-[14px] bg-tcs-yellow text-ink font-bold px-4 py-2.5 hover:bg-tcs-yellow-hover transition"
            >
              <ImagePlus size={18} /> {t.choosePhoto}
            </button>
          )}
        </div>
      ) : (
        <p className="absolute bottom-3 inset-x-3 text-center text-sm font-bold text-white bg-tcs-blue/90 rounded-[12px] px-3 py-2">
          {t.cameraGuide}
        </p>
      )}
      {!cameraError && onCancel && (
        <button
          type="button"
          onClick={onCancel}
          aria-label={t.cancel}
          className="absolute top-3 left-3 flex items-center gap-1.5 rounded-[14px] bg-tcs-blue/90 border-2 border-white/90 text-white text-sm font-bold px-3.5 py-2 hover:bg-tcs-blue transition"
        >
          <X size={16} />
          {t.cancel}
        </button>
      )}
      {!cameraError && torchCapable && (
        <button
          onClick={() => void toggleTorch()}
          aria-pressed={torchOn}
          className="absolute top-3 right-3 flex items-center gap-1.5 rounded-[14px] bg-tcs-yellow text-ink text-sm font-bold px-3.5 py-2 hover:bg-tcs-yellow-hover transition"
        >
          {torchOn ? <FlashlightOff size={16} /> : <Flashlight size={16} />}
          {torchOn ? t.torchOff : t.torchOn}
        </button>
      )}
    </div>
  );
}
