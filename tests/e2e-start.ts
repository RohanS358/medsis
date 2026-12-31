/** The window is never left blank: four ways a start can go wrong, each on a copy of the built app. Run: npm run test:start */
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, renameSync, symlinkSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { _electron } from 'playwright-core'

const TYPES: Record<string, string> = { js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', html: 'text/html', svg: 'image/svg+xml' }, welcome = /Welcome to Medsis/
async function start(before: (dir: string) => void = () => {}, env: Record<string, string> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'medsis-start-'))
  for (const f of ['out', 'package.json']) cpSync(f, join(dir, f), { recursive: true }); for (const f of ['node_modules', 'resources']) symlinkSync(resolve(f), join(dir, f), 'junction')
  before(dir)
  const app = await _electron.launch({ args: ['--mute-audio', ...(process.env.MEDSIS_NO_SANDBOX ? ['--no-sandbox'] : []), dir], executablePath: join('node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : process.platform === 'darwin' ? 'Electron.app/Contents/MacOS/Electron' : 'electron'), env: { ...process.env as Record<string, string>, MEDSIS_DATA: mkdtempSync(join(tmpdir(), 'medsis-start-data-')), ...env } })
  await app.firstWindow()
  // Asked through the app itself, so it still works after a crash of the page.
  const text = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.executeJavaScript('document.body ? document.body.innerText : ""') as Promise<string>).catch(() => '')
  const until = async (re: RegExp, what: string) => { for (let i = 0; i < 60; i++) { if (re.test(await text())) return; await sleep(250) } assert.fail(`${what}: ${JSON.stringify((await text()).slice(0, 80))}`) }
  return { app, dir, until, end: () => app.evaluate(({ app }) => app.exit()).catch(() => {}) }
}
await Promise.all([
  (async () => {
    const port = 5900 + Math.floor(Math.random() * 90), x = await start(undefined, { ELECTRON_RENDERER_URL: `http://127.0.0.1:${port}` }); await sleep(1500)
    const s = createServer((q, r) => { try { const f = q.url === '/' ? '/index.html' : q.url!.split('?')[0]; r.setHeader('content-type', TYPES[f.split('.').at(-1)!] ?? 'application/octet-stream'); r.end(readFileSync(join(x.dir, 'out/renderer', f))) } catch { r.statusCode = 404; r.end() } }).listen(port, '127.0.0.1')
    await x.until(welcome, 'late server'); await x.end(); s.closeAllConnections(); s.close(); console.log('ok  the page was not ready yet: it opens as soon as it is')
  })(),
  (async () => { const x = await start(d => renameSync(join(d, 'out/preload'), join(d, 'away'))); await x.until(/Something went wrong[\s\S]*call 102/, 'says so'); renameSync(join(x.dir, 'away'), join(x.dir, 'out/preload')); await x.until(welcome, 'bridge back'); await x.end(); console.log('ok  a file was missing for a moment: it says so, then opens by itself') })(),
  (async () => { const x = await start(); await x.until(welcome, 'opens'); await x.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer()); await sleep(300); await x.until(welcome, 'after a crash'); await x.end(); console.log('ok  the page crashed: it opens again by itself') })(),
  (async () => {
    const x = await start(), w = x.app.windows()[0]; await x.until(welcome, 'opens')
    const answer = (state: string) => x.app.evaluate(({ ipcMain }, s) => { ipcMain.removeHandler('api'); ipcMain.handle('api', () => ({ ok: { state: s, id: 'x', name: 'Maya', role: 'maya', lock: 0 } })) }, state)
    await answer('open'); await w.reload(); await x.until(/Something went wrong[\s\S]*Nothing you saved is lost[\s\S]*call 102/, 'a broken page says so'); if (process.env.MEDSIS_SHOTS) await w.screenshot({ path: join(process.env.MEDSIS_SHOTS, '63-something-wrong.png') })
    await answer('new'); await w.click('text=Open Medsis again'); await x.until(welcome, 'the button works'); await x.end(); console.log('ok  a page is broken: words and a way on, never nothing')
  })(),
])
console.log('all good'); process.exit(0)
