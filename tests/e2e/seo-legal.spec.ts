import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

test('unverified requirement pages are noindex and carry SEO metadata', async ({ page }) => {
  await page.goto('/us/us-passport-photo/');
  await expect(page).toHaveTitle('United States Passport photo Online – 2 x 2 inch, Free');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /us-passport-photo\/$/);
  await expect(page.locator('meta[property="og:title"]')).toHaveCount(1);
});

test('structured data includes HowTo and FAQPage', async ({ page }) => {
  await page.goto('/us/us-passport-photo/');
  const types = await page.locator('script[type="application/ld+json"]').evaluateAll((els) =>
    els.map((e) => JSON.parse(e.textContent ?? '{}')['@type']),
  );
  expect(types).toEqual(expect.arrayContaining(['HowTo', 'FAQPage']));
});

test('requirements summary shows the official source and last-verified date', async ({ page }) => {
  await page.goto('/us/us-passport-photo/');
  await expect(page.getByRole('link', { name: 'official guidance' })).toHaveAttribute('href', /travel\.state\.gov/);
  await expect(page.getByText(/Last verified: 2026-11-26/)).toBeVisible();
});

test('home page lists countries and tools', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Get your photo');
  await expect(page.getByRole('link', { name: 'Canada: Passport photo' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Compress PDF' })).toBeVisible();
});

test('robots.txt points to the sitemap; sitemap omits unverified pages', async ({ request }) => {
  const robots = await request.get('/robots.txt');
  expect(await robots.text()).toContain('Sitemap:');
  const sitemap = await request.get('/sitemap.xml');
  const body = await sitemap.text();
  expect(body).toContain('/tools/');
  expect(body).not.toContain('us-passport-photo');
});

test('legal pages load and footer disclaimer is on every page', async ({ page }) => {
  for (const path of ['/about/', '/privacy/', '/terms/', '/contact/']) {
    await page.goto(path);
    await expect(page.locator('footer')).toContainText('Not affiliated with any government agency');
  }
  await page.goto('/privacy/');
  await expect(page.getByText('Your files are not uploaded.')).toBeVisible();
});

test('unknown URLs return 404; the 404 page is built', async ({ page }) => {
  // The local server (python http.server) has no custom 404 page; hosts like Cloudflare Pages serve dist/404.html.
  const res = await page.goto('/no-such-page/');
  expect(res?.status()).toBe(404);
  expect(existsSync(join(process.cwd(), 'dist/404.html'))).toBe(true);
});
