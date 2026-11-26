/**
 * Turns raw analysis numbers into plain-language ✅ / ⚠️ / ❌ results.
 * Pure: no DOM, no MediaPipe. Thresholds are heuristics and are named constants below.
 * Nothing here guarantees acceptance by any authority.
 */
import type { FaceMetrics } from './geometry';
import type { BackgroundStats } from './quality';

export type CheckStatus = 'pass' | 'warn' | 'fail' | 'info';

export interface CheckResult {
  id: string;
  label: string;
  status: CheckStatus;
  advice: string;
}

export interface AnalysisInput {
  faceCount: number;
  metrics: FaceMetrics | null;
  /** MediaPipe blendshape scores (0..1) keyed by category name, e.g. eyeBlinkLeft. */
  blendshapes: Record<string, number> | null;
  meanLuma: number;
  stdLuma: number;
  laplacianVar: number;
  shadowImbalance: number;
  background: BackgroundStats | null;
}

export interface RequirementForChecks {
  headHeightRatioMin: number | null;
  headHeightRatioMax: number | null;
}

export const THRESHOLDS = {
  brightness: { okMin: 90, okMax: 230, warnMin: 70, warnMax: 250 },
  contrastStd: { ok: 40, warn: 25 },
  blurLapVar: { ok: 100, warn: 40 },
  shadow: { ok: 0.12, warn: 0.25 },
  bgUniformStd: { ok: 20, warn: 35 },
  eyeClosed: { ok: 0.3, warn: 0.6 },
  mouthOpen: { ok: 0.15 },
  smile: { ok: 0.5 },
  rollDeg: { ok: 2, warn: 5 },
  yaw: { ok: 0.12, warn: 0.25 },
  headTolerance: 0.05, // a ratio within 5% outside the range is a warning, not a failure
} as const;

/** Higher-is-better (lowerIsBetter=false) or lower-is-better (true) banding. */
function band(value: number, ok: number, warn: number, lowerIsBetter: boolean): CheckStatus {
  if (lowerIsBetter) {
    const a = Math.abs(value);
    if (a <= ok) return 'pass';
    if (a <= warn) return 'warn';
    return 'fail';
  }
  if (value >= ok) return 'pass';
  if (value >= warn) return 'warn';
  return 'fail';
}

