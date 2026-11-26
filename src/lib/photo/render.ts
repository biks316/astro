/**
 * Browser-only canvas rendering: crop, pad, optional background replacement, encode.
 * Kept out of the Vitest unit tests; the geometry it relies on is tested in geometry.test.ts.
 */
import type { CropRect } from './geometry';
import { compositeBackground } from './composite';

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Draws the (optionally background-replaced) source into a new canvas of outW x outH.
 * personProb is the segmenter's soft person confidence; background replacement feathers its edge.
 */
export function renderPhoto(
  bitmap: ImageBitmap,
  personProb: Float32Array | null,
  crop: CropRect,
  outW: number,
  outH: number,
  bgHex: string | null,
): HTMLCanvasElement {
  const W = bitmap.width;
  const H = bitmap.height;

  // 1) Source with background replaced using a feathered soft mask.
  const src = document.createElement('canvas');
  src.width = W;
  src.height = H;
  const sctx = src.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(bitmap, 0, 0);
  if (bgHex && personProb && personProb.length === W * H) {
    const img = sctx.getImageData(0, 0, W, H);
    compositeBackground(img.data, personProb, W, H, hexToRgb(bgHex), 1);
    sctx.putImageData(img, 0, 0);
  }

  // 2) Output canvas, padded with the background colour where the crop runs past the image.
  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const octx = out.getContext('2d')!;
  octx.fillStyle = bgHex ?? '#ffffff';
  octx.fillRect(0, 0, outW, outH);
  octx.imageSmoothingQuality = 'high';

  const sx0 = Math.max(0, crop.x);
  const sy0 = Math.max(0, crop.y);
  const sx1 = Math.min(W, crop.x + crop.w);
  const sy1 = Math.min(H, crop.y + crop.h);
  if (sx1 > sx0 && sy1 > sy0) {
    const dx = ((sx0 - crop.x) / crop.w) * outW;
    const dy = ((sy0 - crop.y) / crop.h) * outH;
    const dw = ((sx1 - sx0) / crop.w) * outW;
    const dh = ((sy1 - sy0) / crop.h) * outH;
    octx.drawImage(src, sx0, sy0, sx1 - sx0, sy1 - sy0, dx, dy, dw, dh);
  }
  return out;
}

/** Encodes a canvas as JPEG at a fraction of its size (for compress-to-target). */
export async function encodeJpeg(canvas: HTMLCanvasElement, scale: number, quality: number): Promise<Blob> {
  let c = canvas;
  if (scale < 1) {
    c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(canvas.width * scale));
    c.height = Math.max(1, Math.round(canvas.height * scale));
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, 0, 0, c.width, c.height);
  }
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('JPEG encode failed'))), 'image/jpeg', quality),
  );
}
