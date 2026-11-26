import { PDFDocument } from 'pdf-lib';
import { SHEET_4X6_MM, layoutSheet } from './sheet-layout';

const MM_TO_PT = 72 / 25.4;

/** Builds a 4 x 6 inch PDF with as many copies of one JPEG (or PNG) as fit at the printed size. */
export async function buildSheetPdf(jpeg: Uint8Array, photoWmm: number, photoHmm: number): Promise<Uint8Array> {
  const placements = layoutSheet({ ...SHEET_4X6_MM, photoWmm, photoHmm });
  if (placements.length === 0) throw new Error('Photo is too large for a 4 x 6 sheet');

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([SHEET_4X6_MM.sheetWmm * MM_TO_PT, SHEET_4X6_MM.sheetHmm * MM_TO_PT]);
  const isPng = jpeg[0] === 0x89 && jpeg[1] === 0x50; // PNG signature
  const img = isPng ? await pdf.embedPng(jpeg) : await pdf.embedJpg(jpeg);
  for (const { xMm, yMm } of placements) {
    page.drawImage(img, {
      x: xMm * MM_TO_PT,
      // PDF origin is bottom-left; placements are top-left.
      y: (SHEET_4X6_MM.sheetHmm - yMm - photoHmm) * MM_TO_PT,
      width: photoWmm * MM_TO_PT,
      height: photoHmm * MM_TO_PT,
    });
  }
  return pdf.save();
}
