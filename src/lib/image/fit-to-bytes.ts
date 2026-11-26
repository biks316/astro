/**
 * Compress-to-target-size search. Pure: the caller supplies `attempt`, which encodes
 * the image at a given scale and JPEG quality and returns the resulting byte size.
 */

export interface FitAttempt {
  scale: number;
  quality: number;
  bytes: number;
}

export type SizeProbe = (scale: number, quality: number) => Promise<number>;

const SCALE_STEPS = [1, 0.9, 0.8, 0.7, 0.6, 0.5];
const MIN_Q = 0.3;
const MAX_Q = 0.95;

/**
 * For each scale (largest first), binary-search the highest quality whose output is <= maxBytes.
 * Returns the first (largest-scale, highest-quality) fit, or null if nothing fits down to MIN_Q at the smallest scale.
 */
export async function fitToBytes(probe: SizeProbe, maxBytes: number, iterations = 7): Promise<FitAttempt | null> {
  if (!(maxBytes > 0)) throw new Error('maxBytes must be positive');
  for (const scale of SCALE_STEPS) {
    const atMin = await probe(scale, MIN_Q);
    if (atMin > maxBytes) continue;
    let lo = MIN_Q; // known to fit
    let hi = MAX_Q;
    let best: FitAttempt = { scale, quality: lo, bytes: atMin };
    const atMax = await probe(scale, MAX_Q);
    if (atMax <= maxBytes) return { scale, quality: MAX_Q, bytes: atMax };
    for (let i = 0; i < iterations; i++) {
      const mid = (lo + hi) / 2;
      const bytes = await probe(scale, mid);
      if (bytes <= maxBytes) {
        lo = mid;
        best = { scale, quality: mid, bytes };
      } else {
        hi = mid;
      }
    }
    return best;
  }
  return null;
}
