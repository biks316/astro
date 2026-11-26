import { describe, expect, it } from 'vitest';
import { compositeBackground, featherMask } from '../src/lib/photo/composite';
import { crownFromMask, measureFace, CROWN_FACTOR, LM, type Pt } from '../src/lib/photo/geometry';
import { outputPixels } from '../src/lib/photo/output';

describe('featherMask', () => {
  it('softens a hard edge over one pixel on each side', () => {
    const w = 8;
    const h = 1;
    const hard = new Float32Array([0, 0, 0, 0, 1, 1, 1, 1]);
    const soft = featherMask(hard, w, h, 1);
    expect(soft[3]).toBeGreaterThan(0);
    expect(soft[3]).toBeLessThan(1);
    expect(soft[4]).toBeGreaterThan(0);
    expect(soft[4]).toBeLessThan(1);
    expect(soft[0]).toBe(0);
    expect(soft[7]).toBe(1);
  });

  it('radius 0 returns the input unchanged', () => {
    const p = new Float32Array([0.2, 0.8]);
    expect(featherMask(p, 2, 1, 0)[0]).toBeCloseTo(0.2, 6);
    expect(featherMask(p, 2, 1, 0)[1]).toBeCloseTo(0.8, 6);
  });
});

describe('compositeBackground', () => {
  it('replaces fully background pixels and keeps fully person pixels', () => {
    const rgba = new Uint8ClampedArray([10, 20, 30, 255, 10, 20, 30, 255]);
    compositeBackground(rgba, new Float32Array([0, 1]), 2, 1, [255, 255, 255], 0);
    expect(Array.from(rgba.slice(0, 3))).toEqual([255, 255, 255]);
    expect(Array.from(rgba.slice(4, 7))).toEqual([10, 20, 30]);
  });
});

/** Column-major helper: person pixels in a rectangle. */
function personMask(w: number, h: number, fill: (x: number, y: number) => boolean): Float32Array {
  const m = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = fill(x, y) ? 1 : 0;
  return m;
}

describe('crownFromMask', () => {
  const w = 200;
  const h = 300;
  const cx = 100;
  const browY = 150;
  const chinY = 200; // faceH = 50, so plausible head height is 55 to 95 px

  it('finds the top of the hair in the mask', () => {
    const mask = personMask(w, h, (x, y) => Math.abs(x - cx) < 30 && y >= 115);
    expect(crownFromMask(mask, w, cx, browY, chinY)).toBe(115);
  });

  it('returns null when the top touches the image edge (hair may be cut off)', () => {
    const mask = personMask(w, h, (x, y) => Math.abs(x - cx) < 30 && y >= 0);
    expect(crownFromMask(mask, w, cx, browY, chinY)).toBeNull();
  });

  it('returns null when the mask is empty', () => {
    expect(crownFromMask(personMask(w, h, () => false), w, cx, browY, chinY)).toBeNull();
  });

  it('returns null when the head would be implausibly tall', () => {
    const mask = personMask(w, h, (x, y) => Math.abs(x - cx) < 30 && y >= 20);
    expect(crownFromMask(mask, w, cx, browY, chinY)).toBeNull();
  });
});

describe('measureFace crown source', () => {
  function lm(): Pt[] {
    const pts: Pt[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
    pts[LM.CHIN] = { x: 0.5, y: 0.2 };
    pts[LM.BROW_TOP] = { x: 0.5, y: 0.15 };
    pts[LM.RIGHT_EYE_OUTER] = { x: 0.45, y: 0.17 };
    pts[LM.LEFT_EYE_OUTER] = { x: 0.55, y: 0.17 };
    pts[LM.NOSE_TIP] = { x: 0.5, y: 0.18 };
    return pts;
  }

  it('uses the estimate when no mask is given', () => {
    const m = measureFace(lm(), 1000, 1000);
    expect(m.crownSource).toBe('estimated');
    expect(m.headHeightPx).toBeCloseTo(50 * CROWN_FACTOR, 5);
  });

  it('uses the mask crown when it is plausible', () => {
    const w = 1000;
    const h = 1000;
    // Face: brow y=150, chin y=200 (faceH 50). Hair top at y=120 gives head 80 px, ratio 1.6: plausible.
    const mask = personMask(w, h, (x, y) => Math.abs(x - 500) < 200 && y >= 120);
    const m = measureFace(lm(), w, h, mask);
    expect(m.crownSource).toBe('mask');
    expect(m.crownY).toBe(120);
  });
});

describe('outputPixels', () => {
  it('2 x 2 in at 300 DPI is exactly 600 x 600 px', () => {
    expect(outputPixels({ width_mm: 50.8, height_mm: 50.8, size_in: { width_in: 2, height_in: 2 }, dpi_print: null })).toEqual({
      w: 600,
      h: 600,
      assumedDpi: 300,
    });
  });

  it('does not claim a DPI when the source gave one', () => {
    expect(outputPixels({ width_mm: null, height_mm: null, size_in: { width_in: 2, height_in: 2 }, dpi_print: 300 })!.assumedDpi).toBeNull();
  });
});
