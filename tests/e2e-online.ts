/** The online half in the real app: her laptop, a new laptop, and her daughter's far away. Needs Docker. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import type { ElectronApplication, Page } from 'playwright-core'
import { enter, go, launch } from './app.ts'
import { cloud, pickAccount } from './cloud.ts'

const shots = process.env.MEDSIS_SHOTS, step = (t: string) => console.log('ok  ' + t), dir = mkdtempSync(join(tmpdir(), 'medsis-e2e-online-')), net = await cloud(), apps: ElectronApplication[] = [], errors: string[] = []
let server = await net.up()
const env = (n: number) => ({ MEDSIS_SERVER: `http://127.0.0.1:${server.port}`, MEDSIS_PORT: String(47700 + n + Math.floor(Math.random() * 200)) })
const laptop = async (name: string, n: number) => { const x = await launch(join(dir, name), [], env(n)); apps.push(x.app); x.w.setDefaultTimeout(15000); x.w.on('pageerror', e => errors.push(e.message)); return { ...x, shot: async (f: string) => { await wait(500); if (shots) await x.w.screenshot({ path: join(shots, f + '.png') }) } } }
/** Stands in for the browser: takes the address Medsis wanted to open, and answers as this person. */
async function asGoogle(app: ElectronApplication, click: () => Promise<unknown>, who: string) {
  await app.evaluate(({ shell }) => { shell.openExternal = async (u: string) => { (globalThis as any).asked = u } }); await click()
  for (let i = 0; i < 50; i++) { const u = await app.evaluate(() => { const g = globalThis as any, u = g.asked; g.asked = ''; return u as string }); if (u) { assert.match(u, /^https:\/\/accounts\.google\.com\//); await pickAccount(u, who); return } await wait(100) }
  throw new Error('no browser was opened')
}
const calm = async (w: Page) => { if (await w.locator('.brief').count()) await w.click('.brief >> text=Thank you') }
try {
  const [a, b, c] = await Promise.all([laptop('a', 0), laptop('b', 1), laptop('c', 2)])
  await enter(a.w); await a.w.click('.me'); await a.w.waitForSelector('text=Link my Google account'); await a.shot('50-link')
  await asGoogle(a.app, () => a.w.click('text=Link my Google account'), 'maya'); await a.w.waitForSelector('.big-code'); const code = await a.w.innerText('.big-code'); await a.shot('51-code'); await a.w.click('text=I have written it down'); await a.w.waitForSelector('text=Everything is saved online too'); await a.shot('52-linked'); step('links Google in Settings')

  await b.w.waitForSelector('text=Welcome to Medsis'); await b.shot('53-welcome'); await b.w.click('text=Continue with Google'); await b.w.waitForSelector('text=Finish in your browser'); await b.shot('54-browser'); await b.w.click('text=Cancel'); await b.w.waitForSelector('text=Welcome to Medsis'); assert.equal(await b.w.locator('.error').count(), 0)
  await asGoogle(b.app, () => b.w.click('text=Continue with Google'), 'maya'); await b.w.waitForSelector('text=Welcome back, Maya'); await b.w.fill('.login input', 'AAAA-BBBB-CCCC-DDDD'); await b.w.click('text=Open Medsis'); await b.w.waitForSelector('text=That recovery code is not right'); await b.w.fill('.login input', code); await b.shot('55-restore'); await b.w.click('text=Open Medsis'); await b.w.waitForSelector('.hello >> text=Maya', { timeout: 30000 }); await calm(b.w); await go(b.w, 'Papers'); await b.w.waitForFunction(() => document.querySelectorAll('.papers button').length === 10); step('a new laptop: Google, the code, and everything is there')
  await b.w.click('.me'); await b.w.click('.who >> text=Log out'); await b.w.waitForSelector('text=Recovery code'); await b.shot('56-locked'); await asGoogle(b.app, () => b.w.click('text=Continue with Google'), 'maya'); await b.w.waitForSelector('.hello >> text=Maya'); await calm(b.w); step('Google unlocks it, with no password')

  await asGoogle(c.app, () => c.w.click('text=Continue with Google'), 'asha'); await c.w.waitForSelector('text=Who is it for?'); await wait(300); await c.w.click('text=I look after someone'); await c.w.waitForSelector('text=What is your name?'); assert.equal(await c.w.inputValue('.login input'), 'Asha'); await c.shot('57-name'); await c.w.click('text=Continue'); await c.w.waitForSelector('.big-code'); await c.w.check('.sure input'); await c.w.click('text=Open Medsis'); await c.w.waitForSelector('text=Medsis for')
  await go(a.w, 'Family'); await a.w.click('text=Add someone'); await a.w.locator('.entry-form input').first().fill('Asha'); await a.w.click('.entry-form .btn.primary'); await a.w.waitForSelector('.member >> text=Asha')
  const invite = await a.w.evaluate(async () => ((await window.medsis.call('overview', [])).ok as { contacts: { code: string }[] }).contacts[0].code)
  await wait(3000); await c.w.locator('.entry-form input').first().fill(invite); await c.w.click('text=Connect'); await c.w.waitForSelector('text=How Maya is doing', { timeout: 40000 }); await c.shot('58-daughter'); step('her daughter far away sees how she is, with no address to type')

  const port = server.port; await server.close(); await a.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].moveTop()); /* a covered window is not drawn, so its animations never end */ await go(a.w, 'Today'); await a.w.fill('.composer textarea', 'I drank my tea and I feel dizzy'); await a.w.keyboard.press('Enter'); await a.w.waitForSelector('.recent'); console.log('    ' + await a.w.evaluate(() => `${document.visibilityState}, gliding ${document.documentElement.classList.contains('gliding')}`)); await a.w.waitForFunction(() => !document.documentElement.classList.contains('gliding')); await a.w.click('.me'); await a.w.waitForSelector('text=No internet now', { timeout: 15000 }); await a.shot('59-offline'); step('internet gone: it goes on, and says so quietly')
  server = await net.up(port); await a.w.waitForSelector('text=Everything is saved online too', { timeout: 90000 }); await b.w.waitForSelector('.recent', { timeout: 90000 }); step('internet back: it catches up by itself, and the other laptop has the talk')
  assert.deepEqual(errors, []); console.log('all good')
} finally { await Promise.all(apps.map(x => x.close().catch(() => {}))); await server.close().catch(() => {}); net.down() }
