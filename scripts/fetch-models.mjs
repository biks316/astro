#!/usr/bin/env node
/**
 * Fetches the MediaPipe model files into public/models and copies the MediaPipe WASM runtime
 * and the pdf.js worker into public/. Run once after install, and again if the files are removed.
 * Existing files are skipped. Models are downloaded from Google's public MediaPipe storage.
 */
import { copyFile, mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const BASE = 'https://storage.googleapis.com/mediapipe-models';
const MODELS = [
  {
    file: 'blaze_face_short_range.tflite',
    url: `${BASE}/face_detector/blaze_face_short_range/float16/latest/blaze_face_short_range.tflite`,
  },
  {
    file: 'face_landmarker.task',
    url: `${BASE}/face_landmarker/face_landmarker/float16/latest/face_landmarker.task`,
  },
  {
    file: 'selfie_segmenter.tflite',
    url: `${BASE}/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite`,
  },
];

const MIN_BYTES = 10_000; // a model is never this small; guards against saving an error page

async function download(url, dest) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < MIN_BYTES) throw new Error(`Downloaded file is too small (${buf.length} bytes): ${url}`);
  await writeFile(dest, buf);
}

async function main() {
  const modelsDir = join(root, 'public/models');
  await mkdir(modelsDir, { recursive: true });
  for (const m of MODELS) {
    const dest = join(modelsDir, m.file);
    if (existsSync(dest) && (await stat(dest)).size >= MIN_BYTES) {
      console.log(`skip   ${m.file} (already present)`);
      continue;
    }
    console.log(`fetch  ${m.file}`);
    await download(m.url, dest);
  }

  // MediaPipe WASM runtime, copied from the installed package so the version always matches.
  const wasmSrc = join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
  const wasmDst = join(root, 'public/mediapipe/wasm');
  await mkdir(wasmDst, { recursive: true });
  for (const f of await readdir(wasmSrc)) {
    await copyFile(join(wasmSrc, f), join(wasmDst, f));
  }
  console.log(`copy   MediaPipe WASM (${(await readdir(wasmDst)).length} files) -> public/mediapipe/wasm`);

  // pdf.js worker, also from the installed package.
  await mkdir(join(root, 'public/pdfjs'), { recursive: true });
  await copyFile(join(root, 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs'), join(root, 'public/pdfjs/pdf.worker.min.mjs'));
  console.log('copy   pdf.js worker -> public/pdfjs');
  console.log('done.');
}

main().catch((err) => {
  console.error(`fetch-models failed: ${err.message}`);
  process.exit(1);
});
