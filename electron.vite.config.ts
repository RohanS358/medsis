import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'electron-vite'

// The built page may load only its own files. (The dev server needs looser rules.)
const csp = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self'; worker-src 'self' blob:; connect-src 'self'"
const policy = { name: 'csp', apply: 'build' as const, transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' as const }] }

export default defineConfig({
  main: { build: { externalizeDeps: true, rollupOptions: { input: { index: 'src/main/index.ts', speaker: 'src/main/speaker.ts', listener: 'src/main/listener.ts' } } } },
  preload: { build: { rollupOptions: { output: { format: 'cjs', entryFileNames: 'index.cjs' } } } },
  // Text on its way to the screen passes through here, where it can become Nepali.
  renderer: { plugins: [react({ jsxImportSource: '#nepali' }), policy], resolve: { alias: { '#nepali': fileURLToPath(new URL('src/renderer/src/nepali', import.meta.url)) } } },
})
