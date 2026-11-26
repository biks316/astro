import { useEffect, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';

interface Props {
  onCapture: (file: File) => void;
  onClose: () => void;
}

/** Live camera view. The photo is taken in the browser and never uploaded. */
export default function CameraCapture({ onCapture, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<'starting' | 'ready' | 'error'>('starting');
  const [message, setMessage] = useState('Starting your camera…');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setMessage('This browser cannot open the camera. Choose a photo from your device instead.');
        return;
      }
      const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      if (!devices.some((d) => d.kind === 'videoinput')) {
        setStatus('error');
        setMessage('No camera was detected on this device. Choose a photo from your device instead.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setStatus('ready');
        setMessage('Line up your face in the middle, in even light, then take the photo.');
      } catch (err) {
        setStatus('error');
        const denied = err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
        setMessage(
          denied
            ? 'Camera access was blocked. Allow the camera for this site in your browser settings, or choose a photo instead.'
            : 'The camera could not be started. It may be in use by another app. Choose a photo instead.',
        );
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  function take() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    setBusy(true);
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    // Mirror the image so it matches what the user saw on screen.
    const ctx = canvas.getContext('2d')!;
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        setBusy(false);
        if (!blob) {
          setMessage('Could not take the photo. Please try again.');
          return;
        }
        onCapture(new File([blob], 'camera-photo.jpg', { type: 'image/jpeg' }));
      },
      'image/jpeg',
      0.95,
    );
  }

  return (
    <div role="dialog" aria-modal="false" aria-label="Camera" className="space-y-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4 shadow-lg">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium" role="status" aria-live="polite">{message}</p>
        <button type="button" onClick={onClose} aria-label="Close camera" className="inline-flex size-10 items-center justify-center rounded-lg hover:bg-[var(--color-border)]/40">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      {status !== 'error' && (
        <div className="relative mx-auto aspect-[3/4] w-full max-w-sm overflow-hidden rounded-xl bg-black">
          <video ref={videoRef} playsInline muted className="size-full -scale-x-100 object-cover" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-[18%] inset-y-[12%] rounded-[50%] border-2 border-dashed border-white/70" />
        </div>
      )}

      {status === 'ready' && (
        <button
          type="button"
          onClick={take}
          disabled={busy}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-accent)] px-5 py-3 font-semibold text-white shadow-md transition hover:-translate-y-0.5 disabled:opacity-50"
        >
          <Camera size={18} aria-hidden="true" /> {busy ? 'Taking photo…' : 'Take photo'}
        </button>
      )}
    </div>
  );
}
