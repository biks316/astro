import { describe, expect, it } from 'vitest';
import { backgroundStats, laplacianVariance, meanLuma, shadowImbalance, stdLuma, toGray } from '../src/lib/photo/quality';

describe('luma statistics', () => {
  it('mean and std of a constant buffer', () => {
    const g = new Uint8ClampedArray(100).fill(128);
    expect(meanLuma(g)).toBe(128);
    expect(stdLuma(g)).toBe(0);
  });

  it('std of a 0/255 half-half buffer is 127.5', () => {
    const g = new Uint8ClampedArray(100);
    g.fill(255, 0, 50);
    expect(stdLuma(g)).toBeCloseTo(127.5, 5);
  });
});

describe('laplacianVariance (blur proxy)', () => {
  it('is zero for a flat image', () => {
    const g = new Uint8ClampedArray(20 * 20).fill(90);
    expect(laplacianVariance(g, 20, 20)).toBe(0);
  });

  it('is much higher for a checkerboard than for a smooth gradient', () => {
    const w = 32;
    const checker = new Uint8ClampedArray(w * w);
    const smooth = new Uint8ClampedArray(w * w);
    for (let y = 0; y < w; y++) {
      for (let x = 0; x < w; x++) {
        checker[y * w + x] = (x + y) % 2 ? 255 : 0;
        smooth[y * w + x] = Math.round((x / w) * 255);
      }
    }
    expect(laplacianVariance(checker, w, w)).toBeGreaterThan(laplacianVariance(smooth, w, w) * 10);
  });
});

describe('shadowImbalance', () => {
  it('is ~0 for an even region', () => {
    const w = 10;
    const g = new Uint8ClampedArray(w * w).fill(150);
    expect(shadowImbalance(g, w, { x0: 0, y0: 0, x1: w, y1: w })).toBeCloseTo(0);
  });

  it('is high when one side is dark', () => {
    const w = 10;
    const g = new Uint8ClampedArray(w * w);
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) g[y * w + x] = x < 5 ? 200 : 40;
    expect(shadowImbalance(g, w, { x0: 0, y0: 0, x1: w, y1: w })).toBeGreaterThan(0.7);
  });
});

describe('backgroundStats', () => {
  it('only measures pixels with mask 0', () => {
    const w = 2;
    const rgba = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 255]);
    const mask = new Uint8Array([0, 1, 0, 1]);
    const s = backgroundStats(rgba, mask, w, 2);
    expect(s.pixels).toBe(2);
    expect(s.meanR).toBe(255);
    expect(s.stdLuma).toBeCloseTo(0);
  });

  it('returns zero pixels when everything is person', () => {
    const s = backgroundStats(new Uint8ClampedArray(4), new Uint8Array([1]), 1, 1);
    expect(s.pixels).toBe(0);
  });
});

describe('toGray', () => {
  it('converts RGBA to Rec. 601 luma', () => {
    const g = toGray(new Uint8ClampedArray([255, 0, 0, 255]), 1);
    expect(g[0]).toBe(76); // 0.299 * 255 rounded down by Uint8ClampedArray
  });
});
