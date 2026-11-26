import { describe, expect, it } from 'vitest';
import { CROWN_FACTOR, LM, computeCrop, measureFace, targetHeadRatio, type Pt } from '../src/lib/photo/geometry';

/** Build 478 neutral landmarks, then place the points we use. Image is 1000 x 1000 px. */
function faceLandmarks(opts: { chinY: number; browY: number; cx: number; roll?: number }): Pt[] {
  const lm: Pt[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  const eyeY = (opts.browY + opts.chinY) / 2;
  const iod = 0.2;
  const tilt = (opts.roll ?? 0) * (Math.PI / 180);
  const dx = Math.cos(tilt) * iod;
  const dy = Math.sin(tilt) * iod;
  lm[LM.RIGHT_EYE_OUTER] = { x: opts.cx - dx / 2, y: eyeY - dy / 2 };
  lm[LM.LEFT_EYE_OUTER] = { x: opts.cx + dx / 2, y: eyeY + dy / 2 };
  lm[LM.NOSE_TIP] = { x: opts.cx, y: eyeY + 0.1 };
  lm[LM.CHIN] = { x: opts.cx, y: opts.chinY };
  lm[LM.BROW_TOP] = { x: opts.cx, y: opts.browY };
  return lm;
}

describe('measureFace', () => {
  it('estimates head height from chin-to-brow scaled by CROWN_FACTOR', () => {
    const lm = faceLandmarks({ chinY: 0.8, browY: 0.5, cx: 0.5 });
    const m = measureFace(lm, 1000, 1000);
    expect(m.chinY).toBeCloseTo(800);
    expect(m.headHeightPx).toBeCloseTo(300 * CROWN_FACTOR);
    expect(m.headHeightRatio).toBeCloseTo((300 * CROWN_FACTOR) / 1000);
  });

  it('reports roll in degrees and ~0 yaw for a centred, level face', () => {
    const m = measureFace(faceLandmarks({ chinY: 0.8, browY: 0.5, cx: 0.5 }), 1000, 1000);
    expect(m.rollDeg).toBeCloseTo(0, 5);
    expect(m.yawOffset).toBeCloseTo(0, 5);
  });

  it('detects a tilted head', () => {
    const m = measureFace(faceLandmarks({ chinY: 0.8, browY: 0.5, cx: 0.5, roll: 5 }), 1000, 1000);
    expect(m.rollDeg).toBeCloseTo(5, 1);
  });

  it('throws when landmarks are missing', () => {
    expect(() => measureFace([], 100, 100)).toThrow();
  });
});

describe('computeCrop', () => {
  const m = measureFace(faceLandmarks({ chinY: 0.8, browY: 0.5, cx: 0.4 }), 1000, 1000);

  it('hits the middle of the required head-height range', () => {
    const crop = computeCrop(m, { aspect: 35 / 45, headHeightRatioMin: 0.7, headHeightRatioMax: 0.8 });
    expect(crop.resultingHeadRatio).toBeCloseTo(0.75, 6);
  });

  it('keeps the requested aspect ratio', () => {
    const crop = computeCrop(m, { aspect: 35 / 45, headHeightRatioMin: 0.7, headHeightRatioMax: 0.8 });
    expect(crop.w / crop.h).toBeCloseTo(35 / 45, 6);
  });

  it('centres the crop horizontally on the face', () => {
    const crop = computeCrop(m, { aspect: 1, headHeightRatioMin: 0.5, headHeightRatioMax: 0.7 });
    expect(crop.x + crop.w / 2).toBeCloseTo(m.faceCenterX, 6);
  });

  it('centres the head vertically in the crop', () => {
    const crop = computeCrop(m, { aspect: 1, headHeightRatioMin: 0.5, headHeightRatioMax: 0.7 });
    const headTop = m.crownY - crop.y;
    const headBottom = m.chinY - crop.y;
    expect(headTop).toBeCloseTo(crop.h - headBottom, 6);
  });

  it('keeps head size when the requirement has no ratio range', () => {
    const crop = computeCrop(m, { aspect: 1, headHeightRatioMin: null, headHeightRatioMax: null });
    expect(crop.resultingHeadRatio).toBeCloseTo(m.headHeightRatio, 6);
  });

  it('rejects a non-positive aspect', () => {
    expect(() => computeCrop(m, { aspect: 0, headHeightRatioMin: 0.5, headHeightRatioMax: 0.7 })).toThrow();
  });
});

describe('targetHeadRatio', () => {
  it('returns the midpoint or null', () => {
    expect(targetHeadRatio(0.5, 0.7)).toBeCloseTo(0.6);
    expect(targetHeadRatio(null, 0.7)).toBeNull();
  });
});
