import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// One self-contained HTML file: it opens straight from disk and works offline.
export default defineConfig({
  base: './',
  assetsInclude: ['**/*.gz'],
  plugins: [react(), viteSingleFile()],
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
})
