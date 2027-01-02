/** Opening, closing, the first look around and the five sounds, in the real app, muted. No AI needed. Run: npm run test:intro */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { enter, go, launch } from './app.ts'

const shots = process.env.MEDSIS_SHOTS, step = (t: string) => console.log('ok  ' + t)
const { app, w } = await launch(mkdtempSync(join(tmpdir(), 'medsis-intro-')), ['--use-fake-device-for-media-stream'], { MEDSIS_MODEL: 'none' })
const errors: string[] = []; w.on('pageerror', e => errors.push(e.message)); w.on('console', m => { if (m.type() === 'error') errors.push(m.text()) }); w.setDefaultTimeout(15000)
const shot = async (n: string, wait = 450) => { await w.waitForTimeout(wait); if (shots) await w.screenshot({ path: join(shots, n + '.png') }) }
/** Notes each sound that starts, and knows which one is heard now. */
const watch = () => w.evaluate(() => { const g = globalThis as any; g.log = []; g.all = new Set(); const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { g.log.push(this.src.match(/([a-z_]+?)(-[\w-]+)?\.mp3/i)![1]); g.all.add(this); return play.call(this) } })
const heard = () => w.evaluate(() => { const g = globalThis as any, l = g.log.filter((x: string) => x !== 'click_sound'); g.log = []; return l as string[] })
const rings = () => w.evaluate(() => [...(globalThis as any).all].some((a: HTMLAudioElement) => a.loop && !a.paused && !a.error))
const visible = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isVisible())
const close = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close()), show = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].show())
const nudge = (x: object) => app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].webContents.send('stream', { type: 'nudge', title: 'How are you now?', body: 'Tap to tell me.', page: 'home', ...s }), x)
const hidden = async (want: boolean) => { for (let i = 0; i < 50; i++) { if (await visible() !== want) return; await w.waitForTimeout(100) } assert.fail('the window did not ' + (want ? 'hide' : 'show')) }

await w.waitForSelector('.login-in'); await w.waitForSelector('.intro', { state: 'detached' })
await w.reload(); await w.waitForSelector('.intro.is-open'); await shot('80-open-a', 120); await shot('80-open-b', 500); await shot('80-open-c', 600)
await w.waitForSelector('.intro', { state: 'detached' }); step('opens by itself')
await w.reload(); await w.waitForSelector('.intro.is-open'); const t = Date.now(); await w.mouse.click(300, 300); await w.waitForSelector('.intro', { state: 'detached' }); assert.ok(Date.now() - t < 900); step('a press ends the opening')

// The app's own small questions come at certain hours of the day. Here only the ones this test sends should come, at any hour.
const quiet = () => w.evaluate(async () => { const r = ((await window.medsis.call('overview', [])).ok as any).reminders; await window.medsis.call('setReminders', [{ ...r.settings, checkins: false, visits: false, habits: false }]) })
const stays = async () => { for (const page of ['home', 'visit']) { await nudge({ page }); await w.waitForTimeout(300); assert.equal(await w.locator('.tour').count(), 1, 'a small question does not close the tour') } await heard() }
await watch(); await enter(w, true, 'Maya', async n => { if (n !== '21-tour') return; await quiet(); await stays(); for (let i = 0; i < 6; i++) { await shot(`81-tour-${i + 1}`, 700); if (i < 5) await w.click('.tour >> text=Next') } for (let i = 0; i < 5; i++) await w.click('.tour >> text=Back') })
assert.equal(await w.evaluate(() => localStorage.getItem('tour')), null); assert.deepEqual(await heard(), []); await w.reload(); await w.waitForSelector('.hello'); await w.waitForSelector('.intro', { state: 'detached' }); await w.waitForTimeout(400); assert.equal(await w.locator('.tour').count(), 0); step('a new person is shown around, once')
await watch(); await w.click('footer .me'); await shot('82-settings'); await w.click('text=Show me what you can do'); await w.waitForSelector('.tour'); await w.keyboard.press('Escape'); await w.waitForSelector('.tour', { state: 'detached' }); step('it can be seen again, and Escape ends it')
assert.deepEqual(await w.evaluate(() => (globalThis as any).log), ['click_sound', 'click_sound']); step('a press clicks')
await w.click('text=Show me what you can do'); await w.waitForSelector('.tour'); await nudge({ medicine: 'morning' }); await w.waitForSelector('.tour', { state: 'detached' }); await w.click('.pop [aria-label=Close]'); step('only a medicine that rings ends it')

