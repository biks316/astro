import { useState } from 'react';
import DropZone from './DropZone';
import ToolTrust from './ToolTrust';
import { loadImage, isAcceptedImage } from '../../lib/image/load';
import { fitToBytes } from '../../lib/image/fit-to-bytes';
import { encodeJpeg } from '../../lib/photo/render';
import { track } from '../../lib/analytics';

const PRESETS = [50, 100, 200];
const TOOL = 'compress-image';

export default function CompressImage() {
  const [name, setName] = useState<string | null>(null);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [targetKb, setTargetKb] = useState<number>(100);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ blob: Blob; url: string; note: string } | null>(null);

  async function onFile(file: File) {
    setError(null);
    setOut(null);
    if (!isAcceptedImage(file)) {
      setError('That file type is not supported. Please use a JPG, PNG or HEIC photo.');
      track('tool_failed', { tool: TOOL, country: 'none' });
      return;
    }
    try {
      setBitmap(await loadImage(file));
      setName(file.name);
    } catch {
      setError('We could not read that image. Try another file.');
    }
  }

  async function compress(kb: number) {
    if (!bitmap) return;
    setBusy(true);
    setError(null);
    track('tool_started', { tool: TOOL, country: 'none' });
    try {
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
      const fit = await fitToBytes((s, q) => encodeJpeg(canvas, s, q).then((b) => b.size), kb * 1024);
      let blob: Blob;
      let note: string;
      if (fit) {
        blob = await encodeJpeg(canvas, fit.scale, fit.quality);
        note = fit.scale < 1 ? `Resized to ${Math.round(fit.scale * 100)}% of the original to fit.` : 'Kept the original size; only the quality was reduced.';
      } else {
        blob = await encodeJpeg(canvas, 0.5, 0.5);
        note = `Could not reach ${kb} KB even at the smallest setting. This is the smallest version we could make; the target may be too small for this image.`;
      }
      setOut({ blob, url: URL.createObjectURL(blob), note: `${note} Result: ${Math.round(blob.size / 1024)} KB.` });
      track('tool_completed', { tool: TOOL, country: 'none' });
    } catch {
      setError('Compression failed. Please try again with a smaller image.');
      track('tool_failed', { tool: TOOL, country: 'none' });
    } finally {
      setBusy(false);
    }
  }

  const effectiveKb = custom && Number(custom) > 0 ? Number(custom) : targetKb;
  function setKb(kb: number) {
    setTargetKb(kb);
    setCustom('');
  }

  return (
    <section className="space-y-6">
      <ToolTrust />
      <ol className="space-y-6">
        <li className="space-y-3">
          <h2 className="font-semibold">1. Choose an image</h2>
          <DropZone onFile={onFile} disabled={busy} />
          {name && <p className="text-sm">Selected: {name}</p>}
          {error && <p role="alert" className="rounded-lg border border-red-500 p-3 text-sm text-red-600">{error}</p>}
        </li>
        {bitmap && (
          <li className="space-y-3">
            <h2 className="font-semibold">2. Choose a target size</h2>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Preset sizes">
              {PRESETS.map((kb) => (
                <button
                  key={kb}
                  type="button"
                  aria-pressed={!custom && targetKb === kb}
                  onClick={() => setKb(kb)}
                  className={`min-h-12 rounded-lg border px-4 py-2 font-semibold ${!custom && targetKb === kb ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-white' : 'border-[var(--color-border)]'}`}
                >
                  Under {kb} KB
                </button>
              ))}
            </div>
            <label className="flex items-center gap-3">
              Custom size (KB)
              <input
                type="number"
                min={1}
                inputMode="numeric"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                className="min-h-12 w-32 rounded-lg border border-[var(--color-border)] bg-transparent px-3"
              />
            </label>
            <button
              type="button"
              onClick={() => compress(effectiveKb)}
              disabled={busy}
              className="min-h-12 rounded-lg bg-[var(--color-accent)] px-5 py-3 font-semibold text-white disabled:opacity-50"
            >
              {busy ? 'Compressing…' : 'Compress image'}
            </button>
          </li>
        )}
        {out && (
          <li className="space-y-3">
            <h2 className="font-semibold">3. Download</h2>
            <img src={out.url} alt="Compressed image preview" className="max-h-80 rounded-lg border border-[var(--color-border)]" />
            <p className="text-sm">{out.note}</p>
            <a href={out.url} download={`compressed-${Math.round(out.blob.size / 1024)}kb.jpg`} className="inline-flex min-h-12 items-center rounded-lg bg-[var(--color-accent)] px-5 py-3 font-semibold text-white">
              Download JPG
            </a>
          </li>
        )}
      </ol>
    </section>
  );
}
