/**
 * Pure layout for a printable sheet of passport photos (e.g. 4 x 6 in). Units: mm, origin top-left.
 */

export interface SheetSpec {
  sheetWmm: number;
  sheetHmm: number;
  photoWmm: number;
  photoHmm: number;
  gapMm?: number;
  marginMm?: number;
}

export interface Placement {
  xMm: number;
  yMm: number;
}

/** 4 x 6 inch sheet in millimetres. */
export const SHEET_4X6_MM = { sheetWmm: 101.6, sheetHmm: 152.4 } as const;

/** Places as many photos as fit, row by row, centred in the usable area. */
export function layoutSheet(spec: SheetSpec): Placement[] {
  const gap = spec.gapMm ?? 3;
  const margin = spec.marginMm ?? 4;
  const usableW = spec.sheetWmm - 2 * margin;
  const usableH = spec.sheetHmm - 2 * margin;
  if (spec.photoWmm <= 0 || spec.photoHmm <= 0) throw new Error('photo size must be positive');
  const cols = Math.floor((usableW + gap) / (spec.photoWmm + gap));
  const rows = Math.floor((usableH + gap) / (spec.photoHmm + gap));
  if (cols < 1 || rows < 1) return [];

  const gridW = cols * spec.photoWmm + (cols - 1) * gap;
  const gridH = rows * spec.photoHmm + (rows - 1) * gap;
  const x0 = (spec.sheetWmm - gridW) / 2;
  const y0 = (spec.sheetHmm - gridH) / 2;

  const out: Placement[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out.push({
        xMm: x0 + c * (spec.photoWmm + gap),
        yMm: y0 + r * (spec.photoHmm + gap),
      });
    }
  }
  return out;
}
