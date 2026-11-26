/**
 * Pure image-quality statistics over 8-bit grayscale buffers (row-major, length w*h).
 */

export function meanLuma(gray: ArrayLike<number>): number {
  if (gray.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < gray.length; i++) sum += gray[i];
  return sum / gray.length;
}

export function stdLuma(gray: ArrayLike<number>): number {
  if (gray.length === 0) return 0;
  const mean = meanLuma(gray);
  let acc = 0;
  for (let i = 0; i < gray.length; i++) {
    const d = gray[i] - mean;
    acc += d * d;
  }
  return Math.sqrt(acc / gray.length);
}

/** Variance of the 4-neighbour Laplacian. Higher = sharper. Scale-dependent: compare at a fixed size. */
export function laplacianVariance(gray: Uint8ClampedArray | Uint8Array, w: number, h: number): number {
  if (w < 3 || h < 3) return 0;
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w];
      sum += lap;
      sumSq += lap * lap;
      n++;
    }
  }
  const mean = sum / n;
  return sumSq / n - mean * mean;
}

export interface Region {
  x0: number;
  y0: number;
  x1: number; // exclusive
  y1: number; // exclusive
}

/**
 * Relative brightness difference between the left and right halves of a region
 * (0 = even light, 1 = one side black). A rough proxy for side shadows.
 */
export function shadowImbalance(gray: Uint8ClampedArray | Uint8Array, w: number, region: Region): number {
  const mid = Math.floor((region.x0 + region.x1) / 2);
  let left = 0;
  let right = 0;
  let nl = 0;
  let nr = 0;
  for (let y = region.y0; y < region.y1; y++) {
    for (let x = region.x0; x < region.x1; x++) {
      const v = gray[y * w + x];
      if (x < mid) {
        left += v;
        nl++;
      } else {
        right += v;
        nr++;
      }
    }
  }
  if (nl === 0 || nr === 0) return 0;
  const l = left / nl;
  const r = right / nr;
  const max = Math.max(l, r);
  return max === 0 ? 0 : Math.abs(l - r) / max;
}

export interface BackgroundStats {
  pixels: number;
  meanR: number;
  meanG: number;
  meanB: number;
  stdLuma: number;
}

/**
 * Statistics of the background pixels (mask value 0) of an RGBA buffer.
 * mask is one byte per pixel with the same w*h as the image; 1 = person.
 */
export function backgroundStats(rgba: Uint8ClampedArray | Uint8Array, mask: Uint8Array, w: number, h: number): BackgroundStats {
  let n = 0;
  let r = 0;
  let g = 0;
  let b = 0;
  const lumas: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (mask[i] !== 0) continue;
    const o = i * 4;
    r += rgba[o];
    g += rgba[o + 1];
    b += rgba[o + 2];
    lumas.push(0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2]);
    n++;
  }
  if (n === 0) return { pixels: 0, meanR: 0, meanG: 0, meanB: 0, stdLuma: 0 };
  const lumaArr = Float64Array.from(lumas);
  return {
    pixels: n,
    meanR: r / n,
    meanG: g / n,
    meanB: b / n,
    stdLuma: stdLuma(lumaArr),
  };
}

/** Rec. 601 luma from RGBA into a new grayscale buffer. */
export function toGray(rgba: Uint8ClampedArray | Uint8Array, pixels: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(pixels);
  for (let i = 0; i < pixels; i++) {
    const o = i * 4;
    out[i] = 0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2];
  }
  return out;
}
