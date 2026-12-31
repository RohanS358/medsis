import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, nativeTheme, Notification, powerMonitor, safeStorage, screen, session, shell, Tray, utilityProcess, type UtilityProcess } from 'electron'
import { delimiter } from 'node:path'
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { freemem } from 'node:os'
import { join } from 'node:path'
import type { Notice } from './reminders.ts'
import type { Api, Bye, Stream } from '../shared/types.ts'
import { createAi } from './ai.ts'
import { createEngine } from './engine.ts'
import { fetchModel, hasModel } from './model.ts'
import { keepUpdated } from './update.ts'
import { translator } from '../shared/nepali.ts'
import { serverUrl } from './online.ts'
import type { Setup } from './backend.ts'
import { createHub } from './people.ts'
import { MAX_UPDATE } from './family.ts'
import { writeSafely, type Keychain } from './vault.ts'
import { windowFrom } from './window.ts'

/** Closing the terminal Medsis was opened from must not close Medsis: what it logs then goes nowhere. */
for (const s of [process.stdout, process.stderr]) s.on('error', () => {})

const here = import.meta.dirname
const resourcesDir = app.isPackaged ? join(process.resourcesPath, 'resources') : join(here, '../../resources')
if (process.env.MEDSIS_DATA) app.setPath('userData', process.env.MEDSIS_DATA)

/** The brief sets today as 28 December 2026. Use the laptop's clock, but never an earlier day than that. */
const today = () => {
  const d = new Date(), local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  return process.env.MEDSIS_TODAY ?? (local < '2026-12-28' ? '2026-12-28' : local)
}

/** Small files that only make it pleasant. Missing or unreadable is as good as empty, and must never keep Medsis from opening. */
const readSmall = (path: string) => { try { return readFileSync(path, 'utf8') } catch { return '' } }
const writeSmall = (path: string, text: string) => { try { writeSafely(path, text) } catch (e) { console.error('settings:', (e as Error).message) } }

/** The window says which language it shows, so reminders come in the same one, also after a restart. */
const languageFile = join(app.getPath('userData'), 'language'), nepali = translator(JSON.parse(readFileSync(join(resourcesDir, 'nepali', 'phrases.json'), 'utf8')))
let language = readSmall(languageFile).trim() === 'ne' ? 'ne' : 'en'
const tr = (text: string) => language === 'ne' ? nepali(text) : text

let win: BrowserWindow | null = null, tray: Tray | null = null, quitting = false, told = false, stayAwake = () => false
/** The AI's engine comes with the app, which fetches the model by itself the first time. The installed app uses nothing else. From the code, MEDSIS_MODEL tries another model with the Ollama on this computer. */
const model = app.isPackaged ? 'qwen3.5:2b' : process.env.MEDSIS_MODEL
const engine = !app.isPackaged && model ? null : createEngine(join(resourcesDir, 'ai'), join(app.getPath('userData'), 'ai'))
const local = createAi(model, undefined, undefined, engine)
let coming: ReturnType<typeof fetchModel> | null = null
const ai = { ...local, status: async () => { const c = coming?.state(); return c ? { state: 'no-model' as const, model: local.model, vision: false, coming: c } : local.status() } }
const send = (s: Stream) => win?.webContents.send('stream', s)

/** Nothing in the window may reach the network. Only the main process connects: once to fetch the AI's model, to GitHub for a newer version, to its own AI engine on 127.0.0.1, to family on the home network, and to the Medsis server if she linked a Google account. */
function sealNetwork() {
  const dev = process.env.ELECTRON_RENDERER_URL
  session.defaultSession.webRequest.onBeforeRequest((d, done) => {
    const ok = /^(file|data|blob|devtools):/.test(d.url) || (!app.isPackaged && !!dev && d.url.replace(/^ws/, 'http').startsWith(dev))
    if (!ok) console.warn('blocked', d.url)
    done({ cancel: !ok })
  })
  session.defaultSession.setPermissionRequestHandler((_w, permission, done, d) => done(permission === 'clipboard-sanitized-write' || (permission === 'media' && 'mediaTypes' in d && !d.mediaTypes?.includes('video'))))
  app.on('web-contents-created', (_e, c) => {
    c.setWindowOpenHandler(() => ({ action: 'deny' }))
    c.on('will-navigate', e => { if (e.url !== c.getURL()) e.preventDefault() }) // nowhere else; only the same page again
  })
}

