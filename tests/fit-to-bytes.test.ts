import { describe, expect, it } from 'vitest';
import { fitToBytes } from '../src/lib/image/fit-to-bytes';

// Fake encoder: size grows with scale^2 and with quality.
const probe = (scale: number, q: number) => Promise.resolve(Math.round(400_000 * scale * scale * q));

describe('fitToBytes', () => {
  it('returns a result that is under the limit', async () => {
    const r = await fitToBytes(probe, 100_000);
    expect(r).not.toBeNull();
    expect(r!.bytes).toBeLessThanOrEqual(100_000);
  });

  it('keeps full scale when a high quality already fits', async () => {
    const r = await fitToBytes(probe, 1_000_000);
    expect(r!.scale).toBe(1);
    expect(r!.quality).toBe(0.95);
  });

  it('reduces scale when even minimum quality is too big at full size', async () => {
    // at scale 1, even quality 0.3 gives 120 KB, so 100 KB forces a smaller scale
    const r = await fitToBytes(probe, 100_000);
    expect(r!.scale).toBeLessThan(1);
    expect(r!.bytes).toBeLessThanOrEqual(100_000);
  });

  it('returns null when nothing fits', async () => {
    expect(await fitToBytes(probe, 1_000)).toBeNull();
  });

  it('rejects a non-positive limit', async () => {
    await expect(fitToBytes(probe, 0)).rejects.toThrow();
  });
});
