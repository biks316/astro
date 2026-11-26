import * as Comlink from 'comlink';
import type { PhotoWorkerApi } from './photo.worker';
import type { PhotoAnalysis } from '../lib/photo/analyzer';

let remote: Comlink.Remote<PhotoWorkerApi> | null = null;
let workerFailed = false;

/** Lazily starts the worker and loads the models the first time it is needed. */
async function getPhotoWorker(): Promise<Comlink.Remote<PhotoWorkerApi>> {
  if (!remote) {
    // Classic worker on purpose. MediaPipe's WASM loader (vision_wasm_internal.js) decides how to load
    // its glue code by checking for importScripts(). In a classic worker that exists and the glue
    // script runs, which sets the global ModuleFactory. In a module worker importScripts is undefined,
    // so the loader takes the dynamic-import path and the factory is never set, which fails with
    // "ModuleFactory not set". Do not change this to { type: 'module' } without re-testing.
    // In dev, astro.config.mjs serves the same worker as a bundled classic script at this URL.
    const url = import.meta.env.DEV ? '/__photo-worker.js' : new URL('./photo.worker.ts', import.meta.url);
    const worker = new Worker(url);
    // A script that fails to load or crashes never answers, so turn that into a rejection.
    const crashed = new Promise<never>((_, reject) => {
      worker.addEventListener('error', (e) => reject(e));
    });
    crashed.catch(() => {});
    remote = Comlink.wrap<PhotoWorkerApi>(worker);
    await Promise.race([remote.init(), crashed]);
    return remote;
  }
  await remote.init();
  return remote;
}

/**
 * Analyses a photo. Uses the worker when it works. Some browsers cannot create WebGL inside a worker
 * (MediaPipe then crashes there), so on any worker failure this runs the same analysis on the main
 * thread instead, where WebGL is normally available.
 */
export async function analyzePhoto(bitmap: ImageBitmap): Promise<PhotoAnalysis> {
  if (!workerFailed) {
    try {
      const worker = await getPhotoWorker();
      const copy = await createImageBitmap(bitmap);
      return await worker.analyze(Comlink.transfer(copy, [copy]));
    } catch (err) {
      console.warn('Photo worker failed; running the analysis on the main thread.', err);
      workerFailed = true;
      remote = null;
    }
  }
  const { analyzePhoto: analyzeOnMainThread } = await import('../lib/photo/analyzer');
  return analyzeOnMainThread(bitmap);
}