const pages = (pdf: Buffer) => pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length ?? 1
async function savePdf(html: string, name: string, onePage = false): Promise<boolean> {
  const pick = await dialog.showSaveDialog(win!, { defaultPath: join(app.getPath('documents'), name), filters: [{ name: 'PDF', extensions: ['pdf'] }] })
  if (pick.canceled || !pick.filePath) return false
  const page = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } })
  try {
    await page.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
    const edge = onePage ? 0.45 : 0.8, make = (scale: number) => page.webContents.printToPDF({ pageSize: 'A4', printBackground: true, scale, margins: { top: edge, bottom: edge, left: edge, right: edge } })
    let pdf = await make(1)
    // Below 80% it is too small to read, so then it goes on to a second page.
    if (onePage) for (const scale of [0.93, 0.86, 0.8]) { if (pages(pdf) < 2) break; const less = await make(scale); if (pages(less) < 2 || scale === 0.8) pdf = less }
    writeFileSync(pick.filePath, pdf)
    shell.showItemInFolder(pick.filePath)
    return true
  } finally { page.destroy() }
}

/** Notifications on screen are kept, or the click handler can be cleaned up before she clicks. */
const showing = new Set<Notification>()
function notify(n: Notice) {
  if (!Notification.isSupported()) return
  const x = new Notification({ title: tr(n.title), body: tr(n.body), icon: join(resourcesDir, 'icon.png'), silent: true }) // the window makes the sound, also while it is hidden
  showing.add(x)
  x.on('click', () => { open(true); send({ type: 'open', page: n.page }) })
  // Linux does not say why it closed, which may only be that time ran out. Then a medicine goes on ringing.
  x.on('close', e => { showing.delete(x); if (e.reason === 'userCanceled') send({ type: 'dismissed' }) })
  x.show()
}
/** `now`: she comes for something that waits, so nothing plays first. */
const open = (now = false) => { quick = now; if (parting && !quitting) { clearTimeout(waited); parting = null; send({ type: 'hello', now: true }) } if (!win || win.isDestroyed()) createWindow(); else { win.show(); win.focus() } }

/** The window says goodbye, then `then` happens. Closing it a second time, or a page that does not answer, ends the wait. */
let quick = false, away = false, parted = false, parting: (() => void) | null = null, waited: NodeJS.Timeout | undefined
function goodbye(how: Bye, then: () => void) {
  parting = () => { clearTimeout(waited); parting = null; then() }
  waited = setTimeout(() => parting?.(), 3000)
  send({ type: 'bye', how })
}

/** Start with the laptop, so reminders work after a restart. Linux has no Electron setting for this, so it uses the standard autostart file. */
const autostart = join(app.getPath('appData'), 'autostart', 'medsis.desktop')
const atLogin = {
  can: app.isPackaged,
  get: () => process.platform === 'linux' ? existsSync(autostart) : app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin, // Windows finds it only by the same arguments
  set(on: boolean) {
    if (!app.isPackaged) throw new Error('This works in the installed app')
    if (process.platform !== 'linux') return app.setLoginItemSettings({ openAtLogin: on, args: ['--hidden'] })
    if (!on) return rmSync(autostart, { force: true })
    mkdirSync(join(autostart, '..'), { recursive: true })
    writeFileSync(autostart, `[Desktop Entry]\nType=Application\nName=Medsis\nExec="${process.env.APPIMAGE ?? process.execPath}" --hidden\n`)
  },
}

