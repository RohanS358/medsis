import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { _electron, type Page } from 'playwright-core'
import { lock, unlock, type Keychain } from '../src/main/vault.ts'

/** Stands in for the computer's keychain: another one can't open what this one closed. */
export const makeKeychain = (): Keychain => { const k = randomBytes(32); return { seal: async s => lock(k, s, 'test'), open: async b => unlock(k, b, 'test').toString('utf8') } }
export const keychain = makeKeychain()

export async function launch(data: string, args: string[] = [], env: Record<string, string> = {}) {
  const app = await _electron.launch({ args: ['--mute-audio', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-features=CalculateNativeWinOcclusion', ...(process.env.MEDSIS_NO_SANDBOX ? ['--no-sandbox'] : []), ...args, '.'], executablePath: process.env.MEDSIS_APP ?? join('node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : process.platform === 'darwin' ? 'Electron.app/Contents/MacOS/Electron' : 'electron'), env: { ...process.env as Record<string, string>, MEDSIS_DATA: data, ...env } })
  // If a test ends early, this says why: a signal means a crash or a memory kill, "window closed by hand" means someone closed it.
  app.process().on('exit', (code, signal) => { if (signal || code) console.log(`    app ended: code ${code}, signal ${signal}`) })
  const w = await app.firstWindow(), wait = w.waitForSelector.bind(w)
  w.waitForSelector = (async (...a: Parameters<Page['waitForSelector']>) => { try { return await wait(...a) } catch (e) { console.log('    on screen:', (await w.innerText('body').catch(() => '?')).replace(/\s+/g, ' ').slice(0, 500)); throw e } }) as Page['waitForSelector']
  await app.evaluate(({ app: a, BrowserWindow }) => { BrowserWindow.getAllWindows()[0].on('close', () => console.log('MEDSIS window close event')); a.on('render-process-gone', (_e, _c, d) => console.log('MEDSIS window crashed', JSON.stringify(d))); a.on('child-process-gone', (_e, d) => console.log('MEDSIS helper gone', d.type, d.name, d.reason)) })
  app.process().stdout?.on('data', d => { for (const l of String(d).split('\n')) if (l.startsWith('MEDSIS')) console.log('    ' + l) })
  // A real click on a test window would change the page under the test. Playwright's own input does not come this way.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach(x => { x.setIgnoreMouseEvents(true); x.setFocusable(false) }))
  return { app, w }
}
/** Go to a section the way she does: a picture at the bottom, then one at the top. */
export async function go(w: Page, t: 'Today' | 'My meds' | 'Old strips' | 'Reminders' | 'Summary' | 'Numbers' | 'Papers' | 'About me' | 'Calendar' | 'Family') {
  const place = { 'Today': 'Today', 'My meds': 'Meds', 'Old strips': 'Meds', 'Reminders': 'Meds', 'Summary': 'Health', 'Numbers': 'Health', 'Papers': 'Health', 'About me': 'Health', 'Calendar': 'Calendar', 'Family': 'Family' }[t]
  if (t === 'Family' && await w.locator('footer .family').isVisible()) return w.click('footer .family h2 button >> nth=0')
  await w.click(`nav >> text=/^${place}$/`); if (!['Today', 'Calendar', 'Family'].includes(t)) await w.click(`.subnav >> text=${t}`)
}
export const PASSWORD = 'tea-shop-2026'
export async function enter(w: Page, sample = true, name = 'Maya', shot?: (n: string) => Promise<void>) {
  await w.waitForSelector('.login-in', { timeout: 30000 })
  if (await w.locator('text=Welcome to Medsis').count()) {
    await shot?.('20-welcome'); if (sample) await w.click('text=Just try it, with sample papers'); await w.locator('.login input').nth(0).fill(name); await w.locator('.login input').nth(1).fill(PASSWORD); await w.locator('.login input').nth(2).fill(PASSWORD); await w.click('text=Continue')
    await w.waitForSelector('.big-code'); await w.check('.sure input'); await w.click('text=Open Medsis')
  } else { await w.fill('.login input', PASSWORD); await w.click('.login .btn.primary') }
  await w.waitForSelector('.hello', { timeout: 30000 })
  // A new person is first shown around, once.
  if (await w.evaluate(() => localStorage.getItem('tour') === 'due')) { await w.waitForSelector('.tour'); await shot?.('21-tour'); await w.click('.tour >> text=Skip the tour'); await w.waitForSelector('.tour', { state: 'detached' }) }
  // The day's briefing comes once; the tests go on from there.
  if (await w.locator('.brief').count()) { await shot?.('43-briefing'); await w.click('.brief >> text=Thank you'); await w.waitForSelector('.brief', { state: 'detached' }) }
}
