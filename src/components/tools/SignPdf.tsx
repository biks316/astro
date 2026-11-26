import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import ToolTrust from './ToolTrust';
import { pdfPageCount, signPdfAt } from '../../lib/pdf/sign-pdf';
import { track } from '../../lib/analytics';

const TOOL = 'sign-pdf';
/** Width of the page preview on screen, in CSS pixels at most. */
const PREVIEW_MAX_PX = 640;
const PAD_W = 800;
const PAD_H = 300;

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

/**
 * Where the signature sits. All values are fractions of the page, so the position is the same at any
 * screen size: fx and fy are the top-left corner, fw is the width. Height follows the signature's shape.
 */
interface Placement {
  page: number;
  fx: number;
  fy: number;
  fw: number;
}

interface PageSize {
  w: number;
  h: number;
}

/** Trims empty space around the drawn ink and returns a PNG with a transparent background. */
async function trimToInk(canvas: HTMLCanvasElement): Promise<{ bytes: Uint8Array; aspect: number } | null> {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 0) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const pad = 4;
  x0 = Math.max(0, x0 - pad);
  y0 = Math.max(0, y0 - pad);
  x1 = Math.min(width - 1, x1 + pad);
  y1 = Math.min(height - 1, y1 + pad);
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext('2d')!.drawImage(canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
  if (!blob) return null;
  return { bytes: new Uint8Array(await blob.arrayBuffer()), aspect: out.height / out.width };
}

