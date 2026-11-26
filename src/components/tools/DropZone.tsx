import { useId, useRef, useState, type DragEvent } from 'react';
import { Camera, Upload } from 'lucide-react';

interface Props {
  onFile: (file: File) => void;
  disabled?: boolean;
}

export default function DropZone({ onFile, disabled }: Props) {
  const id = useId();
  const camId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && !disabled) onFile(file);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={handleDrop}
      className={`rounded-xl border-2 border-dashed p-6 text-center transition ${over ? 'border-[var(--color-accent)]' : 'border-[var(--color-border)]'}`}
    >
      <p className="mb-4 text-[var(--color-muted)]">Drop a photo here (JPG, PNG or HEIC)</p>
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        <label htmlFor={id} className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--color-accent)] px-5 py-3 font-semibold text-white focus-within:ring-4">
          <Upload size={18} aria-hidden="true" /> Choose a photo
        </label>
        <label htmlFor={camId} className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--color-border)] px-5 py-3 font-semibold">
          <Camera size={18} aria-hidden="true" /> Take a photo
        </label>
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
      <input
        id={camId}
        ref={cameraRef}
        type="file"
        accept="image/jpeg,image/png,image/heic,image/heif"
        capture="user"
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
