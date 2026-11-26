import { expect, test } from '@playwright/test';

/**
 * Heavy assets (MediaPipe WASM and models, the photo worker, pdf.js, pdf-lib, heic2any) must not be
 * requested until the user starts a tool. These checks record every request on page load.
 */
const HEAVY = /\/models\/|\/mediapipe\/|\/pdfjs\/|photo\.worker|heic2any|sheet-|pdf-lib|tasks-vision/i;

test('photo maker page loads no MediaPipe, model, pdf.js or HEIC code before the user picks a file', async ({ page }) => {
  const heavy: string[] = [];
  page.on('request', (r) => {
    if (HEAVY.test(r.url())) heavy.push(r.url());
  });
  await page.goto('/us/us-passport-photo/');
  await page.locator('astro-island:not([ssr])').first().waitFor({ state: 'attached', timeout: 30_000 });
  await page.waitForLoadState('networkidle');
  expect(heavy).toEqual([]);
});

test('compress PDF page loads no pdf.js before a PDF is chosen', async ({ page }) => {
  const heavy: string[] = [];
  page.on('request', (r) => {
    if (HEAVY.test(r.url())) heavy.push(r.url());
  });
  await page.goto('/tools/compress-pdf/');
  await page.locator('astro-island:not([ssr])').first().waitFor({ state: 'attached', timeout: 30_000 });
  await page.waitForLoadState('networkidle');
  expect(heavy).toEqual([]);
});
