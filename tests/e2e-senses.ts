/** The real app with the real models: storing by chat, a photo of a paper, a spoken question. Run: npm run test:senses */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { sentences } from '../src/main/speech.ts'
import { enter, go, launch } from './app.ts'

const shots = process.env.MEDSIS_SHOTS, only = process.argv[2]
const { app, w } = await launch(mkdtempSync(join(tmpdir(), 'medsis-senses-')), ['--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${resolve('tests/photos/eye-question.wav')}%noloop`])
await enter(w)
const errors: string[] = []; w.on('pageerror', e => errors.push(e.message))
const shot = async (n: string) => { await w.waitForTimeout(400); if (shots) await w.screenshot({ path: join(shots, n + '.png') }) }
const step = (t: string) => console.log('ok  ' + t), nav = (t: Parameters<typeof go>[1]) => go(w, t)
const ask = async (q: string) => { const n = await w.locator('.answer').count(); await w.fill('.composer textarea', q); await w.keyboard.press('Enter'); await w.waitForFunction(k => document.querySelectorAll('.answer').length > k, n, { timeout: 120000 }); return w.locator('.answer').last().innerText() }

if (!only || only === 'chat') {
  await ask('Which tablets should I take now?'); assert.doesNotMatch(await ask('tell me how to cut onions'), /metformin|losartan|atorvastatin|\d ?mg/i); step('onions, after a question about tablets, get no medicine')
  assert.match(await ask('I drink tulsi tea every evening'), /Tulsi tea/i); await shot('13-save-by-chat'); await w.click('text=Yes, save it'); await w.waitForSelector('.offer-card >> text=Saved')
  await ask('I no longer drink tulsi tea'); await w.click('text=Yes, change it'); await w.waitForFunction(() => document.querySelectorAll('.offer-card .btn.primary').length === 0); await shot('14-change-by-chat')
  await nav('About me'); await w.click('.kinds >> text=Other remedies'); await w.waitForSelector('text=Not taking it now'); step('stores and changes by chat, after a yes')
}
if (!only || only === 'photo') {
  const id = await w.evaluate(async () => { const o = (await window.medsis.call('overview', [])).ok as { docs: { id: string; title: string }[] }; const d = o.docs.find(x => /Discharge/.test(x.title))!; await window.medsis.call('removePaper', [d.id]); return d.id })
  assert.ok(id); await nav('Papers'); const t = Date.now()
  await w.setInputFiles('input[type=file]', 'tests/photos/07.jpg'); await w.waitForSelector('.copied', { timeout: 280000 }); await shot('15-photo-check')
  assert.ok(await w.locator('text=Save this paper').isDisabled(), 'cannot save before checking')
  await w.check('.sure input'); await w.click('text=Save this paper'); await w.waitForSelector('text=From a photo you checked'); step(`reads a photo in ${((Date.now() - t) / 1000).toFixed(0)}s and waits for her check`)
  await nav('My meds'); await w.click('.med-head >> text=Another paper says 500 mg'); step('the photo reaches the same rules: the metformin conflict is found')
  await w.locator('.clash li:not(.stands) .chip').click(); await w.waitForSelector('.photo-line'); await shot('16-photo-source')
}
if (!only || only === 'voice') {
  const box = () => w.inputValue('.composer textarea'), ears = () => app.evaluate(({ app: x }) => x.getAppMetrics().filter(m => m.name === 'Medsis listening').map(m => Math.round(m.memory.workingSetSize / 1024)))
  await nav('Today'); const mic = w.locator('.mic'); await mic.waitFor(); await w.evaluate(() => { const g = window as unknown as { live: { text: string; at: number; done: boolean; failed: boolean }[] }; g.live = []; window.medsis.onStream(s => { if (s.type === 'heard') g.live.push({ text: s.text, at: performance.now(), done: s.done, failed: !!s.failed }) }) })
  const t = await w.evaluate(() => performance.now()); await mic.click()
  // The bars follow the real sound.
  const loudest = w.evaluate(() => new Promise<number>(ok => { let most = 0; const t = performance.now(), look = () => { for (const b of document.querySelectorAll<HTMLElement>('.composer .bars i')) most = Math.max(most, Number(b.style.scale.split(' ')[1])); performance.now() - t < 4000 ? requestAnimationFrame(look) : ok(most) }; look() }))
  await w.waitForFunction(() => document.querySelector<HTMLTextAreaElement>('.composer textarea')!.value.length > 3, null, { timeout: 20000 }); assert.equal(await mic.getAttribute('aria-pressed'), 'true', 'still listening while the first words are on screen'); assert.equal(await w.locator('.send').count(), 0); await shot('17-voice-live'); assert.ok(await loudest > .3, 'the bars move with her voice')
  await w.waitForSelector('.mic[aria-pressed=false]', { timeout: 20000 }) // nobody pressed stop
  const heard = await box(), live = await w.evaluate(() => (window as unknown as { live: { text: string; at: number; done: boolean }[] }).live), s = (x: number) => ((x - t) / 1000).toFixed(1)
  assert.match(heard, /next .*check/i); assert.equal(await w.locator('.answer').count(), 0, 'never sent by itself'); assert.ok(live.filter(x => x.text && !x.done).length > 0); await shot('17-voice')
  step(`first words after ${s(live.find(x => x.text)!.at)}s, stopped by itself after ${s(live.at(-1)!.at)}s: "${heard}", helper ${(await ears())[0]} MB`)
  await mic.click(); await w.waitForSelector('.mic[aria-pressed=true]'); await w.waitForTimeout(1600); await mic.dispatchEvent('click'); await w.waitForSelector('.mic[aria-pressed=false]', { timeout: 10000 }); assert.ok((await box()).startsWith(heard) && (await box()).length > heard.length, 'going on keeps the words and adds to them: ' + await box()); step('she can go on after a pause, and stop it herself')
  await mic.click(); await w.waitForSelector('.mic[aria-pressed=true]'); await nav('Papers'); await nav('Today'); await w.waitForSelector('.mic[aria-pressed=false]'); step('leaving the page stops listening')
  await w.waitForTimeout(34000); assert.ok(!await w.evaluate(() => (window as unknown as { live: { failed: boolean }[] }).live.some(x => x.failed)), 'the listening never failed'); assert.deepEqual(await ears(), []); step('the listening leaves memory when quiet')
}
if (!only || only === 'aloud') {
  const helper = () => app.evaluate(({ app: x }) => x.getAppMetrics().filter(m => m.name === 'Medsis voice').map(m => Math.round(m.memory.workingSetSize / 1024)))
  await w.evaluate(() => { const g = window as unknown as { heard: { s: number; loud: number; at: number }[]; ends: number; failed: number }; g.heard = []; g.ends = 0; g.failed = 0; window.medsis.onStream(s => { if (s.type !== 'speech') return; if (s.samples && s.rate) g.heard.push({ s: s.samples.length / s.rate, loud: Math.max(...s.samples.slice(0, 60000)), at: performance.now() }); if (s.done) g.ends++; if (s.failed) g.failed++ }) })
  const heard = () => w.evaluate(() => { const g = window as unknown as { heard: { s: number; loud: number; at: number }[]; ends: number; failed: number }; return { n: g.heard.length, s: g.heard.reduce((a, x) => a + x.s, 0), quietest: Math.min(...g.heard.map(x => x.loud)), first: g.heard[0]?.at ?? 0, ends: g.ends, failed: g.failed } })
  assert.deepEqual(await helper(), [], 'the voice is not in memory until asked')
  await ask('I have chest pain'); const t = await w.evaluate(() => performance.now()); await w.locator('[aria-label="Read this aloud"]').last().click()
  await w.waitForFunction(() => (window as unknown as { ends: number }).ends > 0, null, { timeout: 60000 })
  const x = await heard(); assert.equal(x.failed, 0); assert.equal(x.n, 4); assert.ok(x.quietest > 0.05, 'not silence'); assert.ok(x.s > 7); step(`reads aloud with its own voice: ${x.s.toFixed(1)}s of speech, starting after ${((x.first - t) / 1000).toFixed(1)}s, helper ${(await helper())[0]} MB`)
  await w.locator('[aria-label="Stop reading"]').click(); await w.waitForSelector('[aria-label="Read this aloud"]'); step('stops when asked')
  await w.waitForTimeout(32000); assert.deepEqual(await helper(), []); step('the voice leaves memory when quiet')
  await w.locator('[aria-label="Read this aloud"]').last().click(); await w.waitForFunction(() => (window as unknown as { ends: number }).ends > 2, null, { timeout: 60000 }); assert.equal((await heard()).failed, 0); step('and comes back')
  // On Today the voice explains the card in its own words, one sound for each sentence of them.
  await nav('Today'); await w.locator('.listen').waitFor(); await w.waitForTimeout(500); await w.evaluate(() => { const g = window as unknown as { heard: unknown[]; ends: number }; g.heard = []; g.ends = 0 })
  const lines = sentences(await w.evaluate(async () => { const o = (await window.medsis.call('overview', [])).ok as { cards: { say: string[] }[] }; return o.cards[0].say }))
  await w.locator('.listen').click(); await w.waitForFunction(() => (window as unknown as { ends: number }).ends > 0, null, { timeout: 60000 }); const y = await heard(); assert.equal(y.failed, 0); assert.equal(y.n, lines.length); step(`explains the card on Today: "${lines.join(' ')}"`); await shot('18-explains')
}
if (!only || only === 'remind') {
  type Seen = typeof globalThis & { seen: string[] }
  await app.evaluate(({ Notification }) => { const show = Notification.prototype.show; (globalThis as Seen).seen = []; Notification.prototype.show = function () { (globalThis as Seen).seen.push(`${this.title} | ${this.body}`); show.call(this) } })
  await nav('Reminders'); const t = await w.evaluate(() => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` })
  // The last five minutes on the clock are close enough: a tablet is due for an hour.
  const h = Number(t.slice(0, 2)), box = w.locator('.when-box:popover-open'); await w.locator('.times .when-face').first().click(); await box.getByRole('button', { name: h < 12 ? 'am' : 'pm', exact: true }).click(); await box.getByRole('button', { name: String(h % 12 || 12), exact: true }).click(); await box.getByRole('button', { name: ':' + String(Math.floor(Number(t.slice(3)) / 5) * 5).padStart(2, '0') }).click(); await w.click('.switch >> text=My meds'); await shot('18-reminders')
  let seen: string[] = []
  for (let i = 0; i < 40 && !seen.some(x => /tablets/.test(x)); i++) { await w.waitForTimeout(1000); seen = await app.evaluate(() => (globalThis as Seen).seen) }
  assert.ok(seen.some(x => /^Time for your tablets \| Morning/.test(x)), seen.join()); assert.doesNotMatch(seen.join(), /losartan/i); step('a real notification appears at her time, without naming medicines')
  await nav('Today'); await w.click('.card >> text=Taken'); await w.waitForSelector('.slot.is-done'); await shot('19-today'); step('she ticks the dose off')
  await ask('remind me to call the clinic tomorrow at 10'); await w.click('text=Yes, remind me'); await nav('Reminders'); await w.waitForSelector('.entry >> text=Call the clinic'); step('sets her own reminder by chat')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
  // It says goodbye first, which takes a moment.
  let open = [true]; for (let i = 0; i < 20 && open[0]; i++) { await new Promise(r => setTimeout(r, 300)); open = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map(x => x.isVisible())) }
  assert.deepEqual(open, [false]); step('closing the window keeps reminders running')
}
assert.deepEqual(errors, []); await app.close(); console.log('all good')
