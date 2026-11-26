import { useMemo, useState } from 'react';
import * as Comlink from 'comlink';
import { Download, Lock, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { Requirement } from '../../content/config';
import DropZone from './DropZone';
import ResultChecklist from './ResultChecklist';
import { evaluateChecks, summarise, type CheckResult } from '../../lib/photo/checks';
import { computeCrop } from '../../lib/photo/geometry';
import { outputPixels } from '../../lib/photo/output';
import { renderPhoto, encodeJpeg } from '../../lib/photo/render';
import { fitToBytes } from '../../lib/image/fit-to-bytes';
import { track } from '../../lib/analytics';
import { getPhotoWorker } from '../../workers/photo.client';
import type { PhotoAnalysis } from '../../workers/photo.worker';

interface Props {
  requirement: Requirement;
}

type Stage = 'idle' | 'loading' | 'analyzing' | 'analyzed' | 'rendering' | 'done';

interface Result {
  jpeg: Blob;
  sheet: Blob | null;
  previewUrl: string;
  kb: number;
  notes: string[];
}

const ACCEPTED = /^image\/(jpeg|png|heic|heif)$/i;
const TOOL = 'passport-photo';

export default function PhotoMaker({ requirement: req }: Props) {
  const country = req.country.toLowerCase();
  const [stage, setStage] = useState<Stage>('idle');
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [analysis, setAnalysis] = useState<PhotoAnalysis | null>(null);
  const [replaceBg, setReplaceBg] = useState(false);
  const [bgHex, setBgHex] = useState(req.background.target_hex ?? '#FFFFFF');
  const [manual, setManual] = useState<boolean[]>(() => req.manual_checks.map(() => false));
  const [result, setResult] = useState<Result | null>(null);
  const [feedback, setFeedback] = useState<'up' | 'down' | null>(null);

  const specReady = req.output.width_mm !== null && req.output.height_mm !== null;

  const checks: CheckResult[] = useMemo(() => {
    if (!analysis) return [];
    const input = {
      faceCount: analysis.faceCount,
      metrics: analysis.metrics,
      blendshapes: analysis.blendshapes,
      meanLuma: analysis.meanLuma,
      stdLuma: analysis.stdLuma,
      laplacianVar: analysis.laplacianVar,
      shadowImbalance: analysis.shadowImbalance,
      background: analysis.background,
    };
    return evaluateChecks(input, {
      headHeightRatioMin: req.face.head_height_ratio_min,
      headHeightRatioMax: req.face.head_height_ratio_max,
    });
  }, [analysis, req.face.head_height_ratio_min, req.face.head_height_ratio_max]);

  const verdict = summarise(checks);

  async function handleFile(file: File) {
    setError(null);
    setResult(null);
    setAnalysis(null);
    setFeedback(null);
    track('tool_started', { tool: TOOL, country });

    const isHeic = /\.(heic|heif)$/i.test(file.name) || /heic|heif/i.test(file.type);
    if (!isHeic && !ACCEPTED.test(file.type)) {
      setError('That file type is not supported. Please use a JPG, PNG or HEIC photo.');
      track('tool_failed', { tool: TOOL, country });
      return;
    }

    try {
      setStage('loading');
      setStatus('Preparing your photo…');
      let blob: Blob = file;
      if (isHeic) {
        // Lazy-loaded: HEIC decoding is heavy and only needed for iPhone photos.
        const { default: heic2any } = await import('heic2any');
        const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 });
        blob = Array.isArray(out) ? out[0] : out;
      }
      const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
      setBitmap(bmp);

      setStage('analyzing');
      setStatus('Checking your photo on this device… (the first run loads the face models)');
      const worker = await getPhotoWorker();
      const copy = await createImageBitmap(bmp);
      const a = await worker.analyze(Comlink.transfer(copy, [copy]));
      setAnalysis(a);
      setStage('analyzed');
      setStatus('');
    } catch (err) {
      console.error(err);
      setStage('idle');
      setStatus('');
      setError('We could not read that photo. Try a different file, or take a new one in good light.');
      track('tool_failed', { tool: TOOL, country });
    }
  }

  async function handleCreate() {
    if (!bitmap || !analysis?.metrics) return;
    const px = outputPixels(req.output);
    if (!px || !specReady) return;
    setError(null);
    try {
      setStage('rendering');
      setStatus('Creating your photo…');
      const aspect = (req.output.width_mm as number) / (req.output.height_mm as number);
      const crop = computeCrop(analysis.metrics, {
        aspect,
        headHeightRatioMin: req.face.head_height_ratio_min,
        headHeightRatioMax: req.face.head_height_ratio_max,
      });
      const useMask = replaceBg && analysis.personProb ? analysis.personProb : null;
      const canvas = renderPhoto(bitmap, useMask, crop, px.w, px.h, useMask ? bgHex : '#FFFFFF');

      const notes: string[] = [];
      if (px.assumedDpi) notes.push(`Pixel size assumed at ${px.assumedDpi} DPI: the official source gave no pixel size. Check before uploading.`);
      if (!req.verified) notes.push('Requirements pending verification. Do not submit this photo yet.');

      let jpeg: Blob;
      const maxKb = req.output.max_file_kb;
      if (maxKb) {
        const fit = await fitToBytes((s, q) => encodeJpeg(canvas, s, q).then((b) => b.size), maxKb * 1024);
        if (fit) {
          jpeg = await encodeJpeg(canvas, fit.scale, fit.quality);
          if (fit.scale < 1) notes.push('The image was resized slightly to meet the file-size limit.');
        } else {
          jpeg = await encodeJpeg(canvas, 1, 0.8);
          notes.push(`Could not get under ${maxKb} KB automatically. Check the file size before uploading.`);
        }
      } else {
        jpeg = await encodeJpeg(canvas, 1, 0.92);
      }
      if (req.output.min_file_kb && jpeg.size < req.output.min_file_kb * 1024) {
        notes.push(`The file is smaller than the ${req.output.min_file_kb} KB minimum. Use a higher-resolution photo.`);
      }

      let sheet: Blob | null = null;
      if (req.output.width_mm && req.output.height_mm) {
        try {
          const { buildSheetPdf } = await import('../../lib/pdf/sheet');
          const bytes = new Uint8Array(await jpeg.arrayBuffer());
          const pdfBytes = await buildSheetPdf(bytes, req.output.width_mm, req.output.height_mm);
          sheet = new Blob([pdfBytes as BlobPart], { type: 'application/pdf' });
        } catch {
          notes.push('A printable 4 x 6 sheet could not be created for this size.');
        }
      }

      setResult({ jpeg, sheet, previewUrl: URL.createObjectURL(jpeg), kb: Math.round(jpeg.size / 1024), notes });
      setStage('done');
      setStatus('');
      track('tool_completed', { tool: TOOL, country });
    } catch (err) {
      console.error(err);
      setStage('analyzed');
      setError('Something went wrong while creating the photo. Please try again.');
      track('tool_failed', { tool: TOOL, country });
    }
  }

  function download(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const busy = stage === 'loading' || stage === 'analyzing' || stage === 'rendering';

  return (
    <section aria-labelledby="tool-heading" className="space-y-6">
      <h2 id="tool-heading" className="text-2xl font-bold">
        Make your {req.document.toLowerCase()}
      </h2>
      <p className="flex items-center gap-2 text-sm text-[var(--color-muted)]">
        <Lock size={16} aria-hidden="true" /> 🔒 Processed on your device. Nothing is uploaded.
      </p>

      <ol className="space-y-6">
        <li className="space-y-3">
          <h3 className="font-semibold">1. Choose your photo</h3>
          <DropZone onFile={handleFile} disabled={busy} />
          {status && (
            <p role="status" aria-live="polite" className="text-sm">
              {status}
            </p>
          )}
          {error && (
            <p role="alert" className="rounded-lg border border-red-500 p-3 text-sm text-red-600">
              {error}
            </p>
          )}
        </li>

        {analysis && (
          <li className="space-y-3">
            <h3 className="font-semibold">2. Check the results</h3>
            <p
              className={`rounded-lg p-3 text-sm font-medium ${verdict.verdict === 'blocked' ? 'bg-red-50 text-red-700 dark:bg-red-950' : verdict.verdict === 'review' ? 'bg-amber-50 text-amber-800 dark:bg-amber-950' : 'bg-green-50 text-green-800 dark:bg-green-950'}`}
            >
              {verdict.verdict === 'blocked' && 'Some automatic checks failed. Fix these before you submit.'}
              {verdict.verdict === 'review' && 'Some checks need a look. Review the warnings below.'}
              {verdict.verdict === 'looks-ok' && 'No problems found by the automatic checks. This does not guarantee acceptance.'}
            </p>
            <ResultChecklist results={checks} />

            {req.manual_checks.length > 0 && (
              <fieldset className="space-y-2">
                <legend className="font-semibold">Please confirm these yourself</legend>
                {req.manual_checks.map((item, i) => (
                  <label key={item} className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1 size-5"
                      checked={manual[i]}
                      onChange={(e) => setManual(manual.map((v, j) => (j === i ? e.target.checked : v)))}
                    />
                    <span>{item}</span>
                  </label>
                ))}
              </fieldset>
            )}

            <details className="rounded-lg border border-[var(--color-border)] p-3">
              <summary className="cursor-pointer font-semibold">Advanced options</summary>
              <div className="mt-3 space-y-3">
                <label className="flex items-center gap-3">
                  <input type="checkbox" className="size-5" checked={replaceBg} onChange={(e) => setReplaceBg(e.target.checked)} />
                  Replace the background
                </label>
                <label className="flex items-center gap-3">
                  Background colour
                  <input type="color" value={bgHex} onChange={(e) => setBgHex(e.target.value)} disabled={!replaceBg} aria-label="Background colour" />
                </label>
                <p className="text-xs text-[var(--color-muted)]">Background replacement uses a soft segmentation mask. Fine hair can still look slightly off.</p>
              </div>
            </details>

            {!specReady && (
              <p className="rounded-lg border border-[var(--color-border)] p-3 text-sm">
                Requirements pending verification: the output size for this document is not confirmed yet.
              </p>
            )}

            <button
              type="button"
              onClick={handleCreate}
              disabled={busy || !specReady || !analysis.metrics}
              className="min-h-12 w-full rounded-lg bg-[var(--color-accent)] px-5 py-3 font-semibold text-white disabled:opacity-50 sm:w-auto"
            >
              {stage === 'rendering' ? 'Creating…' : 'Create my photo'}
            </button>
          </li>
        )}

        {result && (
          <li className="space-y-3">
            <h3 className="font-semibold">3. Download</h3>
            <div className="flex flex-col gap-4 sm:flex-row">
              <img src={result.previewUrl} alt="Your processed photo preview" className="max-h-80 rounded-lg border border-[var(--color-border)]" />
              <div className="space-y-3">
                <p className="text-sm">Digital file: JPEG, about {result.kb} KB.</p>
                <button type="button" onClick={() => download(result.jpeg, `${req.slug}.jpg`)} className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-[var(--color-accent)] px-5 py-3 font-semibold text-white">
                  <Download size={18} aria-hidden="true" /> Download JPG
                </button>
                {result.sheet && (
                  <button type="button" onClick={() => download(result.sheet!, `${req.slug}-4x6-sheet.pdf`)} className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-[var(--color-border)] px-5 py-3 font-semibold">
                    <Download size={18} aria-hidden="true" /> Download 4 x 6 print sheet (PDF)
                  </button>
                )}
              </div>
            </div>
            {result.notes.map((n) => (
              <p key={n} className="text-sm text-[var(--color-muted)]">
                ⚠️ {n}
              </p>
            ))}
            <p className="text-sm font-medium">We cannot guarantee that any authority will accept this photo. Always confirm the requirements with the official source.</p>

            <div className="flex items-center gap-3 text-sm" role="group" aria-label="Was this helpful?">
              {feedback ? (
                <span>Thanks for your feedback.</span>
              ) : (
                <>
                  <span>Was this helpful?</span>
                  <button type="button" aria-label="Yes, helpful" onClick={() => { setFeedback('up'); track('feedback_up', { tool: TOOL, country }); }} className="rounded p-2 hover:bg-[var(--color-border)]">
                    <ThumbsUp size={18} aria-hidden="true" />
                  </button>
                  <button type="button" aria-label="No, not helpful" onClick={() => { setFeedback('down'); track('feedback_down', { tool: TOOL, country }); }} className="rounded p-2 hover:bg-[var(--color-border)]">
                    <ThumbsDown size={18} aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          </li>
        )}
      </ol>
    </section>
  );
}
