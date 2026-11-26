import { PDFDocument } from 'pdf-lib';

/**
 * Wraps one signature image (JPEG or PNG) in a PDF. The page is exactly the image's pixel size, with
 * 1 pixel = 1 point, so the PDF has the same dimensions as the signature image.
 */
export async function buildSignaturePdf(image: Uint8Array, widthPx: number, heightPx: number): Promise<Uint8Array> {
  if (!(widthPx > 0 && heightPx > 0)) throw new Error('Signature size must be positive');

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([widthPx, heightPx]);
  const isPng = image[0] === 0x89 && image[1] === 0x50; // PNG signature
  const img = isPng ? await pdf.embedPng(image) : await pdf.embedJpg(image);
  page.drawImage(img, { x: 0, y: 0, width: widthPx, height: heightPx });
  return pdf.save();
}
