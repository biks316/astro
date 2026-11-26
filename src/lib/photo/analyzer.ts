/**
 * MediaPipe analysis of a photo. It runs in the photo worker when the browser allows it, and on the
 * main thread as a fallback (see src/workers/photo.client.ts). Nothing here sends data over the
 * network: the WASM runtime and the model files are served from this site's own /public folder.
 */
import { FaceDetector, FaceLandmarker, FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';
import { measureFace, type FaceMetrics, type Pt } from './geometry';
import {
  backgroundStats,
  laplacianVariance,
  meanLuma,
  shadowImbalance,
  stdLuma,
  toGray,
  type BackgroundStats,
} from './quality';

export interface PhotoAnalysis {
  width: number;
  height: number;
  faceCount: number;
  metrics: FaceMetrics | null;
  blendshapes: Record<string, number> | null;
  meanLuma: number;
  stdLuma: number;
  laplacianVar: number;
  shadowImbalance: number;
  background: BackgroundStats | null;
  /** Per-pixel person confidence 0..1 (soft alpha), length width*height. Null if segmentation failed. */
  personProb: Float32Array | null;
}

let detector: FaceDetector | null = null;
let landmarker: FaceLandmarker | null = null;
let segmenter: ImageSegmenter | null = null;
let ready: Promise<void> | null = null;

export function initPhotoModels(): Promise<void> {
  ready ??= (async () => {
    // CPU delegate on purpose: the GPU delegate needs a WebGL context, which some browsers do not
    // provide inside a worker. These models are small.
    const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
    detector = await FaceDetector.createFromOptions(vision, {
      baseOptions: { modelAssetPath: '/models/blaze_face_short_range.tflite', delegate: 'CPU' },
      runningMode: 'IMAGE',
    });
    landmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: '/models/face_landmarker.task', delegate: 'CPU' },
      runningMode: 'IMAGE',
      numFaces: 1,
      outputFaceBlendshapes: true,
    });
    segmenter = await ImageSegmenter.createFromOptions(vision, {
      baseOptions: { modelAssetPath: '/models/selfie_segmenter.tflite', delegate: 'CPU' },
      runningMode: 'IMAGE',
      // Confidence masks give soft edges; index 1 is the person class for the selfie model.
      outputCategoryMask: false,
      outputConfidenceMasks: true,
    });
  })();
  return ready;
}

export async function analyzePhoto(bitmap: ImageBitmap): Promise<PhotoAnalysis> {
  await initPhotoModels();
  const w = bitmap.width;
  const h = bitmap.height;

  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('OffscreenCanvas 2D context unavailable');
  ctx.drawImage(bitmap, 0, 0);
  // Pass MediaPipe plain pixels, not the ImageBitmap. An ImageBitmap makes MediaPipe use its WebGL
  // image path, and some browsers cannot create a WebGL context inside a worker at all.
  const img = ctx.getImageData(0, 0, w, h);
  const rgba = img.data;
  const gray = toGray(rgba, w * h);

  const faceCount = detector!.detect(img).detections.length;

  // Segmentation first: the head top is measured from the person mask.
  let personProb: Float32Array | null = null;
  let background: BackgroundStats | null = null;
  const seg = segmenter!.segment(img);
  const conf = seg.confidenceMasks;
  if (conf && conf.length >= 2 && conf[1].width === w && conf[1].height === h) {
    personProb = conf[1].getAsFloat32Array().slice();
  }
  conf?.forEach((m) => m.close());
  seg.close();

  let metrics: FaceMetrics | null = null;
  let blendshapes: Record<string, number> | null = null;
  let shadow = 0;
  if (faceCount === 1) {
    const lr = landmarker!.detect(img);
    const face = lr.faceLandmarks[0];
    if (face) {
      const pts: Pt[] = face.map((p) => ({ x: p.x, y: p.y }));
      metrics = measureFace(pts, w, h, personProb ?? undefined);
      const cats = lr.faceBlendshapes?.[0]?.categories ?? [];
      blendshapes = Object.fromEntries(cats.map((c) => [c.categoryName, c.score]));
      const xs = pts.map((p) => p.x * w);
      const ys = pts.map((p) => p.y * h);
      shadow = shadowImbalance(gray, w, {
        x0: Math.max(0, Math.floor(Math.min(...xs))),
        y0: Math.max(0, Math.floor(Math.min(...ys))),
        x1: Math.min(w, Math.ceil(Math.max(...xs))),
        y1: Math.min(h, Math.ceil(Math.max(...ys))),
      });
    }
  }

  if (personProb) {
    const hard = new Uint8Array(w * h);
    for (let i = 0; i < hard.length; i++) hard[i] = personProb[i] >= 0.5 ? 1 : 0;
    background = backgroundStats(rgba, hard, w, h);
  }

  return {
    width: w,
    height: h,
    faceCount,
    metrics,
    blendshapes,
    meanLuma: meanLuma(gray),
    stdLuma: stdLuma(gray),
    laplacianVar: laplacianVariance(gray, w, h),
    shadowImbalance: shadow,
    background,
    personProb,
  };
}
