/** The three quick buttons under the talk box, in the real app No AI needed. Run: npm run test:quick */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { enter, go, launch } from './app.ts'

const shots = process.env.MEDSIS_SHOTS, step = (t: string) => console.log('ok  ' + t), { app, w } = await launch(mkdtempSync(join(tmpdir(), 'medsis-quick-')), ['--use-fake-device-for-media-stream'])
const errors: string[] = []; w.on('pageerror', e => errors.push(e.message)); w.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
const shot = async (n: string) => { await w.waitForTimeout(450); if (shots) await w.screenshot({ path: join(shots, n + '.png') }) }
const home = async () => { await go(w, 'Today'); await w.waitForSelector('.quick') }, fits = async (what: string) => assert.ok(await w.evaluate(() => document.querySelector('.scroll')!.scrollWidth <= document.querySelector('.scroll')!.clientWidth), what)
await enter(w); await home(); assert.equal(await w.locator('.quick button').count(), 3); await shot('50-quick')

await w.click('.quick >> text=Not feeling well?'); await w.waitForSelector('.unwell'); assert.equal(await w.locator('.unwell .tile b').first().innerText(), 'Pain'); await shot('51-unwell')
await w.click('.unwell >> text=Pain >> nth=0'); await w.waitForSelector('.pain'); await w.locator('.press[aria-label="left knee"]').click(); await w.waitForSelector('.pain-kind h2:text-is("Left knee")'); await shot('52-knee')
const [knee, body] = await w.evaluate(() => ['.press[aria-label="left knee"]', '.pain .figure-map'].map(s => { const r = document.querySelector(s)!.getBoundingClientRect(); return r.left + r.width / 2 })); assert.ok(knee > body, 'facing her, her left is on the right')
await w.click('.pain .seg >> text=Back'); const [behind, mid] = await w.evaluate(() => ['.press[aria-label="left calf"]', '.pain .figure-map'].map(s => { const r = document.querySelector(s)!.getBoundingClientRect(); return r.left + r.width / 2 })); assert.ok(behind < mid, 'from behind, left is left')
await w.locator('.press[aria-label="lower back"]').click(); await shot('53-back'); await w.click('.pain-kind >> text=Dull ache'); await w.waitForSelector('.care-ask'); assert.match(await w.innerText('.bubble'), /dull pain in my lower back/); await shot('54-told'); step('shows where it hurts, and it is written down')
await home(); await w.click('.quick >> text=Not feeling well?'); assert.equal(await w.locator('.unwell .tile b').nth(1).innerText(), 'Lower back pain'); await shot('55-recent'); step('what she had lately is offered first')
await w.click('.unwell >> text=Pain >> nth=0'); await w.locator('.press[aria-label="left arm"]').click(); await w.click('.pain-kind >> text=Pressing, tight'); await w.waitForSelector('.care-answers >> text=My chest too'); await shot('56-arm'); await w.click('.care-answers >> text=My chest too'); await w.waitForSelector('.answer.urgent .call.first'); step('a pain that can be serious leads to help')
await home(); await w.click('.quick >> text=Not feeling well?'); await w.click('.unwell >> text=Something else'); await w.waitForFunction(() => document.activeElement?.matches('.composer textarea')); step('or she just says it')

const [chooser] = await Promise.all([w.waitForEvent('filechooser'), w.click('.quick >> text=Upload a document')]); assert.ok(chooser); step('one press opens the file manager')
assert.equal(await w.evaluate(() => navigator.mediaDevices.getUserMedia({ video: true }).then(() => 'on', () => 'blocked')), 'blocked'); step('the camera stays blocked')
const id = await w.evaluate(async () => { const o = (await window.medsis.call('overview', [])).ok as { docs: { id: string; date: string; title: string }[] }; const d = o.docs.find(x => x.date === '2026-05-12' && /visit/i.test(x.title))!; await window.medsis.call('removePaper', [d.id]); return d.id }); assert.ok(id)
await w.setInputFiles('.quick input[type=file]', 'resources/documents/05_visit_note_2026-05-12.pdf'); await w.waitForSelector('.papers'); await w.waitForFunction(() => document.querySelectorAll('.papers li').length === 10); step('adds a file straight from the home page')
await home(); if ((await w.evaluate(async () => (await window.medsis.call('aiStatus', [])).ok as { vision: boolean })).vision) { await w.setInputFiles('.quick input[type=file]', 'tests/photos/05.jpg'); await w.waitForSelector('text=Does it match?'); await w.waitForSelector('.photo'); await w.click("text=Don't keep this photo"); await w.waitForSelector('.quick'); step('a photo waits for her check') } else console.log('    photo not tried: the AI is not running')

await w.click('.quick >> text=Call for help'); await w.waitForSelector('.answer.urgent .call.first >> text=102'); await w.waitForSelector('.care-done'); assert.match(await w.innerText('.answer.urgent'), /nobody else to tell yet/, 'never says it told someone when there is nobody'); await shot('59-help'); await w.click('text=That was a mistake'); await w.waitForSelector('text=Taken back'); step('one press for help, and a way back')
const looks = await w.evaluate(() => [...document.querySelectorAll('nav button:not(.on, .narrow), .recents h2 > :first-child')].map(x => { const c = getComputedStyle(x); return [c.fontSize, c.fontWeight, c.color, x.getBoundingClientRect().height, x.querySelector('svg')!.getBoundingClientRect().left].join() })); assert.equal(looks.length, 5); assert.equal(new Set(looks).size, 1, `Chats and Family look like the places above them: ${looks.join(' | ')}`)
await go(w, 'Reminders'); await w.locator('.times .when-face').first().click(); for (const name of ['11', ':20']) await w.locator('.when-box:popover-open').getByRole('button', { name, exact: true }).click()
await w.waitForFunction(() => document.querySelector('.times .when-face')!.textContent === '11:20 am'); step('a tablet moved past the next one: the clock stays open until the minutes')
await w.setViewportSize({ width: 430, height: 860 }); await home(); await fits('home'); await shot('60-quick-phone'); await w.click('.quick >> text=Not feeling well?'); await fits('unwell'); await w.click('.unwell >> text=Pain >> nth=0'); await w.locator('.press[aria-label="right foot"]').click(); await fits('pain'); await w.waitForTimeout(900); assert.ok(await w.evaluate(() => { const r = document.querySelector('.pain-kind .strong')!.getBoundingClientRect(), f = document.querySelector('footer')!.getBoundingClientRect(); return r.bottom <= f.top + 1 }), 'the kinds come into view'); await shot('61-pain-phone'); step('fits a phone')
await w.setViewportSize({ width: 1280, height: 860 }); await w.evaluate(() => { document.documentElement.dataset.theme = 'dark' }); await shot('62-pain-dark')
assert.deepEqual(errors, []); await app.close(); console.log('all good')
