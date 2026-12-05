import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Flashlight, FlashlightOff } from 'lucide-react';
import type { Dict } from '../lib/i18n';

interface Props {
  active: boolean;
  onDecode: (raw: string) => void;
  onError: () => void;
  t: Dict;
}

export default function CameraScanner({ active, onDecode, onError, t }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const rafRef = useRef<number>(0);
  const lastRef = useRef<string>('');
  const stoppedRef = useRef<boolean>(true);
  const [torchOn, setTorchOn] = useState(false);
  const [torchCapable, setTorchCapable] = useState(false);

  useEffect(() => {
    stoppedRef.current = !active;
    if (!active) {
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      trackRef.current = null;
      setTorchOn(false);
      setTorchCapable(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const track = stream.getVideoTracks()[0] ?? null;
        trackRef.current = track;
        const caps = track?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
        setTorchCapable(!!caps?.torch);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        canvasRef.current = document.createElement('canvas');
        tick();
      } catch {
        onError();
      }
    })();

    function tick() {
      if (stoppedRef.current) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState >= 2) {
        const w = video.videoWidth;
        const h = video.videoHeight;
        if (w && h) {
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0);
            const img = ctx.getImageData(0, 0, w, h);
            const code = jsQR(img.data, w, h, { inversionAttempts: 'attemptBoth' });
            if (code?.data && code.data !== lastRef.current) {
              lastRef.current = code.data;
              onDecode(code.data);
            }
          }
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    }

    return () => {
      cancelled = true;
      stoppedRef.current = true;
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      trackRef.current = null;
    };
  }, [active, onDecode, onError]);

  const toggleTorch = async () => {
    const track = trackRef.current;
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      // Torch unsupported mid-session — keep the button state honest.
      setTorchCapable(false);
    }
  };

  return (
    <div className="relative rounded-[20px] overflow-hidden bg-black aspect-[4/3] w-full">
      <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
      <div className="absolute inset-8 border-2 border-white/90 rounded-[20px] pointer-events-none" />
      <p className="absolute bottom-3 inset-x-3 text-center text-sm font-bold text-white bg-tcs-blue/90 rounded-[12px] px-3 py-2">
        {t.cameraGuide}
      </p>
      {torchCapable && (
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
