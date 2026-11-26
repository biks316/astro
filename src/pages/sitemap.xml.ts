import type { APIContext } from 'astro';
import { getCollection } from 'astro:content';

/** Sitemap lists only indexable pages: static pages plus requirement pages that are verified. */
export async function GET(context: APIContext) {
  const site = context.site;
  if (!site) throw new Error('Set `site` in astro.config.mjs before building the sitemap');
  const requirements = await getCollection('requirements');
  const paths = [
    '/',
    '/tools/',
    '/tools/compress-image/',
    '/tools/compress-pdf/',
    '/tools/images-to-pdf/',
    '/tools/signature-resizer/',
    '/about/',
    '/privacy/',
    '/terms/',
    '/contact/',
    ...requirements.filter((r) => r.data.verified).map((r) => `/${r.data.country.toLowerCase()}/${r.data.slug}/`),
  ];
  const urls = paths.map((p) => `  <url><loc>${new URL(p, site).href}</loc></url>`).join('\n');
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml' } });
}
