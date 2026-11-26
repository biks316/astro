import { describe, expect, it } from 'vitest';
import { evaluateChecks, summarise, type AnalysisInput } from '../src/lib/photo/checks';
import type { FaceMetrics } from '../src/lib/photo/geometry';

const goodMetrics: FaceMetrics = {
  imgW: 1000, imgH: 1000, crownSource: 'mask', crownY: 100, chinY: 800, headHeightPx: 700, headHeightRatio: 0.7,
  faceCenterX: 500, faceCenterY: 450, rollDeg: 0.5, yawOffset: 0.02,
};

const good: AnalysisInput = {
  faceCount: 1,
  metrics: goodMetrics,
  blendshapes: { eyeBlinkLeft: 0.05, eyeBlinkRight: 0.04, jawOpen: 0.02, mouthSmileLeft: 0.1, mouthSmileRight: 0.1 },
  meanLuma: 160,
  stdLuma: 60,
  laplacianVar: 300,
  shadowImbalance: 0.05,
  background: { pixels: 5000, meanR: 240, meanG: 240, meanB: 240, stdLuma: 5 },
};
const req = { headHeightRatioMin: 0.6, headHeightRatioMax: 0.8 };
const byId = (r: ReturnType<typeof evaluateChecks>, id: string) => r.find((c) => c.id === id)!;

describe('evaluateChecks', () => {
  it('passes a good photo', () => {
    const r = evaluateChecks(good, req);
    expect(summarise(r).verdict).toBe('looks-ok');
  });

  it('fails when no face is found', () => {
    const r = evaluateChecks({ ...good, faceCount: 0, metrics: null, blendshapes: null }, req);
    expect(byId(r, 'face-count').status).toBe('fail');
    expect(summarise(r).verdict).toBe('blocked');
  });

  it('fails when two faces are found', () => {
    expect(byId(evaluateChecks({ ...good, faceCount: 2 }, req), 'face-count').status).toBe('fail');
  });

  it('fails closed eyes and warns on open mouth', () => {
    const r = evaluateChecks({ ...good, blendshapes: { ...good.blendshapes!, eyeBlinkLeft: 0.9, jawOpen: 0.5 } }, req);
    expect(byId(r, 'eyes-open').status).toBe('fail');
    expect(byId(r, 'mouth-closed').status).toBe('warn');
  });

  it('warns for head size just outside the range and fails far outside', () => {
    const slightly = evaluateChecks({ ...good, metrics: { ...goodMetrics, headHeightRatio: 0.83 } }, req);
    expect(byId(slightly, 'head-size').status).toBe('warn');
    const far = evaluateChecks({ ...good, metrics: { ...goodMetrics, headHeightRatio: 0.3 } }, req);
    expect(byId(far, 'head-size').status).toBe('fail');
  });

  it('marks head size as info while the requirement is pending', () => {
    const r = evaluateChecks(good, { headHeightRatioMin: null, headHeightRatioMax: null });
    expect(byId(r, 'head-size').status).toBe('info');
  });

  it('flags tilt and turned face', () => {
    const r = evaluateChecks({ ...good, metrics: { ...goodMetrics, rollDeg: 7, yawOffset: 0.4 } }, req);
    expect(byId(r, 'tilt').status).toBe('fail');
    expect(byId(r, 'facing').status).toBe('fail');
  });

  it('flags dark, blurry and busy-background photos', () => {
    const r = evaluateChecks(
      { ...good, meanLuma: 40, laplacianVar: 5, background: { pixels: 5000, meanR: 0, meanG: 0, meanB: 0, stdLuma: 60 } },
      req,
    );
    expect(byId(r, 'brightness').status).toBe('fail');
    expect(byId(r, 'sharpness').status).toBe('fail');
    expect(byId(r, 'background-uniform').status).toBe('fail');
  });

  it('never returns a verdict that claims acceptance', () => {
    const verdicts = new Set(['blocked', 'review', 'looks-ok']);
    expect(verdicts.has(summarise(evaluateChecks(good, req)).verdict)).toBe(true);
    // The only success label is "looks-ok"; the UI must word it as "no problems detected".
  });
});

describe('estimated head size', () => {
  it('is reported as a warning with the word estimated, never a failure', () => {
    const far = evaluateChecks({ ...good, metrics: { ...goodMetrics, crownSource: 'estimated', headHeightRatio: 0.3 } }, req);
    const head = byId(far, 'head-size');
    expect(head.status).toBe('warn');
    expect(head.advice).toContain('estimated');
  });
});