/** Speech in and out each run in a process of their own, so a crash there never takes the app with it. */
function speechProcess(script: string, folder: string, serviceName: string) {
  const libs = join(app.isPackaged ? join(process.resourcesPath, 'app.asar.unpacked') : app.getAppPath(), 'node_modules', `sherpa-onnx-${process.platform === 'win32' ? 'win' : process.platform}-${process.arch}`)
  const path = process.platform === 'win32' ? Object.keys(process.env).find(k => /^path$/i.test(k)) ?? 'PATH' : process.platform === 'darwin' ? 'DYLD_LIBRARY_PATH' : 'LD_LIBRARY_PATH'
  return utilityProcess.fork(join(here, script), [join(resourcesDir, folder)], { serviceName, env: { ...process.env, [path]: [libs, process.env[path]].filter(Boolean).join(delimiter) } })
}

/** The voice lives in its own process: it starts when asked, and is gone 30 seconds after it falls silent. */
let speaker: UtilityProcess | null = null, speech = 0, quiet: NodeJS.Timeout | undefined
function speak(say: string[]) {
  const id = ++speech
  clearTimeout(quiet)
  if (!say.length) { speaker?.postMessage({ id, say }); return }
  if (!speaker) {
    const p = speaker = speechProcess('speaker.js', 'voice', 'Medsis voice')
    let finished = true
    p.on('message', (m: { id: number; samples?: Float32Array; rate?: number; done?: boolean }) => { finished = !!m.done; if (m.done && m.id === speech) quiet = setTimeout(() => { speaker = null; p.kill() }, 30000); if (m.id === speech) send({ type: 'speech', samples: m.samples, rate: m.rate, done: m.done }) })
    p.on('spawn', () => { finished = false })
    p.on('exit', () => { if (speaker === p) speaker = null; if (!finished) send({ type: 'speech', done: true, failed: true }) })
  }
  speaker.postMessage({ id, say })
}

/** So does the listening. What she says goes from the microphone to that process and is kept nowhere. */
const SMALL = 2 * 2 ** 30 // free memory below this: the AI and the listening (about 1 GB) don't both fit
let listener: UtilityProcess | null = null, rested = false, talk = 0, tell: ((text: string, done: boolean, failed?: boolean) => void) | null = null, idle: NodeJS.Timeout | undefined
const listen: NonNullable<Setup['listen']> = {
  start(heard) {
    tell?.('', true) // only one at a time
    clearTimeout(idle); talk++; tell = heard
    if (listener) return
    if (freemem() < SMALL) { rested = true; void ai.rest() }
    const p = listener = speechProcess('listener.js', 'ear', 'Medsis listening')
    p.on('message', (m: { id: number; text: string; done: boolean }) => { if (m.id !== talk || !tell) return; const t = tell; if (m.done) { tell = null; const end = () => { if (listener === p) listener = null; p.kill(); if (rested) { rested = false; void ai.warm() } }; if (rested) end(); else idle = setTimeout(end, 30000) } t(m.text, m.done) })
    p.on('exit', () => { if (listener !== p) return; listener = null; if (rested) { rested = false; void ai.warm() } const t = tell; tell = null; t?.('', true, true) })
  },
  stop() { if (tell) listener?.postMessage({ id: talk, stop: true }) },
}
function sound(samples: unknown, rate: unknown) {
  if (tell && samples instanceof Float32Array && samples.length <= 48000 && typeof rate === 'number' && rate >= 8000 && rate <= 192000) listener?.postMessage({ id: talk, samples, rate })
}

