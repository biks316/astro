/**
 * Pure face-geometry and crop math. No DOM, no MediaPipe imports, so it is unit-testable.
 * Landmarks are MediaPipe Face Landmarker points, normalised to 0..1 of the image size.
 */

export interface Pt {
  x: number;
  y: number;
}

/** MediaPipe Face Mesh indices used here. */
export const LM = {
  CHIN: 152,
  BROW_TOP: 10, // top of forehead, close to hairline
  NOSE_TIP: 1,
  RIGHT_EYE_OUTER: 33,
  LEFT_EYE_OUTER: 263,
} as const;

/**
 * ESTIMATE: chin-to-crown height is approximated as 1.4 x (chin to forehead-top).
 * Real crown position varies with hairstyle; the result is shown to the user as an
 * estimate and the manual checklist asks them to confirm framing.
 */
export const CROWN_FACTOR = 1.4;

export interface FaceMetrics {
  imgW: number;
  imgH: number;
  /** 'mask' = top of the person in the segmentation mask; 'estimated' = CROWN_FACTOR fallback. */
  crownSource: 'mask' | 'estimated';
  crownY: number; // px
  chinY: number; // px
  headHeightPx: number;
  headHeightRatio: number; // headHeightPx / imgH
  faceCenterX: number; // px
  faceCenterY: number; // px, midpoint of crown and chin
  rollDeg: number; // + = right eye lower
  yawOffset: number; // nose offset from eye midline / inter-ocular distance; 0 = centred
}

/**
 * Finds the top of the head in the person mask. Searches a column band centred on the face,
 * above the brow landmark, and takes the highest person pixel. Returns null when the result is
 * not plausible: nothing found, hair cut off at the image edge, or a head that is implausibly
 * tall or short relative to the face.
 */
export function crownFromMask(
  person: ArrayLike<number>,
  imgW: number,
  faceCenterX: number,
  browY: number,
  chinY: number,
): number | null {
  const faceH = chinY - browY;
  if (!(faceH > 0)) return null;
  const halfBand = 0.45 * faceH * CROWN_FACTOR; // head width is roughly 0.75 x head height
  const x0 = Math.max(0, Math.floor(faceCenterX - halfBand));
  const x1 = Math.min(imgW - 1, Math.ceil(faceCenterX + halfBand));
  const yMax = Math.max(0, Math.floor(browY));

  let top = -1;
  outer: for (let y = 0; y <= yMax; y++) {
    for (let x = x0; x <= x1; x++) {
      if (person[y * imgW + x] >= 0.5) {
        top = y;
        break outer;
      }
    }
  }
  if (top < 0) return null;
  if (top <= 1) return null; // touches the image edge: hair may be cropped, so the mask is unreliable
  const headH = chinY - top;
  const ratio = headH / faceH;
  if (ratio < 1.1 || ratio > 1.9) return null;
  return top;
}

export function measureFace(lm: Pt[], imgW: number, imgH: number, person?: ArrayLike<number>): FaceMetrics {
  const chin = lm[LM.CHIN];
  const brow = lm[LM.BROW_TOP];
  const re = lm[LM.RIGHT_EYE_OUTER];
  const le = lm[LM.LEFT_EYE_OUTER];
  const nose = lm[LM.NOSE_TIP];
  if (!chin || !brow || !re || !le || !nose) {
    throw new Error('Face landmarks are incomplete');
  }

  const chinY = chin.y * imgH;
  const browY = brow.y * imgH;

  const dx = (le.x - re.x) * imgW;
  const dy = (le.y - re.y) * imgH;
  const iod = Math.hypot(dx, dy);
  const eyeMidX = ((re.x + le.x) / 2) * imgW;

  const maskCrown = person ? crownFromMask(person, imgW, eyeMidX, browY, chinY) : null;
  const crownSource: 'mask' | 'estimated' = maskCrown !== null ? 'mask' : 'estimated';
  const crownY = maskCrown ?? chinY - (chinY - browY) * CROWN_FACTOR;
  const headHeightPx = chinY - crownY;
  const yawOffset = iod > 0 ? (nose.x * imgW - eyeMidX) / iod : 0;

  return {
    imgW,
    imgH,
    crownSource,
    crownY,
    chinY,
    headHeightPx,
    headHeightRatio: headHeightPx / imgH,
    faceCenterX: eyeMidX,
    faceCenterY: (crownY + chinY) / 2,
    rollDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
    yawOffset,
  };
}

export interface CropSpec {
  /** output aspect = width_mm / height_mm */
  aspect: number;
  headHeightRatioMin: number | null;
  headHeightRatioMax: number | null;
}

export interface CropRect {
  /** Source-pixel rectangle. May extend outside the image; the renderer pads with the background colour. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Head-height ratio this crop produces (equals the target when one exists). */
  resultingHeadRatio: number;
}

/**
 * Compute the crop that makes the head hit the middle of the required ratio range,
 * centred horizontally on the face and vertically centred on the head.
 * If the requirement has no ratio range, the head size is left unchanged.
 */
export function computeCrop(m: FaceMetrics, spec: CropSpec): CropRect {
  if (!(spec.aspect > 0)) throw new Error('aspect must be positive');
  const headPx = m.headHeightPx;
  const hasRange = spec.headHeightRatioMin !== null && spec.headHeightRatioMax !== null;
  const target = hasRange ? (spec.headHeightRatioMin! + spec.headHeightRatioMax!) / 2 : m.headHeightRatio;
  if (!(target > 0)) throw new Error('target head ratio must be positive');

  const cropH = headPx / target;
  const cropW = cropH * spec.aspect;
  const spare = cropH - headPx;
  const y = m.crownY - spare / 2;
  const x = m.faceCenterX - cropW / 2;
  return { x, y, w: cropW, h: cropH, resultingHeadRatio: headPx / cropH };
}

/** Mid-point target ratio for a requirement, or null if none is defined. */
export function targetHeadRatio(min: number | null, max: number | null): number | null {
  return min !== null && max !== null ? (min + max) / 2 : null;
}
