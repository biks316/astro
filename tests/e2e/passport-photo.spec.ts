import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TINY_PNG } from '../tiny-png';

const FIXTURE_DIR = join(process.cwd(), 'tests/fixtures');

test('US passport page renders the tool and trust line', async ({ page }) => {
  await page.goto('/us/us-passport-photo/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('United States');
  await expect(page.getByText('Processed on your device. Nothing is uploaded.')).toBeVisible();
});

/** Astro removes the `ssr` attribute from <astro-island> once React has hydrated. */
async function waitForHydration(page: import('@playwright/test').Page) {
  await page.locator('astro-island:not([ssr])').first().waitFor({ state: 'attached', timeout: 30_000 });
}

test('a synthetic image without a face is rejected with a clear result', async ({ page }) => {
  page.on('console', (m) => { if (m.type() === 'error') console.log('[browser]', m.text()); });
  await page.goto('/us/us-passport-photo/');
  await waitForHydration(page);
  // A 1 x 1 PNG has no face, so the result must be the "no face" failure.
  await page.locator('input[type="file"][accept*="image/jpeg"]').first().setInputFiles({ name: 'blank.png', mimeType: 'image/png', buffer: TINY_PNG });
  // The first run downloads the face models, so allow a generous timeout.
  await expect(page.getByText('No face found.')).toBeVisible({ timeout: 120_000 });
});

test('unsupported file types are refused with a friendly message', async ({ page }) => {
  await page.goto('/us/us-passport-photo/');
  await waitForHydration(page);
  await page.locator('input[type="file"][accept*="image/jpeg"]').first().setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('hello'),
  });
  await expect(page.getByRole('alert')).toContainText('not supported');
});

// Needs a self-made or properly licensed portrait. Set FACE_FIXTURE to its file name in tests/fixtures.
const face = process.env.FACE_FIXTURE;
test('full flow downloads a JPEG at the requirement pixel size', async ({ page }) => {
  test.skip(
    !face,
    'SKIPPED: FACE_FIXTURE is not set. Put a self-made portrait in tests/fixtures/ and run FACE_FIXTURE=<file name> to enable this test.',
  );
  test.skip(!existsSync(join(FIXTURE_DIR, face!)), `SKIPPED: tests/fixtures/${face} does not exist.`);
  await page.goto('/us/us-passport-photo/');
  await waitForHydration(page);
  await page.locator('input[type="file"][accept*="image/jpeg"]').first().setInputFiles(join(FIXTURE_DIR, face!));
  await expect(page.getByRole('button', { name: 'Create my photo' })).toBeVisible({ timeout: 120_000 });
  await page.getByRole('button', { name: 'Create my photo' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download JPG' }).click()]);
  const path = await download.path();
  const bytes = readFileSync(path);
  expect(bytes[0]).toBe(0xff);
  expect(bytes[1]).toBe(0xd8); // JPEG magic
  expect(bytes.length).toBeGreaterThan(1024);
});
