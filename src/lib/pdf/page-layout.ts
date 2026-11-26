/** Page sizes and image placement for images-to-PDF. Units: PDF points (1/72 inch). Pure. */

export type PageSize = 'A4' | 'Letter' | 'fit';

export const PAGE_PT: Record<Exclude<PageSize, 'fit'>, { w: number; h: number }> = {
  A4: { w: 595.28, h: 841.89 },
  Letter: { w: 612, h: 792 },
};

export interface ImagePlacement {
  pageW: number;
  pageH: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Places an image on a page. Fixed sizes fit the image inside the page margins, centred.
 * 'fit' makes the page exactly the image size (capped to a 2000 pt side to keep files small).
 */
export function placeImage(imgW: number, imgH: number, size: PageSize, marginPt = 36): ImagePlacement {
  if (!(imgW > 0 && imgH > 0)) throw new Error('image size must be positive');
  if (size === 'fit') {
    const cap = Math.min(1, 2000 / Math.max(imgW, imgH));
    const pw = imgW * cap;
    const ph = imgH * cap;
    return { pageW: pw, pageH: ph, x: 0, y: 0, w: pw, h: ph };
  }
  const page = PAGE_PT[size];
  const availW = page.w - 2 * marginPt;
  const availH = page.h - 2 * marginPt;
  const s = Math.min(availW / imgW, availH / imgH);
  const w = imgW * s;
  const h = imgH * s;
  return { pageW: page.w, pageH: page.h, x: (page.w - w) / 2, y: (page.h - h) / 2, w, h };
}
