import * as Comlink from 'comlink';
import type { PhotoWorkerApi } from './photo.worker';

let remote: Comlink.Remote<PhotoWorkerApi> | null = null;

/** Lazily starts the worker and loads the models the first time it is needed. */
export async function getPhotoWorker(): Promise<Comlink.Remote<PhotoWorkerApi>> {
  if (!remote) {
    // Classic worker on purpose. MediaPipe's WASM loader (vision_wasm_internal.js) decides how to load
    // its glue code by checking for importScripts(). In a classic worker that exists and the glue
    // script runs, which sets the global ModuleFactory. In a module worker importScripts is undefined,
    // so the loader takes the dynamic-import path and the factory is never set, which fails with
    // "ModuleFactory not set". Do not change this to { type: 'module' } without re-testing.
    const worker = new Worker(new URL('./photo.worker.ts', import.meta.url));
    remote = Comlink.wrap<PhotoWorkerApi>(worker);
  }
  await remote.init();
  return remote;
}
