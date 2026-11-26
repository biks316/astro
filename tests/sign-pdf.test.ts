import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { pdfPageCount, signPdf } from '../src/lib/pdf/sign-pdf';
import { TINY_PNG } from './tiny-png';

async function makePdf(pages: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([612, 792]);
  return doc.save();
}

describe('pdfPageCount', () => {
  it('counts the pages of a PDF', async () => {
    expect(await pdfPageCount(await makePdf(3))).toBe(3);
  });
});

describe('signPdf', () => {
  it('keeps the page count and page sizes', async () => {
    const out = await signPdf(await makePdf(2), new Uint8Array(TINY_PNG), {
      page: 2,
      corner: 'bottom-right',
      widthPt: 150,
    });
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getPage(0).getWidth()).toBe(612);
    expect(doc.getPage(1).getHeight()).toBe(792);
  });

  it('rejects a page that does not exist', async () => {
    await expect(
      signPdf(await makePdf(1), new Uint8Array(TINY_PNG), { page: 2, corner: 'top-left', widthPt: 100 }),
    ).rejects.toThrow('Page must be between 1 and 1');
  });

  it('rejects a signature that does not fit on the page', async () => {
    await expect(
      signPdf(await makePdf(1), new Uint8Array(TINY_PNG), { page: 1, corner: 'top-left', widthPt: 1000 }),
    ).rejects.toThrow('too large');
  });

  it('rejects a zero width', async () => {
    await expect(
      signPdf(await makePdf(1), new Uint8Array(TINY_PNG), { page: 1, corner: 'top-left', widthPt: 0 }),
    ).rejects.toThrow('positive');
  });
});

describe('signPdfAt', () => {
  it('keeps the page count and places the signature inside the page', async () => {
    const { signPdfAt } = await import('../src/lib/pdf/sign-pdf');
    const out = await signPdfAt(await makePdf(2), new Uint8Array(TINY_PNG), {
      page: 2,
      xPt: 100,
      topPt: 200,
      widthPt: 150,
    });
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(2);
  });

  it('rejects a signature placed off the page', async () => {
    const { signPdfAt } = await import('../src/lib/pdf/sign-pdf');
    await expect(
      signPdfAt(await makePdf(1), new Uint8Array(TINY_PNG), { page: 1, xPt: 600, topPt: 10, widthPt: 150 }),
    ).rejects.toThrow('too large');
  });

  it('rejects a rotated page', async () => {
    const { signPdfAt } = await import('../src/lib/pdf/sign-pdf');
    const doc = await PDFDocument.create();
    doc.addPage([612, 792]).setRotation({ type: 'degrees', angle: 90 } as never);
    await expect(
      signPdfAt(await doc.save(), new Uint8Array(TINY_PNG), { page: 1, xPt: 10, topPt: 10, widthPt: 50 }),
    ).rejects.toThrow('Rotated');
  });
});
