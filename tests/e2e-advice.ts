/** What the doctor asked, in the real app. No AI needed. Run: npm run test:advice */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { enter, go, launch } from './app.ts'

const { app, w } = await launch(mkdtempSync(join(tmpdir(), 'medsis-advice-'))), errors: string[] = []; w.on('pageerror', e => errors.push(e.message)); await enter(w)
const shots = process.env.MEDSIS_SHOTS, shot = async (n: string) => { await w.waitForTimeout(500); if (shots) await w.screenshot({ path: join(shots, n + '.png') }) }, step = (t: string) => console.log('ok  ' + t)
/** Answers whatever comes first, until the card she is meant to see is on top. */
const until = async (title: string) => { for (let i = 0; i < 12; i++) { await w.locator('.today .card').first().waitFor(); const now = await w.innerText('.today .card'); if (now.includes(title)) return; await w.evaluate(async () => { const o = (await window.medsis.call('overview', [])).ok as { cards: { key: string; answers: { id: string }[] }[] }; const c = o.cards[0]; await window.medsis.call('answerCard', [c.key, c.key.startsWith('feel') ? 'good' : c.answers.at(-1)!.id]) }); await w.reload(); await w.waitForSelector('.hello') } throw new Error('never saw: ' + title) }
/** Moves the clock of the part that decides, not of the window. */
const day = async (iso: string) => { await app.evaluate((_e, to) => { const g = globalThis as unknown as { Real?: DateConstructor; Date: DateConstructor }, Real = g.Real ??= Date, by = Real.parse(to) - Real.now(); g.Date = class extends Real { constructor(...a: unknown[]) { if (a.length) super(...a as [number]); else super(Real.now() + by) } static now() { return Real.now() + by } } as DateConstructor }, iso); await w.reload(); await w.waitForSelector('.hello') }

await day('2026-12-29T10:00') // a fixed first day: on 31 December itself, the next step would be on the same day
await until('Any muscle pain or weakness?'); await shot('60-report'); await w.click('.today .card >> text=No, none'); await w.waitForSelector('text=I wrote that down for your visit'); step('asks about what the doctor wants to hear of')
await go(w, 'Summary'); const list = w.locator('.brief-sheet section', { hasText: 'What the doctor asked' }).last(); await list.scrollIntoViewIfNeeded(); await shot('61-asked')
assert.match(await list.innerText(), /Return old and unused medicine strips[\s\S]*Report any muscle pain[\s\S]*None, on /); assert.doesNotMatch(await list.innerText(), /upset the stomach|barefoot/); step('one list, in the doctor\'s words')
await list.locator('.fact >> text=Return old and unused').click(); await w.waitForSelector('.pane .hit'); await w.keyboard.press('Escape'); step('a line opens its paper')
await list.locator('button >> text=/^Done$/').click(); await list.locator('.is-done >> text=Return old and unused').waitFor(); await list.locator('button >> text=Not done').click(); await list.locator('button >> text=/^Done$/').waitFor(); step('she ticks it off, and can take that back')
await day('2026-12-31T12:00'); await until('Return old and unused'); await shot('62-job'); await w.click('.today .card >> text=Not yet'); await w.waitForSelector('text=ask again in a week'); step('an open job is asked about, gently')
await day('2027-01-02T16:30'); await until('Did you'); await shot('66-habit'); await w.click('.today .card >> text=Not today'); await w.waitForSelector('text=Tomorrow is a new day'); step('one habit, late in the day, without scolding')
await w.click('.me'); await w.locator('.switch >> text=One good habit a day').scrollIntoViewIfNeeded(); await shot('67-switch'); await w.click('.switch >> text=One good habit a day'); assert.equal(await w.locator('.switch', { hasText: 'One good habit' }).getAttribute('aria-checked'), 'false'); step('and a switch to turn it off')
await day('2027-02-04T12:00'); await until('What time is your blood test?'); await shot('63-test'); await w.setViewportSize({ width: 430, height: 860 }); await shot('64-test-phone'); assert.ok(await w.evaluate(() => { const s = document.querySelector('.scroll')!; return s.scrollWidth <= s.clientWidth }), 'fits a phone'); await w.setViewportSize({ width: 1280, height: 860 })
await w.click('.today .card >> text=9:00 am'); await w.waitForSelector('text=Nothing to eat after 1:00 am'); step('works out when to stop eating')
await day('2027-02-08T20:30'); await until('Nothing to eat after 1:00 am'); await shot('65-nofood'); step('and says so the evening before')
assert.deepEqual(errors, []); await app.close(); console.log('all good')