export function evaluateChecks(input: AnalysisInput, req: RequirementForChecks): CheckResult[] {
  const out: CheckResult[] = [];

  if (input.faceCount === 0) {
    out.push({ id: 'face-count', label: 'One face detected', status: 'fail', advice: 'No face found. Use a photo where your full face is visible and well lit.' });
  } else if (input.faceCount > 1) {
    out.push({ id: 'face-count', label: 'One face detected', status: 'fail', advice: `${input.faceCount} faces found. Only one person may be in the photo.` });
  } else {
    out.push({ id: 'face-count', label: 'One face detected', status: 'pass', advice: 'Exactly one face found.' });
  }

  const m = input.metrics;
  if (m) {
    const min = req.headHeightRatioMin;
    const max = req.headHeightRatioMax;
    if (min === null || max === null) {
      out.push({ id: 'head-size', label: 'Head size', status: 'info', advice: 'Head-size rule is still pending verification. Confirm framing on the official site.' });
    } else {
      const r = m.headHeightRatio;
      let status: CheckStatus;
      if (r >= min && r <= max) status = 'pass';
      else if (r >= min * (1 - THRESHOLDS.headTolerance) && r <= max * (1 + THRESHOLDS.headTolerance)) status = 'warn';
      else status = 'fail';
      let advice =
        status === 'pass'
          ? 'Head size is in the required range. The tool frames it automatically.'
          : `Head is about ${(r * 100).toFixed(0)}% of the photo height; required ${(min * 100).toFixed(0)}–${(max * 100).toFixed(0)}%. The automatic crop corrects this.`;
      // An estimated crown is never a hard failure: the estimate may be wrong, so the user is asked to check.
      if (m.crownSource === 'estimated') {
        status = 'warn';
        advice = `⚠️ estimated: the top of the head could not be measured from the segmentation, so head size is an estimate (about ${(r * 100).toFixed(0)}% of the photo height). Check the framing in the result.`;
      }
      out.push({ id: 'head-size', label: 'Head size', status, advice });
    }

    const absRoll = Math.abs(m.rollDeg);
    out.push({
      id: 'tilt',
      label: 'Head straight (not tilted)',
      status: band(absRoll, THRESHOLDS.rollDeg.ok, THRESHOLDS.rollDeg.warn, true),
      advice: absRoll <= THRESHOLDS.rollDeg.ok ? 'Head is level.' : 'Head is tilted. Hold the phone level and keep your head upright.',
    });

    const absYaw = Math.abs(m.yawOffset);
    out.push({
      id: 'facing',
      label: 'Facing the camera',
      status: band(absYaw, THRESHOLDS.yaw.ok, THRESHOLDS.yaw.warn, true),
      advice: absYaw <= THRESHOLDS.yaw.ok ? 'Face is centred.' : 'Face is turned. Look straight into the camera.',
    });
  }

  const bs = input.blendshapes;
  if (bs) {
    const blink = Math.max(bs.eyeBlinkLeft ?? 0, bs.eyeBlinkRight ?? 0);
    out.push({
      id: 'eyes-open',
      label: 'Eyes open',
      status: blink <= THRESHOLDS.eyeClosed.ok ? 'pass' : blink <= THRESHOLDS.eyeClosed.warn ? 'warn' : 'fail',
      advice: blink <= THRESHOLDS.eyeClosed.ok ? 'Eyes look open.' : 'Eyes look closed or partly closed. Retake with eyes open.',
    });
    const jaw = bs.jawOpen ?? 0;
    out.push({
      id: 'mouth-closed',
      label: 'Mouth closed / neutral',
      status: jaw <= THRESHOLDS.mouthOpen.ok ? 'pass' : 'warn',
      advice: jaw <= THRESHOLDS.mouthOpen.ok ? 'Mouth looks closed.' : 'Mouth looks open. Most official photos need a closed or neutral mouth.',
    });
    const smile = Math.max(bs.mouthSmileLeft ?? 0, bs.mouthSmileRight ?? 0);
    out.push({
      id: 'expression',
      label: 'Neutral expression',
      status: smile <= THRESHOLDS.smile.ok ? 'pass' : 'warn',
      advice: smile <= THRESHOLDS.smile.ok ? 'Expression looks neutral.' : 'Smile detected. Many official photos require a neutral expression; check the rules.',
    });
  } else {
    out.push({ id: 'expression', label: 'Eyes, mouth and expression', status: 'info', advice: 'Could not read facial expression. Check manually.' });
  }

  const b = THRESHOLDS.brightness;
  const brightStatus: CheckStatus =
    input.meanLuma >= b.okMin && input.meanLuma <= b.okMax
      ? 'pass'
      : input.meanLuma >= b.warnMin && input.meanLuma <= b.warnMax
        ? 'warn'
        : 'fail';
  out.push({
    id: 'brightness',
    label: 'Brightness',
    status: brightStatus,
    advice:
      input.meanLuma < b.okMin
        ? 'Photo is too dark. Move to brighter, even light.'
        : input.meanLuma > b.okMax
          ? 'Photo is too bright or overexposed. Move away from direct light.'
          : 'Brightness looks good.',
  });
  out.push({
    id: 'contrast',
    label: 'Contrast',
    status: band(input.stdLuma, THRESHOLDS.contrastStd.ok, THRESHOLDS.contrastStd.warn, false),
    advice: input.stdLuma >= THRESHOLDS.contrastStd.ok ? 'Contrast looks good.' : 'Image looks flat or washed out. Use a clearer, higher-contrast shot.',
  });
  out.push({
    id: 'sharpness',
    label: 'Sharpness',
    status: band(input.laplacianVar, THRESHOLDS.blurLapVar.ok, THRESHOLDS.blurLapVar.warn, false),
    advice: input.laplacianVar >= THRESHOLDS.blurLapVar.ok ? 'Image is sharp.' : 'Image looks blurry. Hold still, or use the back camera in good light.',
  });
  out.push({
    id: 'shadows',
    label: 'No strong shadows on face',
    status: band(input.shadowImbalance, THRESHOLDS.shadow.ok, THRESHOLDS.shadow.warn, true),
    advice: input.shadowImbalance <= THRESHOLDS.shadow.ok ? 'Face is evenly lit.' : 'One side of the face is noticeably darker. Face a window or light source evenly.',
  });

  if (input.background && input.background.pixels > 0) {
    const bg = input.background;
    out.push({
      id: 'background-uniform',
      label: 'Plain background',
      status: band(bg.stdLuma, THRESHOLDS.bgUniformStd.ok, THRESHOLDS.bgUniformStd.warn, true),
      advice:
        bg.stdLuma <= THRESHOLDS.bgUniformStd.ok
          ? 'Background looks plain.'
          : 'Background is busy or uneven. Use “Replace background” or shoot against a plain wall.',
    });
  } else {
    out.push({ id: 'background-uniform', label: 'Plain background', status: 'info', advice: 'Background could not be measured. Check manually.' });
  }

  return out;
}

/** Overall verdict. Never says the photo will be accepted. */
export function summarise(results: CheckResult[]): { fails: number; warns: number; verdict: 'blocked' | 'review' | 'looks-ok' } {
  const fails = results.filter((r) => r.status === 'fail').length;
  const warns = results.filter((r) => r.status === 'warn').length;
  const verdict = fails > 0 ? 'blocked' : warns > 0 ? 'review' : 'looks-ok';
  return { fails, warns, verdict };
}
