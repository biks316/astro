import { useId, useRef, useState, type DragEvent } from 'react';
import { Camera, Upload } from 'lucide-react';
import CameraCapture from './CameraCapture';

interface Props {
  onFile: (file: File) => void;
  disabled?: boolean;
}

export default function DropZone({ onFile, disabled }: Props) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && !disabled) onFile(file);
  };

  if (cameraOpen) {
    return (
      <CameraCapture
        onCapture={(file) => {
          setCameraOpen(false);
          onFile(file);
        }}
        onClose={() => setCameraOpen(false)}
      />
    );
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={handleDrop}
      className={`rounded-2xl border-2 border-dashed p-8 text-center transition-all duration-200 ${over ? 'scale-[1.01] border-[var(--color-accent)] bg-[var(--color-accent)]/5' : 'border-[var(--color-border)] hover:border-[var(--color-accent)]/60'}`}
    >
      <span aria-hidden="true" className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-[var(--color-accent)]/10 text-[var(--color-accent)]">
        <Upload size={26} />
      </span>
      <p className="mb-1 font-medium">Drop a photo here</p>
      <p className="mb-5 text-sm text-[var(--color-muted)]">JPG, PNG or HEIC</p>
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        <label htmlFor={id} className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--color-accent)] px-5 py-3 font-semibold text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg focus-within:ring-4 focus-within:ring-[var(--color-accent)]/30">
          <Upload size={18} aria-hidden="true" /> Choose a photo
        </label>
        <button
          type="button"
          onClick={() => setCameraOpen(true)}
          disabled={disabled}
          className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--color-border)] px-5 py-3 font-semibold transition hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] disabled:opacity-50"
        >
          <Camera size={18} aria-hidden="true" /> Take a photo
        </button>
      </div>
      <input
        id={id}
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/heic,image/heif,.heic,.heif"
        className="sr-only"
        disabled={disabled}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = '';
        }}
      />
    </div>
  );
}
