/** Two real copies of the app: Maya's laptop and her daughter's, which is the same app. No AI needed. Run: npm run test:family */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { enter, go, launch } from './app.ts'

const shots = process.env.MEDSIS_SHOTS, dir = mkdtempSync(join(tmpdir(), 'medsis-family-')), env = { MEDSIS_PORT: String(48000 + Math.floor(Math.random() * 900)), MEDSIS_NEAR: '127.0.0.1' }, step = (t: string) => console.log('ok  ' + t)
const [m, a] = await Promise.all([launch(join(dir, 'maya'), [], env), launch(join(dir, 'asha'), [], env)])
const shot = (w: typeof m.w) => async (n: string) => { await w.waitForTimeout(400); if (shots) await w.screenshot({ path: join(shots, n + '.png') }) }
await Promise.all([enter(m.w, true, 'Maya', shot(m.w)), enter(a.w, false, 'Asha')]); step('both sign in on their own laptop')
assert.deepEqual(await a.w.locator('nav button').allInnerTexts(), await m.w.locator('nav button').allInnerTexts()); assert.equal(await a.w.evaluate(async () => ((await window.medsis.call('overview', [])).ok as { docs: unknown[] }).docs.length), 0); step('the daughter has the same app, with her own empty record')

await go(m.w, 'About me'); await m.w.click('.kinds >> text=Other remedies'); await m.w.click('.kind header .btn'); await m.w.locator('.entry-form input').first().fill('Amlodipine'); await m.w.click('.entry-form .btn.primary'); await m.w.waitForSelector('.alert')
await m.w.evaluate(async () => { const o = (await window.medsis.call('overview', [])).ok as { reminders: { settings: object } }; await window.medsis.call('setReminders', [{ ...o.reminders.settings, tablets: true }]) })
await go(m.w, 'Family'); await m.w.click('.page >> text=Add someone'); await m.w.click('text=Let them see mine'); const f = m.w.locator('.entry-form .fields input'); await f.nth(0).fill('Asha'); await f.nth(1).fill('Daughter'); await f.nth(2).fill('9800000000'); await m.w.locator('.shares input').nth(5).uncheck(); await shot(m.w)('21-add-family'); await m.w.click('.entry-form .btn.primary')
await m.w.click('text=Invitation code'); const code = await m.w.innerText('.contact .big-code'); await m.w.click('text=Share on home Wi-Fi'); await m.w.waitForSelector('.switch[aria-checked=true]'); await shot(m.w)('22-family')
await m.w.click('text=See what they see'); assert.doesNotMatch(await m.w.innerText('.page'), /What Maya wrote/); step('Maya sees exactly what is shared, and history is left out')

await a.app.evaluate(({ Notification }) => { const show = Notification.prototype.show; (globalThis as { seen?: string[] }).seen = []; Notification.prototype.show = function () { (globalThis as { seen?: string[] }).seen!.push(this.title); show.call(this) } })
await go(a.w, 'Family'); await a.w.click('.page >> text=Add someone'); await a.w.click('text=See theirs'); assert.equal(await a.w.locator('.entry-form input').count(), 1, 'only the code is asked'); await a.w.locator('.entry-form input').fill(code); await a.w.click('.entry-form >> text=Connect'); await a.w.waitForSelector('text=How Maya is doing'); await a.w.waitForSelector('text=Takes now')
assert.match(await a.w.innerText('.page'), /Metformin 1000 mg/); assert.equal(await a.w.locator('.body-map').count(), 1); step('the update arrives over the home network, with no address typed')
assert.equal(await a.w.locator('.brief-sheet button:not(table button)').count(), 0, 'nothing in it opens or changes anything'); await go(a.w, 'My meds'); assert.doesNotMatch(await a.w.innerText('.page'), /Metformin/); await go(a.w, 'Today')
await go(m.w, 'Today'); await m.w.fill('.composer textarea', 'I have chest pain'); await m.w.keyboard.press('Enter'); await m.w.waitForSelector('.call.first >> text=102'); await m.w.click('[aria-label="Call Asha, 9800000000"]'); assert.equal(await m.w.innerText('.dial output'), '9800000000'); await shot(m.w)('23-dial'); await m.w.click('.dial >> text=Close'); step('a danger sign offers the ambulance and her daughter'); await shot(m.w)('23-urgent-call')
await a.w.click('.member >> text=Maya'); await a.w.click('text=Check now'); await a.w.waitForSelector('.needs >> text=Chest pain'); await go(a.w, 'Today'); await a.w.waitForSelector('.card >> text=Maya may need help'); await shot(a.w)('25-daughter-today'); await a.w.click('.card >> text=See how they are'); await a.w.waitForSelector('.needs >> text=Chest pain'); await shot(a.w)('24-daughter'); await a.w.click('text=I am calling you now'); await a.w.waitForSelector('text=You answered'); await m.w.waitForSelector('.answered-back >> text=I am calling you now'); await shot(m.w)('26-answered'); await go(a.w, 'Today'); assert.doesNotMatch(await a.w.innerText('main'), /may need help/); step('her daughter answers, Maya sees it, and the card is gone')
assert.ok(((await a.app.evaluate(() => (globalThis as { seen?: string[] }).seen)) ?? []).includes('Maya may need help')); step('a danger sign notifies the daughter')

const file = join(dir, 'update.medsis'); await m.app.evaluate(({ dialog, shell }, p) => { dialog.showSaveDialog = (async () => ({ canceled: false, filePath: p })) as never; shell.showItemInFolder = () => {} }, file); await a.app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [p] })) as never }, file)
await go(m.w, 'Family'); await m.w.click('text=Save an update file'); await m.w.waitForSelector('text=Saved. Now send it'); assert.doesNotMatch(readFileSync(file, 'latin1'), /Maya|etformin/); await go(a.w, 'Family'); await a.w.click('text=Open an update file'); await a.w.waitForSelector('text=Opened the update from Maya'); step('the sealed file opens on the far laptop')
await m.w.click('.me'); await shot(m.w)('27-settings'); await m.w.click('.who >> text=Log out'); await m.w.waitForSelector('text=Hello, Maya'); assert.match(await m.w.evaluate(async () => (await window.medsis.call('overview', [])).error ?? ''), /sign in/); await enter(m.w); step('locks and opens again')
await Promise.all([m.app, a.app].map(x => x.evaluate(({ app }) => app.exit()).catch(() => {}))); console.log('all good')
