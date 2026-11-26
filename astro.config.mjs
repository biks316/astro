// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  output: 'static',
  // TODO: replace with the real production domain before launch (used for canonical URLs / sitemap).
  site: 'https://example.com',
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
  },
});
