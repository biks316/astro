// @ts-check
import { createRequire } from 'node:module';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

const PHOTO_WORKER_DEV_URL = '/__photo-worker.js';

/**
 * The photo worker must be a classic worker (see src/workers/photo.client.ts). Vite's dev server
 * serves classic workers without bundling them, so their `import` statements fail in the browser.
 * This dev-only middleware bundles the worker as an IIFE on each request. Production builds already
 * do this, so the page uses the normal worker URL there.
 */
function photoWorkerDevBundle() {
  return {
    name: 'photo-worker-dev-bundle',
    apply: 'serve',
    /** @param {any} server */
    configureServer(server) {
      server.middlewares.use(PHOTO_WORKER_DEV_URL, async (/** @type {any} */ _req, /** @type {any} */ res, /** @type {any} */ next) => {
        try {
          // Vite is a dependency of Astro, not of this project, so resolve it from Astro's install.
          const require = createRequire(new URL(import.meta.resolve('astro')).pathname);
          const vite = await import(require.resolve('vite'));
          const out = await vite.build({
            root: server.config.root,
            configFile: false,
            logLevel: 'silent',
            build: {
              write: false,
              minify: false,
              emptyOutDir: false,
              lib: {
                entry: new URL('./src/workers/photo.worker.ts', import.meta.url).pathname,
                formats: ['iife'],
                name: 'PhotoWorker',
                fileName: 'photo-worker',
              },
            },
          });
          const chunk = [out].flat()[0].output.find((/** @type {any} */ o) => o.type === 'chunk');
          res.setHeader('Content-Type', 'application/javascript');
          res.setHeader('Cache-Control', 'no-store');
          res.end(chunk.code);
        } catch (err) {
          next(err);
        }
      });
    },
  };
}

// https://astro.build/config
export default defineConfig({
  output: 'static',
  // TODO: replace with the real production domain before launch (used for canonical URLs / sitemap).
  site: 'https://example.com',
  integrations: [react()],
  vite: {
    plugins: [tailwindcss(), photoWorkerDevBundle()],
  },
});
