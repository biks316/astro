/**
 * Soft background replacement. Pure: operates on RGBA buffers.
 * `personProb` is the segmenter's per-pixel person confidence (0..1), length w*h.
 */

/** Separable box blur on a per-pixel probability map. radius 1 = 3 x 3 feather. */
export function featherMask(prob: ArrayLike<number>, w: number, h: number, radius = 1): Float32Array {
  const r = Math.max(0, Math.floor(radius));
  if (r === 0) return Float32Array.from(prob);
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  // horizontal pass
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let n = 0;
      for (let k = -r; k <= r; k++) {
        const xx = x + k;
        if (xx < 0 || xx >= w) continue;
        sum += prob[y * w + xx];
        n++;
      }
      tmp[y * w + x] = sum / n;
    }
  }
  // vertical pass
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let n = 0;
      for (let k = -r; k <= r; k++) {
        const yy = y + k;
        if (yy < 0 || yy >= h) continue;
        sum += tmp[yy * w + x];
        n++;
      }
      out[y * w + x] = sum / n;
    }
  }
  return out;
}

/**
 * Blends the background colour in with weight (1 - person). Edge pixels get a
 * partial blend instead of a hard cut-out.
 */
export function compositeBackground(
  rgba: Uint8ClampedArray,
  personProb: ArrayLike<number>,
  w: number,
  h: number,
  bg: [number, number, number],
  featherRadius = 1,
): void {
  const alpha = featherMask(personProb, w, h, featherRadius);
  for (let i = 0; i < w * h; i++) {
    const bgW = 1 - Math.min(1, Math.max(0, alpha[i]));
    const o = i * 4;
    rgba[o] = bgW * bg[0] + (1 - bgW) * rgba[o];
    rgba[o + 1] = bgW * bg[1] + (1 - bgW) * rgba[o + 1];
    rgba[o + 2] = bgW * bg[2] + (1 - bgW) * rgba[o + 2];
  }
}
