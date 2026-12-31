/** Drives the real, built app like Maya would. Run: npm run test:e2e   Screenshots go to MEDSIS_SHOTS if set. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { enter, go, launch } from './app.ts'

const data = mkdtempSync(join(tmpdir(), 'medsis-e2e-')), shots = process.env.MEDSIS_SHOTS
const start = async () => { const x = await launch(data); await enter(x.w); return x }
let { app, w } = await start()
const errors: string[] = []
w.on('pageerror', e => errors.push(e.message)); w.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
const shot = async (n: string) => { await w.waitForTimeout(400); if (shots) await w.screenshot({ path: join(shots, n + '.png') }) }
const nav = (t: Parameters<typeof go>[1]) => go(w, t)
const step = (t: string) => console.log('ok  ' + t)

assert.match(await w.innerText('.card h2'), /disagree about metformin/); await w.click('.card >> text="OK"'); await w.click('.card >> text=Not now'); await w.waitForSelector('.faces'); await shot('1-home'); await w.click('.card >> text=Good'); await w.waitForSelector('text=Lovely to hear'); step('leads with one card at a time')
const ask = async (q: string) => { await nav('Today'); await w.waitForFunction(() => !document.querySelector('.answer') && !!document.querySelector('.hello') && !document.documentElement.classList.contains('gliding')); await w.fill('.composer textarea', q); const t = Date.now(); await w.keyboard.press('Enter'); await w.waitForSelector('.answer', { timeout: 120000 }); return { text: await w.innerText('.answer'), s: (Date.now() - t) / 1000 } }
let a = await ask('How much metformin should I take?')
assert.match(a.text, /1000 mg twice daily/); step(`answers from her papers in ${a.s.toFixed(1)}s`)
await w.locator('.answer .chip').first().click(); await w.waitForSelector('.pane .hit'); await w.waitForTimeout(900); await shot('2-answer')
assert.ok(await w.locator('.pane canvas').evaluate((c: HTMLCanvasElement) => { const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; let dark = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] && d[i] < 90) dark++; return dark > 2000 }), 'the paper is drawn'); step('shows the marked line in the original paper')
a = await ask('I have chest pain'); assert.match(a.text, /Get help now/); assert.ok(a.s < 3); step('danger sign answered at once'); await shot('3-urgent')
a = await ask('What is my blood type?'); assert.match(a.text, /won't guess/); await w.click('text=Ask the doctor this'); await w.waitForSelector('text=On your list for the doctor'); step('says it does not know, and keeps the question'); assert.equal(await w.locator('.recent').count(), 3); await w.click('.recents >> text=I have chest pain'); await w.waitForSelector('.answer.urgent'); step('chats stay in the sidebar and open again'); await shot('4-unknown'); await w.hover('.recents >> text=Chats'); await shot('4b-chats-hover'); await w.click('[aria-label="New chat"]'); await w.waitForSelector('.hello'); await w.waitForFunction(() => document.activeElement?.matches('.composer textarea')); step('the plus starts a new chat, ready to type')

await nav('My meds'); await shot('5-medicines'); await w.click('.med-head >> text=Another paper says 500 mg'); await w.waitForSelector('.med:has-text("Metformin") .clash >> text=On your list for the doctor'); await shot('5b-clash')
await w.click('.clash >> text=See the list'); await w.waitForSelector('.questions li:has-text("metformin")'); await nav('My meds'); await w.click('.med-head >> text=Metformin'); await w.click('.clash >> text=I have asked'); await w.waitForSelector('text=You asked your doctor about'); assert.equal(await w.locator('text=Another paper says').count(), 0); await shot('5c-clash-asked')
await w.click('.clash >> text=Write down the answer'); await w.waitForSelector('.questions li.done:has-text("metformin")'); await nav('My meds'); await w.click('.med-head >> text=Metformin'); await w.click('.clash >> text=Not asked yet'); await w.waitForSelector('text=Another paper says 500 mg'); await w.setViewportSize({ width: 430, height: 860 }); await w.locator('.clash').scrollIntoViewIfNeeded(); assert.ok(await w.evaluate(() => document.querySelector('.page')!.scrollWidth <= document.querySelector('.page')!.clientWidth + 1)); await shot('5d-clash-phone'); await w.setViewportSize({ width: 1280, height: 860 }); step('two papers that disagree: said on the tablet itself, and closed once the doctor is asked'); await nav('Old strips')
for (const s of ['Amlodipine 5 mg', 'Metformin 500 mg', 'Atorvastatin 20 mg']) { await w.fill('.drawer input', s); await w.keyboard.press('Enter'); await w.waitForSelector(`.foil:text-is("${s}")`) }
assert.equal(await w.locator('.pile.back .foil').count(), 1); assert.equal(await w.locator('.pile.ask .foil').count(), 1); step('sorts old strips'); await shot('5-strips')
await nav('Numbers'); assert.equal(await w.locator('.plot').count(), 4); await shot('6-results')
await nav('Papers'); await w.locator('.papers button').nth(5).click(); await w.waitForSelector('text=What to do', { timeout: 120000 }); assert.match(await w.innerText('.reader-text'), /Amlodipine: Stopped/); await w.locator('.pick >> text=Amlodipine: Stopped').click(); await shot('7-paper'); step('explains a paper')

await nav('About me'); await w.fill('.own-words textarea', 'my father had a heart attack, my calves have been aching since last week'); await w.click('[aria-label="Tell Medsis"]'); await w.waitForSelector('.drafts', { timeout: 120000 })
await shot('8-own-words')
while (await w.locator('.drafts .btn.primary').count()) { const n = await w.locator('.drafts form').count(); await w.locator('.drafts .btn.primary').first().click(); await w.waitForFunction(k => document.querySelectorAll('.drafts form').length < k, n) }
await w.waitForSelector('.alert >> text=report this'); assert.match(await w.innerText('.scroll'), /Father: heart attack/i); step('sorts her own words and links them to her papers'); await shot('9-history')
await w.click('.kinds >> text=How I feel'); await w.locator('.entry .icon >> nth=0').click(); await w.locator('.entry-form input').nth(1).fill('two weeks ago'); await w.click('text=Save changes'); await w.waitForSelector('text=two weeks ago'); step('changes an entry')
await nav('Summary'); assert.match(await w.innerText('.questions li >> nth=0'), /chest pain|calves|aching|father/i); await shot('10-visit')

assert.equal(await w.evaluate(() => fetch('https://example.com').then(() => 'reached', () => 'blocked')), 'blocked'); step('the window cannot reach the internet')
errors.splice(0, errors.length, ...errors.filter(e => !/example\.com|Failed to load resource|ERR_BLOCKED/.test(e)))
await app.close(); ({ app, w } = await launch(data)); await w.waitForSelector('.hello, .login-in'); assert.equal(await w.locator('.login-in').count(), 0); step('a restart does not ask for the password again'); await nav('About me'); await w.click('.kinds >> text=How I feel'); await w.waitForSelector('text=two weeks ago'); step('everything is still there after a restart')
await nav('Today'); assert.equal(await w.locator('.glance').count(), 0); await w.click('.me'); await w.click('.choices >> text=Technical'); await nav('Today'); await w.waitForSelector('text=Latest numbers'); await shot('11-technical'); await w.click('.me'); await w.click('.choices >> text=Simple'); step('shows more, or less, as she chooses')
for (const [width, side] of [[1280, true], [430, false]] as const) {
  await w.setViewportSize({ width, height: 860 }); assert.equal(await w.locator('footer').evaluate(e => e.getBoundingClientRect().left === 0 && e.getBoundingClientRect().width < 400 && e.getBoundingClientRect().height > 700), side)
  for (const t of ['Today', 'My meds', 'Summary', 'Numbers', 'About me', 'Calendar'] as const) { await nav(t); assert.ok(await w.evaluate(() => document.querySelector('.scroll')!.scrollWidth <= document.querySelector('.scroll')!.clientWidth), `${t} fits ${width}`) }
}
await shot('12-phone'); step('a sidebar on a wide window, a bottom bar on a narrow one')
await w.setViewportSize({ width: 820, height: 640 }); await w.click('.me'); await w.click('.choices >> text="Large"'); await shot('12-small-window-large-text')
if (process.platform === 'linux') {
  const mb = (pid: string) => { const f = `/proc/${pid}/smaps_rollup`; return existsSync(f) ? Number(readFileSync(f, 'utf8').match(/Pss:\s+(\d+)/)?.[1] ?? 0) / 1024 : 0 }
  const pids = await app.evaluate(({ app: x }) => x.getAppMetrics().map(m => String(m.pid)))
  console.log(`    app memory ${pids.reduce((n, p) => n + mb(p), 0).toFixed(0)} MB`)
}
await w.click('.me'); await w.click('fieldset:has-text("Lock by itself") >> text=5 minutes'); await w.waitForTimeout(300); await app.close(); ({ app, w } = await launch(data)); await w.waitForSelector('.hello, .login-in'); await w.waitForSelector('.login-in'); step('with "lock by itself" on, a restart asks for the password')
assert.deepEqual(errors, []); await app.close(); console.log('all good')