/** Drawing pad. Keeps the ink, trims it and passes it up as a PNG with a transparent background. */
/** Drawing pad. Keeps the ink, trims it and passes it up as a PNG with a transparent background. */
function SignaturePad({
  onSave,
  onError,
}: {
  onSave: (bytes: Uint8Array, aspect: number) => void;
  onError: (message: string) => void;
}) {
  const padRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [inked, setInked] = useState(false);

  function pointAt(e: ReactPointerEvent<HTMLCanvasElement>) {
    const c = padRef.current!;
    const rect = c.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * (c.width / rect.width), y: (e.clientY - rect.top) * (c.height / rect.height) };
  }

  function down(e: ReactPointerEvent<HTMLCanvasElement>) {
    const ctx = padRef.current!.getContext('2d')!;
    drawing.current = true;
    padRef.current!.setPointerCapture(e.pointerId);
    const p = pointAt(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    setInked(true);
  }

  function move(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const ctx = padRef.current!.getContext('2d')!;
    const p = pointAt(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }

  function up() {
    drawing.current = false;
  }

  function clear() {
    const c = padRef.current!;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    setInked(false);
  }

  async function save() {
    const trimmed = await trimToInk(padRef.current!);
    if (!trimmed) {
      onError('Draw your signature first.');
      return;
    }
    onSave(trimmed.bytes, trimmed.aspect);
  }

  useEffect(() => {
    const c = padRef.current!;
    const ctx = c.getContext('2d')!;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#000';
  }, []);

  return (
    <div className="space-y-3">
      <canvas
        ref={padRef}
        width={PAD_W}
        height={PAD_H}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerLeave={up}
        aria-label="Draw your signature here"
        className="block w-full touch-none rounded-lg border border-dashed border-[var(--color-border)] bg-white"
      />
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={clear} disabled={!inked} className="min-h-12 rounded-lg border border-[var(--color-border)] px-5 py-3 disabled:opacity-40">
          Clear
        </button>
        <button type="button" onClick={save} disabled={!inked} className="min-h-12 rounded-lg bg-[var(--color-accent)] px-5 py-3 font-semibold text-white disabled:opacity-40">
          Use this signature
        </button>
      </div>
    </div>
  );
}

export default function SignPdf() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pdfName, setPdfName] = useState('');
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [pageNo, setPageNo] = useState(1);
  const [sizes, setSizes] = useState<Record<number, PageSize>>({});
  const [sigBytes, setSigBytes] = useState<Uint8Array | null>(null);
  const [sigUrl, setSigUrl] = useState<string | null>(null);
  const [sigAspect, setSigAspect] = useState(0.4);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [result, setResult] = useState<{ url: string } | null>(null);

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; fx0: number; fy0: number; moved: boolean } | null>(null);
  const suppressTapRef = useRef(false);

  /** Fraction of the page height taken by the signature at a given width fraction. */
  function heightFrac(fw: number, size: PageSize | undefined): number {
    const ratio = size ? size.w / size.h : 0.77; // Letter-ish default until the page is known
    return fw * sigAspect * ratio;
  }

  function clampPlacement(p: Placement): Placement {
    const fw = Math.min(1, Math.max(0.05, p.fw));
    const fh = heightFrac(fw, sizes[p.page]);
    return {
      ...p,
      fw,
      fx: Math.min(1 - fw, Math.max(0, p.fx)),
      fy: Math.min(1 - fh, Math.max(0, p.fy)),
    };
  }

  // Render the current page whenever the document or the page number changes.
  useEffect(() => {
    if (!doc || !canvasRef.current) return;
    let cancelled = false;
    (async () => {
      const page = await doc.getPage(pageNo);
      const base = page.getViewport({ scale: 1 });
      if (cancelled) return;
      setSizes((s) => ({ ...s, [pageNo]: { w: base.width, h: base.height } }));
      const dpr = window.devicePixelRatio || 1;
      const vp = page.getViewport({ scale: (PREVIEW_MAX_PX / base.width) * dpr });
      const canvas = canvasRef.current!;
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      await page.render({ canvasContext: canvas.getContext('2d')!, viewport: vp }).promise;
    })().catch(() => {
      if (!cancelled) setError('We could not show this page.');
    });
    return () => {
      cancelled = true;
    };
  }, [doc, pageNo]);

  async function onPdf(file: File) {
    setError(null);
    setResult(null);
    setPlacement(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const count = await pdfPageCount(bytes);
      const pdfjs = (await import('pdfjs-dist')) as unknown as PdfJsModule;
      pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
      const loaded = await pdfjs.getDocument({ data: bytes.slice() }).promise;
      setPdfBytes(bytes);
      setPdfName(file.name);
      setPageCount(count);
      setSizes({});
      setPageNo(1);
      setDoc(loaded);
    } catch {
      setPdfBytes(null);
      setDoc(null);
      setError('We could not open that PDF. It may be damaged or password-protected.');
      track('tool_failed', { tool: TOOL, country: 'none' });
    }
  }

  function useSignature(bytes: Uint8Array, aspect: number) {
    setSigBytes(bytes);
    setSigAspect(aspect);
    setSigUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/png' }));
    });
    // Start with the signature near the bottom right of the current page; the user moves it from there.
    const fw = 0.3;
    setPlacement((p) => p ?? clampPlacement({ page: pageNo, fx: 0.6, fy: 0.8, fw }));
  }

  /** Tap on the page: centre the signature on the tap point. */
  function onPreviewTap(e: React.MouseEvent<HTMLDivElement>) {
    if (suppressTapRef.current) {
      suppressTapRef.current = false;
      return;
    }
    if (!sigBytes || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const tapX = (e.clientX - rect.left) / rect.width;
    const tapY = (e.clientY - rect.top) / rect.height;
    const fw = placement?.fw ?? 0.3;
    const fh = heightFrac(fw, sizes[pageNo]);
    setPlacement(clampPlacement({ page: pageNo, fx: tapX - fw / 2, fy: tapY - fh / 2, fw }));
    setResult(null);
  }

  function startDrag(e: ReactPointerEvent<HTMLImageElement>) {
    if (!placement) return;
    e.stopPropagation();
    e.preventDefault();
    dragRef.current = { startX: e.clientX, startY: e.clientY, fx0: placement.fx, fy0: placement.fy, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function moveDrag(e: ReactPointerEvent<HTMLImageElement>) {
    const d = dragRef.current;
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!d || !rect || !placement) return;
    const dx = (e.clientX - d.startX) / rect.width;
    const dy = (e.clientY - d.startY) / rect.height;
    if (Math.abs(dx) + Math.abs(dy) > 0.003) d.moved = true;
    setPlacement(clampPlacement({ ...placement, fx: d.fx0 + dx, fy: d.fy0 + dy }));
    setResult(null);
  }

  function endDrag() {
    if (dragRef.current?.moved) suppressTapRef.current = true;
    dragRef.current = null;
  }

  async function download() {
    if (!pdfBytes || !sigBytes || !placement) return;
    const size = sizes[placement.page];
    if (!size) return;
    setBusy(true);
    setError(null);
    track('tool_started', { tool: TOOL, country: 'none' });
    try {
      const out = await signPdfAt(pdfBytes, sigBytes, {
        page: placement.page,
        xPt: placement.fx * size.w,
        topPt: placement.fy * size.h,
        widthPt: placement.fw * size.w,
      });
      setResult({ url: URL.createObjectURL(new Blob([out as BlobPart], { type: 'application/pdf' })) });
      track('tool_completed', { tool: TOOL, country: 'none' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign this PDF.');
      track('tool_failed', { tool: TOOL, country: 'none' });
    } finally {
      setBusy(false);
    }
  }

  const onThisPage = placement && placement.page === pageNo;

  return (
    <section className="space-y-6">
      <ToolTrust />
      <ol className="space-y-6">
        <li className="space-y-3">
          <h2 className="font-semibold">1. Choose the PDF</h2>
          <input
            type="file"
            accept="application/pdf,.pdf"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onPdf(f);
              e.target.value = '';
            }}
            className="block w-full text-sm file:mr-3 file:min-h-12 file:rounded-lg file:border-0 file:bg-[var(--color-accent)] file:px-5 file:py-3 file:font-semibold file:text-white"
          />
        </li>

        {doc && (
          <li className="space-y-3">
            <h2 className="font-semibold">2. Draw your signature</h2>
            <SignaturePad onSave={useSignature} onError={setError} />
            {sigBytes && <p className="text-sm">Signature ready. Tap the page below to place it.</p>}
          </li>
        )}

        {doc && (
          <li className="space-y-3">
            <h2 className="font-semibold">3. Place it on the page</h2>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <button type="button" onClick={() => setPageNo((n) => Math.max(1, n - 1))} disabled={pageNo <= 1} className="min-h-12 rounded-lg border border-[var(--color-border)] px-4 disabled:opacity-40">
                Previous page
              </button>
              <span>
                Page {pageNo} of {pageCount}
              </span>
              <button type="button" onClick={() => setPageNo((n) => Math.min(pageCount, n + 1))} disabled={pageNo >= pageCount} className="min-h-12 rounded-lg border border-[var(--color-border)] px-4 disabled:opacity-40">
                Next page
              </button>
            </div>

            <div ref={wrapRef} onClick={onPreviewTap} className="relative mx-auto w-full max-w-[640px] select-none touch-manipulation bg-white shadow">
              <canvas ref={canvasRef} className="block h-auto w-full" aria-label={`${pdfName}, page ${pageNo}`} />
              {sigUrl && onThisPage && placement && (
                <img
                  src={sigUrl}
                  alt="Your signature"
                  draggable={false}
                  onPointerDown={startDrag}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute cursor-move touch-none border border-dashed border-[var(--color-accent)]"
                  style={{ left: `${placement.fx * 100}%`, top: `${placement.fy * 100}%`, width: `${placement.fw * 100}%` }}
                />
              )}
            </div>

            {sigBytes && placement && (
              <div className="space-y-2 text-sm">
                <label className="flex items-center gap-3">
                  Size
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={Math.round(placement.fw * 100)}
                    onChange={(e) => {
                      setPlacement(clampPlacement({ ...placement, fw: Number(e.target.value) / 100 }));
                      setResult(null);
                    }}
                    className="w-full max-w-xs"
                  />
                </label>
                <p className="text-[var(--color-muted)]">
                  Tap the page to place the signature. Drag it to move it. Your signature is on page {placement.page}.
                </p>
              </div>
            )}
          </li>
        )}

        {error && <p role="alert" className="rounded-lg border border-red-500 p-3 text-sm text-red-600">{error}</p>}

        {placement && (
          <li className="space-y-3">
            <h2 className="font-semibold">4. Download</h2>
            <button type="button" onClick={download} disabled={busy} className="min-h-12 rounded-lg bg-[var(--color-accent)] px-5 py-3 font-semibold text-white disabled:opacity-50">
              {busy ? 'Signing…' : 'Sign and create PDF'}
            </button>
            {result && (
              <p>
                <a href={result.url} download={pdfName.replace(/\.pdf$/i, '') + '-signed.pdf'} className="inline-flex min-h-12 items-center rounded-lg border border-[var(--color-accent)] px-5 py-3 font-semibold text-[var(--color-accent)]">
                  Download signed PDF
                </a>
              </p>
            )}
          </li>
        )}
      </ol>
    </section>
  );
}
