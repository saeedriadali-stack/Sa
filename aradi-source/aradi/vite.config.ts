import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { viteSingleFile } from 'vite-plugin-singlefile'

/**
 * `developer.json` ({ "pub": "...", "name": "...", "contact": "email", "registry": "owner/repo", "inbox": "https://…" }) holds the developer's PUBLIC key; when present it is written
 * into the page so the build is that developer's copy. Without it the build is the blank master file.
 */
function developerKey(): Plugin {
  return {
    name: 'aradi-developer-key',
    transformIndexHtml(html) {
      const file = new URL('./developer.json', import.meta.url)
      if (!existsSync(file)) return html
      const { pub, name, contact, registry, inbox, whatsapp } = JSON.parse(readFileSync(file, 'utf8')) as { pub: string; name?: string; contact?: string; registry?: string; inbox?: string; whatsapp?: string }
      if (whatsapp && !/^\d{8,15}$/.test(whatsapp)) throw new Error('developer.json: "whatsapp" must be digits only, with the country code')
      if (inbox && !/^https:\/\/[\w.-]+\/\S+$/.test(inbox)) throw new Error('developer.json: "inbox" must be an https URL')
      if (registry && !/^[\w.-]+\/[\w.-]+$/.test(registry)) throw new Error('developer.json: "registry" must look like owner/repo')
      if (!/^[\w-]{40,}\.[\w-]{40,}$/.test(pub)) throw new Error('developer.json: "pub" is not a valid developer key')
      const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
      return html.replace('name="aradi-dev-key" content=""', `name="aradi-dev-key" content="${esc(pub)}"`)
        .replace('name="aradi-dev-name" content=""', `name="aradi-dev-name" content="${esc(name ?? '')}"`)
        .replace('name="aradi-dev-contact" content=""', `name="aradi-dev-contact" content="${esc(contact ?? '')}"`)
        .replace('name="aradi-dev-whatsapp" content=""', `name="aradi-dev-whatsapp" content="${esc(whatsapp ?? '')}"`)
        .replace('name="aradi-registry" content=""', `name="aradi-registry" content="${esc(registry ?? '')}"`)
        .replace('name="aradi-inbox" content=""', `name="aradi-inbox" content="${esc(inbox ?? '')}"`)
    },
  }
}

// Default build: one self-contained HTML file that opens straight from disk.
// `--mode web`: an installable app (PWA) for hosting at a URL; it installs on Android and desktop and works offline.
// `--mode app`: plain files for the Android wrapper (Capacitor), which serves them from inside the APK.
/** A stamp of the app's source: the same for every build of one commit, different after any change. Installed copies compare it with the published one. */
function buildStamp(): string {
  const h = createHash('sha1'); const root = fileURLToPath(new URL('.', import.meta.url))
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap(e => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]))
  for (const f of [...walk(join(root, 'src')), ...['index.html', 'package.json', 'developer.json'].map(n => join(root, n)).filter(existsSync)]) { h.update(relative(root, f).replace(/\\/g, '/')); h.update(readFileSync(f).toString('latin1').replace(/\r/g, '')) } // line endings differ between the Linux and Windows builders
  return h.digest('hex').slice(0, 12)
}
const BUILD = buildStamp()
/** Writes the stamp beside every build; each publishing job records it once its own download is really out. */
const versionFile = (): Plugin => ({ name: 'aradi-version', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD, at: new Date().toISOString() }) }) } })

export default defineConfig(({ mode }) => ({
  base: './',
  define: { __BUILD__: JSON.stringify(BUILD) },
  assetsInclude: ['**/*.gz'],
  build: { outDir: mode === 'web' ? 'dist-web' : mode === 'app' ? 'dist-app' : 'dist' },
  plugins: [
    react(), developerKey(), versionFile(),
    ...(mode === 'web'
      ? [VitePWA({
          registerType: 'autoUpdate',
          includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png'],
          workbox: { globPatterns: ['**/*.{js,css,html,svg,png}'], maximumFileSizeToCacheInBytes: 30 * 1024 * 1024 },
          manifest: {
            name: 'أراضي — حصص الإرث وأرشيف الكتب', short_name: 'أراضي',
            description: 'حساب حصص الإرث في قطع الأراضي وأرشفة كتب المحاكم ومتابعة الرد عليها.',
            lang: 'ar', dir: 'rtl', start_url: '.', scope: '.', display: 'standalone',
            background_color: '#f4efe4', theme_color: '#7a3f1d',
            icons: [
              { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
              { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
          },
        })]
      : mode === 'app' ? [] : [viteSingleFile()]),
  ],
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
}))
