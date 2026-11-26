/** Pure helpers for the signature cleaner. Operate on 8-bit grayscale buffers. */

/** Otsu's method: the threshold that best splits dark ink from light paper. */
export function otsuThreshold(gray: ArrayLike<number>): number {
  const hist = new Array<number>(256).fill(0);
  for (let i = 0; i < gray.length; i++) hist[Math.min(255, Math.max(0, Math.round(gray[i])))]++;
  const total = gray.length;
  let sumAll = 0;
  for (let t = 0; t < 256; t++) sumAll += t * hist[t];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let bestVar = -1;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > bestVar) {
      bestVar = between;
      best = t;
    }
  }
  return best;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number; // exclusive
  y1: number; // exclusive
}

/** Bounding box of pixels at or below the threshold (the ink). Null if there is no ink. */
export function inkBBox(gray: ArrayLike<number>, w: number, h: number, threshold: number, minInkPixels = 5): Box | null {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  let count = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (gray[y * w + x] <= threshold) {
        count++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (count < minInkPixels) return null;
  return { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Scales a source box to fit inside an output canvas with padding, keeping aspect ratio, centred. */
export function fitInside(srcW: number, srcH: number, outW: number, outH: number, padPx: number): Rect {
  const availW = outW - 2 * padPx;
  const availH = outH - 2 * padPx;
  if (availW <= 0 || availH <= 0 || srcW <= 0 || srcH <= 0) throw new Error('Output too small for padding');
  const s = Math.min(availW / srcW, availH / srcH);
  const w = srcW * s;
  const h = srcH * s;
  return { x: (outW - w) / 2, y: (outH - h) / 2, w, h };
}
