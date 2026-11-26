import type { APIContext } from 'astro';

export function GET(context: APIContext) {
  const site = context.site ? new URL('sitemap.xml', context.site).href : '/sitemap.xml';
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${site}\n`, { headers: { 'Content-Type': 'text/plain' } });
}
