/// <reference lib="webworker" />
/**
 * Runs the photo analysis off the main thread when the browser supports it. The analysis itself is
 * in src/lib/photo/analyzer.ts; photo.client.ts falls back to the main thread if this worker fails.
 */
import * as Comlink from 'comlink';
import { analyzePhoto, initPhotoModels, type PhotoAnalysis } from '../lib/photo/analyzer';

export type { PhotoAnalysis };

const api = {
  init: initPhotoModels,
  analyze: analyzePhoto,
};
export type PhotoWorkerApi = typeof api;
Comlink.expose(api);