await heard(); await nudge({}); await w.waitForSelector('.pop'); assert.deepEqual(await heard(), ['popup_screen_notification']); await w.click('.pop [aria-label=Close]')
await go(w, 'Today'); await nudge({}); await w.waitForTimeout(300); assert.deepEqual(await heard(), ['notification']); step('one sound for each reminder')

// A real one: all of today's times are set to now, and the clock in the app does the rest.
const slots = await w.evaluate(async () => { const call = async (n: string, a: unknown[] = []) => (await window.medsis.call(n, a)).ok as any, r = (await call('overview')).reminders, d = new Date(), now = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; await call('setReminders', [{ ...r.settings, tablets: true, times: Object.fromEntries(Object.keys(r.settings.times).map(k => [k, now])) }]); return r.slots.map((s: { id: string }) => s.id) as string[] })
await go(w, 'Calendar'); await w.waitForSelector('.pop', { timeout: 40000 }); await w.waitForTimeout(300); assert.ok(await rings()); const said = await heard(); assert.ok(said.every(x => x.startsWith('Medicine_alert')), String(said)); await shot('83-pop'); step('a medicine that is due rings, and nothing else sounds')
await w.evaluate(async () => { const m = await navigator.mediaDevices.getUserMedia({ audio: true }); m.getTracks().forEach(x => x.stop()) })
await w.click('.pop [aria-label=Close]'); assert.equal(await rings(), false); step('closing it ends the ringing')
await go(w, 'Today'); await nudge({ medicine: slots[0] }); await w.waitForTimeout(300); assert.ok(await rings()); await heard()
await w.locator('.note .listen').click(); await w.waitForTimeout(500); assert.equal(await rings(), false, 'quiet while the voice speaks'); await w.locator('.note .listen').click(); await w.waitForTimeout(300); assert.ok(await rings(), 'goes on after'); step('never over the voice')
if (await w.locator('.mic').count()) { await w.click('.mic'); await w.waitForTimeout(500); assert.equal(await rings(), false, 'quiet while it listens'); await w.click('.mic'); await w.waitForSelector('.mic:not(.on)', { timeout: 30000 }); await w.waitForTimeout(300); assert.ok(await rings()); step('never into the microphone') }
await w.evaluate(async s => { await window.medsis.call('tookDose', [s, true]); dispatchEvent(new Event('focus')) }, slots[0]); await w.waitForTimeout(500); assert.equal(await rings(), false); step('a ticked medicine ends the ringing'); await heard()
for (const s of slots.slice(1)) await w.evaluate(async x => { await window.medsis.call('tookDose', [x, true]); dispatchEvent(new Event('focus')) }, s)
await w.waitForTimeout(500); assert.deepEqual(await heard(), ['all_task_complete']); step('all done is heard once')
await w.click('footer .me'); await w.click('.switch >> text=Sounds'); await heard(); await nudge({ medicine: slots[0] }); await w.waitForTimeout(300); assert.deepEqual(await heard(), []); await w.click('.pop [aria-label=Close]'); await w.click('.switch >> text=Sounds'); step('one switch turns all of them off')

await close(); await w.waitForSelector('.intro.is-bye'); await w.waitForSelector('text=See you soon'); await shot('84-bye', 900); await hidden(true); step('says goodbye, then goes out of sight')
await show(); await w.waitForSelector('.intro.is-open'); await w.waitForSelector('.intro', { state: 'detached' }); step('and opens again when it comes back')
await close(); await w.waitForSelector('.intro.is-bye'); const t2 = Date.now(); await w.mouse.click(300, 300); await hidden(true); assert.ok(Date.now() - t2 < 900); step('a press ends the goodbye'); await show(); await w.waitForSelector('.intro', { state: 'detached' })
await w.emulateMedia({ reducedMotion: 'reduce' }); await close(); await w.waitForSelector('.intro.is-bye'); await hidden(true); await show(); await w.waitForSelector('.intro', { state: 'detached' }); step('also when movement is not wanted')
await w.emulateMedia({ reducedMotion: 'no-preference' }); await w.evaluate(() => { document.documentElement.dataset.theme = 'dark' }); await close(); await shot('85-bye-dark', 1000); await hidden(true); await show(); await w.waitForSelector('.intro', { state: 'detached' })
assert.deepEqual(errors, [])
const ended = new Promise(ok => app.process().once('exit', ok)), t3 = Date.now(); await app.evaluate(({ app }) => { setTimeout(() => app.quit(), 50) }); await w.waitForSelector("text=I can't remind you until you open me again."); await shot('86-quit', 700).catch(() => {}); await ended; assert.ok(Date.now() - t3 < 6000); step('Quit says that reminders stop, and then really quits')
console.log('all good'); process.exit(0)
