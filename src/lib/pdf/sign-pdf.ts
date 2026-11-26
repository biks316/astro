import { PDFDocument } from 'pdf-lib';

export type Corner = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

export interface SignOptions {
  /** 1-based page number. */
  page: number;
  corner: Corner;
  /** Width of the signature on the page, in PDF points (1/72 inch). Height keeps the image's shape. */
  widthPt: number;
  /** Distance from the page edges, in points. */
  marginPt?: number;
}

export interface SignAtOptions {
  /** 1-based page number. */
  page: number;
  /** Left edge in points, measured from the page's left side. */
  xPt: number;
  /** Top edge in points, measured from the page's top side. */
  topPt: number;
  /** Width in points. Height keeps the image's shape. */
  widthPt: number;
}

/** Returns the number of pages in a PDF. Throws if the file is not a readable PDF. */
export async function pdfPageCount(pdfBytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(pdfBytes);
  return doc.getPageCount();
}

/**
 * Places a signature image (PNG or JPEG) on one page of an existing PDF, at a corner, and returns the
 * new PDF. Other pages and the rest of the document are kept as they are.
 */
export async function signPdf(pdfBytes: Uint8Array, image: Uint8Array, opts: SignOptions): Promise<Uint8Array> {
  if (!(opts.widthPt > 0)) throw new Error('Signature width must be positive');
  const marginPt = opts.marginPt ?? 36;
  const doc = await PDFDocument.load(pdfBytes);
  const page = pageOf(doc, opts.page);
  const { width: pageW, height: pageH } = page.getSize();
  const img = await embedImage(doc, image);
  const height = (opts.widthPt * img.height) / img.width;
  const x = opts.corner.endsWith('right') ? pageW - marginPt - opts.widthPt : marginPt;
  const y = opts.corner.startsWith('bottom') ? marginPt : pageH - marginPt - height;
  drawOn(page, img, x, y, opts.widthPt, height, pageW, pageH);
  return doc.save();
}

/**
 * Places a signature at an exact position. The position comes from the on-screen preview, measured in
 * points from the top-left of the page. Pages with a rotation are rejected because the position would
 * be wrong.
 */
export async function signPdfAt(pdfBytes: Uint8Array, image: Uint8Array, opts: SignAtOptions): Promise<Uint8Array> {
  if (!(opts.widthPt > 0)) throw new Error('Signature width must be positive');
  const doc = await PDFDocument.load(pdfBytes);
  const page = pageOf(doc, opts.page);
  if (page.getRotation().angle !== 0) throw new Error('Rotated pages cannot be signed yet');
  const { width: pageW, height: pageH } = page.getSize();
  const img = await embedImage(doc, image);
  const height = (opts.widthPt * img.height) / img.width;
  const x = opts.xPt;
  const y = pageH - opts.topPt - height; // PDF origin is the bottom-left corner
  drawOn(page, img, x, y, opts.widthPt, height, pageW, pageH);
  return doc.save();
}

function pageOf(doc: PDFDocument, pageNumber: number) {
  const pages = doc.getPages();
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pages.length) {
    throw new Error(`Page must be between 1 and ${pages.length}`);
  }
  return pages[pageNumber - 1];
}

async function embedImage(doc: PDFDocument, image: Uint8Array) {
  const isPng = image[0] === 0x89 && image[1] === 0x50; // PNG signature
  return isPng ? doc.embedPng(image) : doc.embedJpg(image);
}

function drawOn(
  page: ReturnType<PDFDocument['getPage']>,
  img: Awaited<ReturnType<PDFDocument['embedPng']>>,
  x: number,
  y: number,
  width: number,
  height: number,
  pageW: number,
  pageH: number,
) {
  if (x < 0 || y < 0 || x + width > pageW || y + height > pageH) {
    throw new Error('The signature is too large for this page');
  }
  page.drawImage(img, { x, y, width, height });
}
