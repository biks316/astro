import { describe, expect, it } from 'vitest';
import { outputPixels } from '../src/lib/photo/output';
import { PDFDocument } from 'pdf-lib';
import { buildSheetPdf } from '../src/lib/pdf/sheet';
import { TINY_PNG } from './tiny-png';

describe('outputPixels', () => {
  it('uses explicit pixels when given', () => {
    expect(outputPixels({ width_mm: 35, height_mm: 45, dpi_print: null, width_px: 413, height_px: 531 })).toEqual({ w: 413, h: 531, assumedDpi: null });
  });

  it('derives pixels from mm at an assumed 300 dpi and reports the assumption', () => {
    expect(outputPixels({ width_mm: 35, height_mm: 45, dpi_print: null })).toEqual({ w: 413, h: 531, assumedDpi: 300 });
  });

  it('returns null while the size is unverified', () => {
    expect(outputPixels({ width_mm: null, height_mm: null, dpi_print: null })).toBeNull();
  });
});

describe('buildSheetPdf', () => {
  it('produces a 4 x 6 inch PDF with two US-size photos', async () => {
    const bytes = await buildSheetPdf(new Uint8Array(TINY_PNG), 51, 51);
    const doc = await PDFDocument.load(bytes);
    const page = doc.getPage(0);
    expect(page.getWidth()).toBeCloseTo(4 * 72, 0);
    expect(page.getHeight()).toBeCloseTo(6 * 72, 0);
  });
});