function createWindow() {
  const stateFile = join(app.getPath('userData'), 'window.json')
  const size = windowFrom(readSmall(stateFile), [screen.getPrimaryDisplay(), ...screen.getAllDisplays()].map(d => d.workArea))
  const overlay = () => ({ color: '#00000000', symbolColor: nativeTheme.shouldUseDarkColors ? '#c3d0ce' : '#41595a', height: 40 })
  win = new BrowserWindow({
    ...size, minWidth: 420, minHeight: 600, show: false, title: 'Medsis',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0f2628' : '#fbf8f4',
    titleBarStyle: 'hidden', titleBarOverlay: overlay(), trafficLightPosition: { x: 14, y: 13 },
    icon: join(resourcesDir, 'icon.png'),
    webPreferences: { preload: join(here, '../preload/index.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
  })
  parted = false; away = process.argv.includes('--hidden') && tray !== null
  const w = win, repaint = () => w.setTitleBarOverlay?.(overlay())
  nativeTheme.on('updated', repaint); w.on('closed', () => nativeTheme.off('updated', repaint)) // or every window ever opened would be kept
  win.once('ready-to-show', () => { if (!process.argv.includes('--hidden') || tray === null) win?.show() })
  win.on('show', () => { if (away) { away = false; send({ type: 'hello', now: quick }) } send({ type: 'changed' }) }) // the AI is not loaded while the window is hidden
  win.on('hide', () => { away = true })
  win.on('close', e => {
    // With reminders on, closing the window keeps Medsis by the clock. The small logo there has "Quit".
    const stays = () => !quitting && tray !== null && stayAwake()
    const hide = () => { w.hide(); if (!told) { told = true; notify({ key: 'here', title: "I'm still here", body: 'Find me at the small Medsis sign by the clock.', page: 'home' }) } }
    if (!w.isMaximized()) writeSmall(stateFile, JSON.stringify(w.getBounds()))
    if (parting) { e.preventDefault(); return parting() }
    // A Mac that is shutting down also asks the app to quit, and would stop if it had to wait.
    if (!parted && w.isVisible() && !w.isMinimized() && !w.webContents.isLoading() && !w.webContents.isCrashed() && !(quitting && process.platform === 'darwin')) {
      e.preventDefault()
      return goodbye(stays() ? 'hidden' : stayAwake() ? 'stopped' : 'closed', () => { if (stays()) return hide(); parted = true; if (quitting) app.quit(); else w.close() })
    }
    if (stays()) { e.preventDefault(); hide() }
  })
  // Never a blank window: if the page can't load, its bridge is missing, or it crashes, it is opened again, a little later each time.
  const dev = !app.isPackaged && process.env.ELECTRON_RENDERER_URL
  let tries = 0, waiting: NodeJS.Timeout | undefined
  const load = () => { if (!w.isDestroyed()) void (dev ? w.loadURL(dev) : w.loadFile(join(here, '../renderer/index.html'))).catch(() => {}) } // the failure is handled below
  const again = (why: string) => { if (tries >= 30) return; console.warn('opening the page again:', why); clearTimeout(waiting); waiting = setTimeout(load, Math.min(500 * ++tries, 5000)) }
  w.webContents.on('did-fail-load', (_e, code, why, _url, main) => { if (main && code !== -3) again(why) }) // -3: replaced by a newer load
  w.webContents.on('preload-error', (_e, _path, error) => again(error.message))
  w.webContents.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit') again(d.reason) })
  load()
}

/** The computer's own keychain. On a Linux without one, Electron would use a password that everyone knows, so that does not count. */
async function keychain(): Promise<Keychain | null> {
  if (process.platform === 'linux' && ['basic_text', 'unknown'].includes(safeStorage.getSelectedStorageBackend())) return null
  if (!await safeStorage.isAsyncEncryptionAvailable().catch(() => false)) return null
  return { seal: s => safeStorage.encryptStringAsync(s), open: async b => (await safeStorage.decryptStringAsync(b)).result }
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => { win?.restore(); open() })
  app.setAppUserModelId('app.medsis.desktop') // the appId in electron-builder.yml, so Windows shows the reminders as Medsis
  app.whenReady().then(async () => {
    sealNetwork()
    if (engine && !hasModel(join(resourcesDir, 'ai', 'models'))) coming = fetchModel(join(app.getPath('userData'), 'ai', 'models'), () => { if (win?.isVisible()) void ai.warm() })
    if (process.platform !== 'darwin') Menu.setApplicationMenu(null)
    const backend = await createHub({
      dataDir: app.getPath('userData'), resourcesDir, ai, hidden: () => !win?.isVisible(), today, send, savePdf, notify, speak, listen: existsSync(join(resourcesDir, 'ear', 'encoder.int8.onnx')) ? listen : undefined, port: Number(process.env.MEDSIS_PORT) || undefined, near: process.env.MEDSIS_NEAR ? () => [process.env.MEDSIS_NEAR!] : undefined,
      async saveFile(bytes, name) {
        const pick = await dialog.showSaveDialog(win!, { defaultPath: join(app.getPath('documents'), name), filters: [{ name: 'Medsis update', extensions: ['medsis'] }] })
        if (pick.canceled || !pick.filePath) return false
        writeFileSync(pick.filePath, bytes, { mode: 0o600 }); shell.showItemInFolder(pick.filePath)
        return true
      },
      async pickUpdate() {
        const f = (await dialog.showOpenDialog(win!, { title: 'Open an update', properties: ['openFile'], filters: [{ name: 'Medsis update', extensions: ['medsis'] }] })).filePaths[0]
        if (f && statSync(f).size > MAX_UPDATE) throw new Error('This is not a Medsis update')
        return f ? readFileSync(f) : null
      },
      atLogin, keychain: await keychain(),
      server: serverUrl((app.isPackaged ? undefined : process.env.MEDSIS_SERVER) ?? JSON.parse(readFileSync(join(resourcesDir, 'online.json'), 'utf8')).server),
      openUrl: url => void shell.openExternal(url), comeBack: () => open(true),
      pickFiles: async () => (await dialog.showOpenDialog(win!, { title: 'Add papers', properties: ['openFile', 'multiSelections'], filters: [{ name: 'PDF', extensions: ['pdf'] }] })).filePaths,
    })
    ipcMain.handle('api', async (e, name: keyof Api, args: unknown[]) => {
      if (e.senderFrame !== win?.webContents.mainFrame ) throw new Error('Not allowed')
      try { return { ok: await backend.call(name, args) } }
      catch (err) { console.error(name, (err as Error).name); return { error: (err as Error).message } }
    })
    // The new copy may start before this one has gone, so the lock is given up first. Nothing is played, or it would hold up the update.
    const update = app.isPackaged ? keepUpdated(() => { quitting = parted = true; app.releaseSingleInstanceLock() }, url => void shell.openExternal(url)) : null
    ipcMain.handle('update', () => update?.ready() ?? '')
    ipcMain.on('install', e => { if (e.senderFrame === win?.webContents.mainFrame) update?.install() })
    ipcMain.handle('arrival', () => away ? 'wait' : quick ? 'now' : 'open')
    ipcMain.on('gone', e => { if (e.senderFrame === win?.webContents.mainFrame) parting?.() })
    ipcMain.on('language', (e, l) => { if (e.senderFrame === win?.webContents.mainFrame && (l === 'en' || l === 'ne') && l !== language) { language = l; writeSmall(languageFile, l) } })
    ipcMain.on('sound', (e, samples, rate) => { if (e.senderFrame === win?.webContents.mainFrame) sound(samples, rate) })
    stayAwake = backend.stayAwake
    try {
      tray = new Tray(nativeImage.createFromPath(join(resourcesDir, 'icon.png')).resize({ width: 22, height: 22 }))
      tray.setToolTip('Medsis'); tray.on('click', () => open())
      tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Open Medsis', click: () => open() }, { label: 'Quit (reminders stop)', click: () => app.quit() }]))
    } catch (e) { console.error('tray:', e); tray = null }
    createWindow()
    const tick = () => { try { backend.tick() } catch (e) { console.error('reminders:', e) } }
    setTimeout(tick, 4000); setInterval(tick, 30000)
    app.on('before-quit', () => { quitting = true })
    powerMonitor.on('shutdown', () => { parted = true }) // the computer is not kept waiting
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow() })
    app.on('will-quit', () => { engine?.stop(); backend.close() })
  }).catch(e => { dialog.showErrorBox('Medsis could not open', `${(e as Error).message}. Nothing was deleted.`); app.exit(1) })
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
}
