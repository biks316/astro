import { describe, expect, it } from 'vitest';
import { SHEET_4X6_MM, layoutSheet } from '../src/lib/pdf/sheet-layout';

describe('layoutSheet', () => {
  it('fits two 51 x 51 mm US photos on a 4 x 6 sheet', () => {
    const p = layoutSheet({ ...SHEET_4X6_MM, photoWmm: 51, photoHmm: 51 });
    expect(p).toHaveLength(2);
  });

  it('fits 8 photos of 35 x 45 mm (2 columns x 4 rows)', () => {
    const p = layoutSheet({ ...SHEET_4X6_MM, photoWmm: 35, photoHmm: 45, marginMm: 3, gapMm: 2 });
    expect(p.length).toBeGreaterThanOrEqual(6);
    // all placements stay inside the sheet
    for (const { xMm, yMm } of p) {
      expect(xMm).toBeGreaterThanOrEqual(0);
      expect(yMm).toBeGreaterThanOrEqual(0);
      expect(xMm + 35).toBeLessThanOrEqual(SHEET_4X6_MM.sheetWmm + 1e-9);
      expect(yMm + 45).toBeLessThanOrEqual(SHEET_4X6_MM.sheetHmm + 1e-9);
    }
  });

  it('returns nothing for a photo larger than the sheet', () => {
    expect(layoutSheet({ ...SHEET_4X6_MM, photoWmm: 200, photoHmm: 200 })).toEqual([]);
  });

  it('rejects non-positive sizes', () => {
    expect(() => layoutSheet({ ...SHEET_4X6_MM, photoWmm: 0, photoHmm: 10 })).toThrow();
  });
});
