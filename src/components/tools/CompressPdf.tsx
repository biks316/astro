import { useState } from 'react';
import DropZone from './DropZone';
import ToolTrust from './ToolTrust';
import { fitToBytes } from '../../lib/image/fit-to-bytes';
import { encodeJpeg } from '../../lib/photo/render';
import { track } from '../../lib/analytics';

const TOOL = 'compress-pdf';
/** Base render scale: 1.5 gives about 108 DPI, readable on screen. Fit-to-bytes lowers it further. */
const BASE_RENDER_SCALE = 1.5;

interface PdfJsModule {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (src: { data: Uint8Array }) => { promise: Promise<PdfDoc> };
}
interface PdfDoc {
  numPages: number;
  getPage: (n: number) => Promise<PdfPage>;
}
interface PdfPage {
  getViewport: (o: { scale: number }) => { width: number; height: number };
  render: (o: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => { promise: Promise<void> };
}

/** Renders every page to JPEG at a render scale and rebuilds the PDF with pdf-lib. */
async function rebuild(
  pdfjs: PdfJsModule,
  data: Uint8Array,
  renderScale: number,
  quality: number,
): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  const doc = await pdfjs.getDocument({ data: data.slice() }).promise;
  const out = await PDFDocument.create();
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: BASE_RENDER_SCALE * renderScale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    const jpeg = new Uint8Array(await (await encodeJpeg(canvas, 1, quality)).arrayBuffer());
    const img = await out.embedJpg(jpeg);
    const p = out.addPage([base.width, base.height]);
    p.drawImage(img, { x: 0, y: 0, width: base.width, height: base.height });
  }
  return out.save();
}

export default function CompressPdf() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [targetKb, setTargetKb] = useState(500);
  const [result, setResult] = useState<{ url: string; kb: number; origKb: number; note: string } | null>(null);

  async function onFile(file: File) {
    setError(null);
    setResult(null);
    if (!/pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      setError('Please choose a PDF file.');
      track('tool_failed', { tool: TOOL, country: 'none' });
      return;
    }
    setBusy(true);
    track('tool_started', { tool: TOOL, country: 'none' });
    try {
      setStatus('Loading PDF engine…');
      const pdfjs = (await import('pdfjs-dist')) as unknown as PdfJsModule;
      pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
      const data = new Uint8Array(await file.arrayBuffer());
      const origKb = Math.round(data.length / 1024);

      setStatus('Compressing pages…');
      const fit = await fitToBytes(
        async (scale, quality) => (await rebuild(pdfjs, data, scale, quality)).length,
        targetKb * 1024,
      );
      if (!fit) {
        setError(`Could not get under ${targetKb} KB. Try a larger target.`);
        track('tool_failed', { tool: TOOL, country: 'none' });
        return;
      }
      const bytes = await rebuild(pdfjs, data, fit.scale, fit.quality);
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
      setResult({
        url,
        kb: Math.round(bytes.length / 1024),
        origKb,
        note: 'Warning: pages were re-encoded as images, so text can no longer be selected or searched.',
      });
      track('tool_completed', { tool: TOOL, country: 'none' });
    } catch {
      setError('This PDF could not be compressed. It may be damaged or password-protected.');
      track('tool_failed', { tool: TOOL, country: 'none' });
    } finally {
      setBusy(false);
      setStatus('');
    }
  }

  return (
    <section className="space-y-6">
      <ToolTrust />
      <ol className="space-y-6">
        <li className="space-y-3">
          <h2 className="font-semibold">1. Choose a PDF</h2>
          <label className="flex items-center gap-3">
            Target size (KB)
            <input type="number" min={10} value={targetKb} onChange={(e) => setTargetKb(Number(e.target.value))} className="min-h-12 w-32 rounded-lg border border-[var(--color-border)] bg-transparent px-3" />
          </label>
          <DropZone onFile={onFile} disabled={busy} />
          {status && <p role="status" aria-live="polite" className="text-sm">{status}</p>}
          {error && <p role="alert" className="rounded-lg border border-red-500 p-3 text-sm text-red-600">{error}</p>}
        </li>
        {result && (
          <li className="space-y-3">
            <h2 className="font-semibold">2. Download</h2>
            <p className="text-sm">{result.origKb} KB → {result.kb} KB</p>
            <p className="text-sm text-amber-700 dark:text-amber-300">⚠️ {result.note}</p>
            <a href={result.url} download="compressed.pdf" className="inline-flex min-h-12 items-center rounded-lg bg-[var(--color-accent)] px-5 py-3 font-semibold text-white">
              Download PDF
            </a>
          </li>
        )}
      </ol>
    </section>
  );
}
