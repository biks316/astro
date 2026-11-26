import { useEffect, useState, type DragEvent } from 'react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import DropZone from './DropZone';
import ToolTrust from './ToolTrust';
import { loadImage, isAcceptedImage } from '../../lib/image/load';
import { encodeJpeg } from '../../lib/photo/render';
import { placeImage, type PageSize } from '../../lib/pdf/page-layout';
import { track } from '../../lib/analytics';

interface Item {
  id: number;
  name: string;
  bitmap: ImageBitmap;
  thumb: string;
}

const TOOL = 'images-to-pdf';
let nextId = 1;

export default function ImagesToPdf() {
  const [items, setItems] = useState<Item[]>([]);
  const [pageSize, setPageSize] = useState<PageSize>('A4');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const [result, setResult] = useState<{ url: string; pages: number } | null>(null);

  useEffect(
    () => () => {
      items.forEach((i) => URL.revokeObjectURL(i.thumb));
    },
    [items],
  );

  async function addFiles(files: File[]) {
    setError(null);
    setResult(null);
    const added: Item[] = [];
    for (const f of files) {
      if (!isAcceptedImage(f)) {
        setError(`"${f.name}" is not a JPG, PNG or HEIC image and was skipped.`);
        continue;
      }
      try {
        const bitmap = await loadImage(f);
        const c = document.createElement('canvas');
        const scale = Math.min(1, 160 / Math.max(bitmap.width, bitmap.height));
        c.width = Math.round(bitmap.width * scale);
        c.height = Math.round(bitmap.height * scale);
        c.getContext('2d')!.drawImage(bitmap, 0, 0, c.width, c.height);
        const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/jpeg', 0.8));
        added.push({ id: nextId++, name: f.name, bitmap, thumb: URL.createObjectURL(blob) });
      } catch {
        setError(`We could not read "${f.name}".`);
      }
    }
    setItems((prev) => [...prev, ...added]);
  }

  function move(id: number, delta: number) {
    setItems((prev) => {
      const i = prev.findIndex((x) => x.id === id);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }

  function dropOn(targetId: number, e: DragEvent) {
    e.preventDefault();
    if (dragId === null || dragId === targetId) return;
    setItems((prev) => {
      const from = prev.findIndex((x) => x.id === dragId);
      const to = prev.findIndex((x) => x.id === targetId);
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    setDragId(null);
  }

  async function build() {
    if (items.length === 0) return;
    setBusy(true);
    setError(null);
    track('tool_started', { tool: TOOL, country: 'none' });
    try {
      const { PDFDocument } = await import('pdf-lib');
      const pdf = await PDFDocument.create();
      for (const it of items) {
        const c = document.createElement('canvas');
        c.width = it.bitmap.width;
        c.height = it.bitmap.height;
        c.getContext('2d')!.drawImage(it.bitmap, 0, 0);
        // Re-encode every page as JPEG so PNG transparency becomes a white page, not black.
        const white = document.createElement('canvas');
        white.width = c.width;
        white.height = c.height;
        const wctx = white.getContext('2d')!;
        wctx.fillStyle = '#ffffff';
        wctx.fillRect(0, 0, white.width, white.height);
        wctx.drawImage(c, 0, 0);
        const jpeg = new Uint8Array(await (await encodeJpeg(white, 1, 0.9)).arrayBuffer());
        const img = await pdf.embedJpg(jpeg);
        const p = placeImage(img.width, img.height, pageSize);
        const page = pdf.addPage([p.pageW, p.pageH]);
        page.drawImage(img, { x: p.x, y: p.y, width: p.w, height: p.h });
      }
      const bytes = await pdf.save();
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
      setResult({ url, pages: items.length });
      track('tool_completed', { tool: TOOL, country: 'none' });
    } catch {
      setError('Could not build the PDF. Try fewer or smaller images.');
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
          <h2 className="font-semibold">1. Add images</h2>
          <DropZone onFile={(f) => addFiles([f])} disabled={busy} />
          <label className="inline-flex items-center gap-2 text-sm">
            Add more images
            <input type="file" multiple accept="image/jpeg,image/png,image/heic,image/heif" onChange={(e) => { addFiles(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
          </label>
          {error && <p role="alert" className="rounded-lg border border-red-500 p-3 text-sm text-red-600">{error}</p>}
        </li>
        {items.length > 0 && (
          <li className="space-y-3">
            <h2 className="font-semibold">2. Put them in order</h2>
            <p className="text-sm text-[var(--color-muted)]">Drag a thumbnail, or use the arrow buttons. Each image becomes one page.</p>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Pages in order">
              {items.map((it, idx) => (
                <li
                  key={it.id}
                  draggable
                  onDragStart={() => setDragId(it.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => dropOn(it.id, e)}
                  className="space-y-2 rounded-lg border border-[var(--color-border)] p-2"
                >
                  <img src={it.thumb} alt={`Page ${idx + 1}: ${it.name}`} className="h-28 w-full object-contain" />
                  <p className="truncate text-xs">Page {idx + 1}: {it.name}</p>
                  <div className="flex gap-1">
                    <button type="button" aria-label={`Move ${it.name} up`} onClick={() => move(it.id, -1)} className="rounded border p-2"><ArrowUp size={16} aria-hidden="true" /></button>
                    <button type="button" aria-label={`Move ${it.name} down`} onClick={() => move(it.id, 1)} className="rounded border p-2"><ArrowDown size={16} aria-hidden="true" /></button>
                    <button type="button" aria-label={`Remove ${it.name}`} onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))} className="rounded border p-2"><Trash2 size={16} aria-hidden="true" /></button>
                  </div>
                </li>
              ))}
            </ul>
            <fieldset className="flex flex-wrap gap-4">
              <legend className="font-semibold">Page size</legend>
              {(['A4', 'Letter', 'fit'] as PageSize[]).map((s) => (
                <label key={s} className="flex items-center gap-2">
                  <input type="radio" name="page-size" checked={pageSize === s} onChange={() => setPageSize(s)} />
                  {s === 'fit' ? 'Fit to image' : s}
                </label>
              ))}
            </fieldset>
            <button type="button" onClick={build} disabled={busy} className="min-h-12 rounded-lg bg-[var(--color-accent)] px-5 py-3 font-semibold text-white disabled:opacity-50">
              {busy ? 'Building PDF…' : 'Create PDF'}
            </button>
          </li>
        )}
        {result && (
          <li className="space-y-3">
            <h2 className="font-semibold">3. Download</h2>
            <p className="text-sm">{result.pages} page{result.pages === 1 ? '' : 's'} ready.</p>
            <a href={result.url} download="images.pdf" className="inline-flex min-h-12 items-center rounded-lg bg-[var(--color-accent)] px-5 py-3 font-semibold text-white">
              Download PDF
            </a>
          </li>
        )}
      </ol>
    </section>
  );
}
