import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `--mode single` builds one self-contained HTML file (for previews); the default build is the installable PWA.
export default defineConfig(({ mode }) => ({
  base: './',
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist' },
  plugins: [
    react(),
    ...(mode === 'single'
      ? [viteSingleFile()]
      : [
          VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['icon.svg'],
            // /aradi/ is a separate app published beside this one; never answer its pages with this app's shell.
            workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], navigateFallbackDenylist: [/\/aradi\//] },
            manifest: {
              name: 'صيدليتي — دليل الأدوية',
              short_name: 'صيدليتي',
              description: 'دليل الأدوية في فلسطين: الأسماء التجارية، المادة الفعالة، البدائل والأعراض الجانبية.',
              lang: 'ar',
              dir: 'rtl',
              start_url: '.',
              scope: '.',
              display: 'standalone',
              background_color: '#F3F7F4',
              theme_color: '#0B4F47',
              icons: [
                { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
              ],
            },
          }),
        ]),
  ],
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
}))
