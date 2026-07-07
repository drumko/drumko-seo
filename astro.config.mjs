// @ts-check
import { defineConfig } from 'astro/config'
import tailwindcss from '@tailwindcss/vite'
import sitemap from '@astrojs/sitemap'

export default defineConfig({
  // Kanonski domen — sitemap i canonical linkovi uvek pokazuju na drumko.app,
  // nikad na *.vercel.app host ovog projekta.
  site: 'https://www.drumko.app',
  trailingSlash: 'never',
  // 'file' format + Vercel cleanUrls => /rute/beograd-solun bez trailing slash-a
  build: {
    format: 'file',
    // CSS inline u HTML — stranice su samodovoljne, bez /_astro requesta kroz proxy
    inlineStylesheets: 'always',
  },
  integrations: [
    sitemap({
      // Fajlovi: sitemap-rute-index.xml + sitemap-rute-0.xml — glavni vercel.json
      // ih proksira, pa ne kolidiraju sa /sitemap.xml glavnog SPA
      filenameBase: 'sitemap-rute',
      filter: (page) => page.includes('/rute'),
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
})
