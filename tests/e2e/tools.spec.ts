import { expect, test } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { TINY_PNG } from '../tiny-png';

/** Astro removes the `ssr` attribute from <astro-island> once React has hydrated. */
async function waitForHydration(page: import('@playwright/test').Page) {
  await page.locator('astro-island:not([ssr])').first().waitFor({ state: 'attached', timeout: 30_000 });
}

async function makePdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([300, 300]);
  page.drawText('Hello', { x: 50, y: 150, size: 24, font: await doc.embedFont(StandardFonts.Helvetica) });
  return Buffer.from(await doc.save());
}

test('compress image: a PNG is compressed to a JPEG download', async ({ page }) => {
  await page.goto('/tools/compress-image');
  await waitForHydration(page);
  await page.locator('input[type="file"]').first().setInputFiles({ name: 'tiny.png', mimeType: 'image/png', buffer: TINY_PNG });
  await page.getByRole('button', { name: 'Under 50 KB' }).click();
  await page.getByRole('button', { name: 'Compress image' }).click();
  await expect(page.getByText(/Result: \d+ KB/)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('link', { name: 'Download JPG' })).toBeVisible();
});

test('images to PDF: one image becomes a one-page PDF download', async ({ page }) => {
  await page.goto('/tools/images-to-pdf');
  await waitForHydration(page);
  await page.locator('input[type="file"]').first().setInputFiles({ name: 'tiny.png', mimeType: 'image/png', buffer: TINY_PNG });
  await page.getByRole('button', { name: 'Create PDF' }).click();
  await expect(page.getByText('1 page ready.')).toBeVisible({ timeout: 60_000 });
});

test('compress PDF: a text PDF is rebuilt with a text-loss warning', async ({ page }) => {
  await page.goto('/tools/compress-pdf');
  await waitForHydration(page);
  await page.locator('input[type="file"]').first().setInputFiles({ name: 'doc.pdf', mimeType: 'application/pdf', buffer: await makePdf() });
  await expect(page.getByText(/pages were re-encoded as images/)).toBeVisible({ timeout: 120_000 });
});

test('signature resizer: a photo is cleaned and offered for download', async ({ page }) => {
  await page.goto('/tools/signature-resizer');
  await waitForHydration(page);
  await page.locator('input[type="file"]').first().setInputFiles({ name: 'sig.png', mimeType: 'image/png', buffer: TINY_PNG });
  await page.getByRole('button', { name: 'Clean and resize' }).click();
  await expect(page.getByRole('link', { name: 'Download JPG' })).toBeVisible({ timeout: 60_000 });
});
