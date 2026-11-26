import { useState } from 'react';
import DropZone from './DropZone';
import ToolTrust from './ToolTrust';
import { loadImage, isAcceptedImage } from '../../lib/image/load';
import { fitToBytes } from '../../lib/image/fit-to-bytes';
import { fitInside, inkBBox, otsuThreshold } from '../../lib/image/signature';
import { encodeJpeg } from '../../lib/photo/render';
import { buildSignaturePdf } from '../../lib/pdf/signature-pdf';
import { track } from '../../lib/analytics';

const TOOL = 'signature-resizer';

/** Cleans a signature photo: threshold to black ink on white, crop to the ink, fit to the size. */
function cleanSignature(bitmap: ImageBitmap, outW: number, outH: number): HTMLCanvasElement {
  const w = bitmap.width;
  const h = bitmap.height;
  const src = document.createElement('canvas');
  src.width = w;
  src.height = h;
  const sctx = src.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(bitmap, 0, 0);
  const img = sctx.getImageData(0, 0, w, h);
  const gray = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    gray[i] = 0.299 * img.data[o] + 0.587 * img.data[o + 1] + 0.114 * img.data[o + 2];
  }
  const t = otsuThreshold(gray);
  // Binarise: ink black, everything else pure white.
  for (let i = 0; i < w * h; i++) {
    const v = gray[i] <= t ? 0 : 255;
    const o = i * 4;
    img.data[o] = img.data[o + 1] = img.data[o + 2] = v;
    img.data[o + 3] = 255;
  }
  sctx.putImageData(img, 0, 0);

  const box = inkBBox(gray, w, h, t);
  const x0 = box?.x0 ?? 0;
  const y0 = box?.y0 ?? 0;
  const cw = box ? box.x1 - box.x0 : w;
  const ch = box ? box.y1 - box.y0 : h;

  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const octx = out.getContext('2d')!;
  octx.fillStyle = '#ffffff';
  octx.fillRect(0, 0, outW, outH);
  const r = fitInside(cw, ch, outW, outH, Math.round(Math.min(outW, outH) * 0.04));
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(src, x0, y0, cw, ch, r.x, r.y, r.w, r.h);
  return out;
}

export default function SignatureResizer() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [width, setWidth] = useState(300);
  const [height, setHeight] = useState(100);
  const [maxKb, setMaxKb] = useState('');
  const [result, setResult] = useState<{ url: string; pdfUrl: string; kb: number } | null>(null);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);

  async function onFile(file: File) {
    setError(null);
    setResult(null);
    if (!isAcceptedImage(file)) {
      setError('Please use a JPG, PNG or HEIC photo of your signature.');
      track('tool_failed', { tool: TOOL, country: 'none' });
      return;
    }
    try {
      setBitmap(await loadImage(file));
    } catch {
      setError('We could not read that image.');
    }
  }

  async function run() {
    if (!bitmap) return;
    if (!(width > 0 && height > 0)) {
      setError('Width and height must be positive numbers.');
      return;
    }
    setBusy(true);
    setError(null);
    track('tool_started', { tool: TOOL, country: 'none' });
    try {
      const canvas = cleanSignature(bitmap, Math.round(width), Math.round(height));
      let blob: Blob;
      const kb = Number(maxKb);
      if (kb > 0) {
        const fit = await fitToBytes((s, q) => encodeJpeg(canvas, s, q).then((b) => b.size), kb * 1024);
        blob = fit ? await encodeJpeg(canvas, fit.scale, fit.quality) : await encodeJpeg(canvas, 1, 0.5);
        if (!fit) setError(`Could not get under ${kb} KB. The smallest version is shown.`);
      } else {
        blob = await encodeJpeg(canvas, 1, 0.92);
      }
      const pdfBytes = await buildSignaturePdf(new Uint8Array(await blob.arrayBuffer()), canvas.width, canvas.height);
      const pdfBlob = new Blob([pdfBytes as BlobPart], { type: 'application/pdf' });
      setResult({ url: URL.createObjectURL(blob), pdfUrl: URL.createObjectURL(pdfBlob), kb: Math.round(blob.size / 1024) });
      track('tool_completed', { tool: TOOL, country: 'none' });
    } catch {
      setError('Could not process the signature. Try a clearer photo on plain paper.');
      track('tool_failed', { tool: TOOL, country: 'none' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-6">
      <ToolTrust />
      <ol className="space-y-6">
        <li className="space-y-3">
          <h2 className="font-semibold">1. Photo of your signature</h2>
          <p className="text-sm text-[var(--color-muted)]">Sign on plain white paper in dark ink, then photograph it in even light.</p>
          <DropZone onFile={onFile} disabled={busy} />
          {bitmap && <p className="text-sm">Ready. Choose the output size below.</p>}
          {error && <p role="alert" className="rounded-lg border border-red-500 p-3 text-sm text-red-600">{error}</p>}
        </li>
        {bitmap && (
          <li className="space-y-3">
            <h2 className="font-semibold">2. Output size</h2>
            <p className="text-sm text-[var(--color-muted)]">Use the size your form asks for. Pixel sizes are not set by any official source here, so check the form.</p>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2">Width (px)<input type="number" min={1} value={width} onChange={(e) => setWidth(Number(e.target.value))} className="min-h-12 w-28 rounded-lg border border-[var(--color-border)] bg-transparent px-3" /></label>
              <label className="flex items-center gap-2">Height (px)<input type="number" min={1} value={height} onChange={(e) => setHeight(Number(e.target.value))} className="min-h-12 w-28 rounded-lg border border-[var(--color-border)] bg-transparent px-3" /></label>
              <label className="flex items-center gap-2">Max size (KB, optional)<input type="number" min={1} value={maxKb} onChange={(e) => setMaxKb(e.target.value)} className="min-h-12 w-28 rounded-lg border border-[var(--color-border)] bg-transparent px-3" /></label>
            </div>
            <button type="button" onClick={run} disabled={busy} className="min-h-12 rounded-lg bg-[var(--color-accent)] px-5 py-3 font-semibold text-white disabled:opacity-50">
              {busy ? 'Cleaning…' : 'Clean and resize'}
            </button>
          </li>
        )}
        {result && (
          <li className="space-y-3">
            <h2 className="font-semibold">3. Download</h2>
            <img src={result.url} alt="Cleaned signature preview" className="max-h-40 rounded-lg border border-[var(--color-border)] bg-white" />
            <p className="text-sm">About {result.kb} KB.</p>
            <div className="flex flex-wrap gap-3">
              <a href={result.url} download="signature.jpg" className="inline-flex min-h-12 items-center rounded-lg bg-[var(--color-accent)] px-5 py-3 font-semibold text-white">Download JPG</a>
              <a href={result.pdfUrl} download="signature.pdf" className="inline-flex min-h-12 items-center rounded-lg border border-[var(--color-accent)] px-5 py-3 font-semibold text-[var(--color-accent)]">Download PDF</a>
            </div>
          </li>
        )}
      </ol>
    </section>
  );
}
