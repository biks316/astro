import { describe, expect, it } from 'vitest';
import { fitInside, inkBBox, otsuThreshold } from '../src/lib/image/signature';
import { placeImage } from '../src/lib/pdf/page-layout';

describe('otsuThreshold', () => {
  it('separates a dark ink population from a light paper population', () => {
    const g = new Uint8ClampedArray(200);
    g.fill(230, 0, 150); // paper
    g.fill(30, 150, 200); // ink
    const t = otsuThreshold(g);
    // Ink (30) is at or below the threshold, paper (230) is above it.
    expect(t).toBeGreaterThanOrEqual(30);
    expect(t).toBeLessThan(230);
  });
});

describe('inkBBox', () => {
  it('finds the box around dark pixels', () => {
    const w = 10;
    const h = 10;
    const g = new Uint8ClampedArray(w * h).fill(255);
    for (let y = 2; y < 5; y++) for (let x = 3; x < 8; x++) g[y * w + x] = 0;
    expect(inkBBox(g, w, h, 128, 1)).toEqual({ x0: 3, y0: 2, x1: 8, y1: 5 });
  });

  it('returns null when there is no ink', () => {
    expect(inkBBox(new Uint8ClampedArray(100).fill(255), 10, 10, 128)).toBeNull();
  });
});

describe('fitInside', () => {
  it('keeps aspect ratio and centres with padding', () => {
    const r = fitInside(200, 100, 300, 300, 10);
    expect(r.w / r.h).toBeCloseTo(2, 6);
    expect(r.w).toBeCloseTo(280, 6);
    expect(r.x + r.w / 2).toBeCloseTo(150, 6);
    expect(r.y + r.h / 2).toBeCloseTo(150, 6);
  });

  it('throws when the padding leaves no room', () => {
    expect(() => fitInside(10, 10, 10, 10, 6)).toThrow();
  });
});

describe('placeImage', () => {
  it('fits an A4 page with margins and keeps aspect', () => {
    const p = placeImage(1000, 500, 'A4', 36);
    expect(p.pageW).toBeCloseTo(595.28, 2);
    expect(p.w / p.h).toBeCloseTo(2, 6);
    expect(p.x).toBeGreaterThanOrEqual(36 - 1e-9);
    expect(p.x + p.w).toBeLessThanOrEqual(p.pageW - 36 + 1e-9);
  });

  it('fit mode makes the page the image size', () => {
    const p = placeImage(800, 600, 'fit');
    expect(p.pageW).toBe(800);
    expect(p.pageH).toBe(600);
  });

  it('caps very large fit pages at 2000 pt', () => {
    const p = placeImage(5000, 2500, 'fit');
    expect(p.pageW).toBeCloseTo(2000, 6);
  });
});
