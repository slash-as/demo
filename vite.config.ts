import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * `base: './'` rende il build portabile su GitHub Pages
 * (project site, custom domain, sottocartelle) senza dover
 * hardcodare il nome del repository.
 */
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    sourcemap: false,
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Nebula — Social',
        short_name: 'Nebula',
        description:
          'Un social network semplice e veloce per condividere idee, immagini e conversazioni.',
        lang: 'it',
        dir: 'ltr',
        display: 'standalone',
        orientation: 'portrait-primary',
        start_url: './',
        scope: './',
        theme_color: '#f6f6f8',
        background_color: '#f6f6f8',
        categories: ['social'],
        icons: [
          {
            src: 'pwa-64x64.png',
            sizes: '64x64',
            type: 'image/png',
          },
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
});
