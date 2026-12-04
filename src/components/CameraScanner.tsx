import { useEffect, useRef } from 'react';
import jsQR from 'jsqr';

interface Props {
  active: boolean;
  onDecode: (raw: string) => void;
  onError: () => void;
}

export default function CameraScanner({ active, onDecode, onError }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const lastRef = useRef<string>('');
  const stoppedRef = useRef<boolean>(true);

  useEffect(() => {
    stoppedRef.current = !active;
    if (!active) {
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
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
    };
  }, [active, onDecode, onError]);

  return (
    <div className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3] w-full">
      <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
      <div className="absolute inset-8 border-2 border-white/80 rounded-xl pointer-events-none">
        <div className="absolute inset-0 bg-white/5" />
      </div>
    </div>
  );
}
