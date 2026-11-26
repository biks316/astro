/** Output size rules. Pure. */
export interface OutputSizeSpec {
  width_mm: number | null;
  height_mm: number | null;
  size_in?: { width_in: number; height_in: number } | null;
  dpi_print: number | null;
  width_px?: number | null;
  height_px?: number | null;
}

export interface OutputPixels {
  w: number;
  h: number;
  /** Set when no official DPI or pixel size was given and we assumed one. Always shown to the user. */
  assumedDpi: number | null;
}

export const DEFAULT_ASSUMED_DPI = 300;

/** Physical size in mm, preferring inches when given. Null while unverified. */
export function physicalMm(o: OutputSizeSpec): { w: number; h: number } | null {
  if (o.size_in) return { w: o.size_in.width_in * 25.4, h: o.size_in.height_in * 25.4 };
  if (o.width_mm !== null && o.height_mm !== null) return { w: o.width_mm, h: o.height_mm };
  return null;
}

export function outputPixels(o: OutputSizeSpec): OutputPixels | null {
  if (o.width_px && o.height_px) return { w: o.width_px, h: o.height_px, assumedDpi: null };
  const mm = physicalMm(o);
  if (!mm) return null;
  const dpi = o.dpi_print ?? DEFAULT_ASSUMED_DPI;
  // Inches are exact (2 in x 300 DPI = 600 px); mm are converted.
  const wIn = o.size_in ? o.size_in.width_in : mm.w / 25.4;
  const hIn = o.size_in ? o.size_in.height_in : mm.h / 25.4;
  return {
    w: Math.round(wIn * dpi),
    h: Math.round(hIn * dpi),
    assumedDpi: o.dpi_print ? null : DEFAULT_ASSUMED_DPI,
  };
}
