/** The day in the corner, in the real app: connecting a phone step by step, then the streak and the fire. Needs Docker. Run: npm run test:streak */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { openItem, sealItem, unwrapKey } from '../src/main/online.ts'
import { addDays, localMinute } from '../src/shared/dates.ts'
import { enter, go, launch } from './app.ts'
import { cloud, pickAccount } from './cloud.ts'

const shots = process.env.MEDSIS_SHOTS, step = (t: string) => console.log('ok  ' + t), net = await cloud(), errors: string[] = []
const server = await net.up().catch(e => { net.down(); throw e }), url = `http://127.0.0.1:${server.port}`
const { app, w } = await launch(mkdtempSync(join(tmpdir(), 'medsis-streak-')), [], { MEDSIS_SERVER: url }).catch(async e => { await server.close(); net.down(); throw e })
w.setDefaultTimeout(15000); w.on('pageerror', e => errors.push(e.message))
const shot = async (n: string) => { await w.waitForTimeout(600); if (shots) await w.screenshot({ path: join(shots, n + '.png') }) }
const part = () => w.evaluate(() => Number(getComputedStyle(document.querySelector('.streak .fire')!).getPropertyValue('--part')))
const closed = async () => { await w.keyboard.press('Escape'); await w.waitForSelector('.streak-card', { state: 'hidden' }) }
/** The button may lie on nothing that can be pressed or typed in. */
const free = (what: string) => w.evaluate(() => { const s = document.querySelector('.streak')!.getBoundingClientRect(); if (!s.width) return []; return [...document.querySelectorAll('.composer, .quick button, footer, .note button')].filter(x => { const r = x.getBoundingClientRect(); return r.width && r.left < s.right && r.right > s.left && r.top < s.bottom && r.bottom > s.top }).map(x => x.className || x.textContent) }).then(x => assert.deepEqual(x, [], what))
const fits = async (n: string) => {
  for (const [width, height] of [[430, 860], [900, 700], [1280, 860]] as const) {
    await w.setViewportSize({ width, height }); await go(w, 'Today'); await w.waitForSelector('.quick'); await shot(`${n}-home-${width}`); await free(`home ${width}`)
    await w.click('.streak'); await w.waitForSelector('.streak-card:popover-open'); await shot(`${n}-open-${width}`)
    assert.deepEqual(await w.evaluate(() => { const r = document.querySelector('.streak-card')!.getBoundingClientRect(); return [r.left >= 0, r.top >= 0, r.right <= innerWidth, r.bottom <= document.querySelector('.streak')!.getBoundingClientRect().top] }), [true, true, true, true], `the card fits ${width}`); await closed()
    await w.fill('.composer textarea', 'what is my blood pressure'); const asks = await w.locator('.connect').count(), gone = async (when: string) => { if (asks) assert.equal(await w.locator('.streak').isVisible(), false, `gone ${when}`) }; await gone('while she types'); await w.keyboard.press('Enter'); await w.waitForSelector('.answer'); await shot(`${n}-talk-${width}`); await gone('in a talk'); if (asks) { for (const p of ['Calendar', 'Summary', 'My meds'] as const) { await go(w, p); await gone(`on ${p}`) } } if (!asks) await free(`talk ${width}`)
  }
}
try {
  await enter(w); await w.waitForSelector('.streak >> text=Connect your phone'); await fits('70-connect'); step('without a phone it asks to connect one, and is only at home')
  await go(w, 'Today'); await w.waitForSelector('.quick'); await w.click('.streak'); await w.waitForSelector('.connect >> text=Step 1 of 3'); await w.click('text=It is on my phone'); await w.waitForSelector('.connect >> text=Step 2 of 3'); await shot('71-google')
  let asked = ''
  const press = async () => { await app.evaluate(({ shell }) => { shell.openExternal = async (u: string) => { (globalThis as any).asked = u } }); await w.click('.connect >> text=Continue with Google'); await w.waitForSelector('.connect >> text=Finish in your browser'); for (let i = 0; i < 50 && !asked; i++) { asked = await app.evaluate(() => { const g = globalThis as any, u = g.asked ?? ''; g.asked = ''; return u as string }); await wait(100) } const u = asked; asked = ''; assert.match(u, /^https:\/\/accounts\.google\.com\//); return u }
  await press(); await w.click('.connect >> text=Cancel'); await w.waitForSelector('.connect >> text=Continue with Google'); assert.equal(await w.locator('.connect .error').count(), 0); step('Google can be stopped, and tried again')
  await pickAccount(await press(), 'maya'); await w.waitForSelector('.connect .big-code'); const code = await w.innerText('.connect .big-code'); await shot('72-code')
  await closed(); await w.click('.streak'); assert.equal(await w.innerText('.connect .big-code'), code, 'closing the card does not lose the code')
  await w.click('.connect >> text=I have written it down'); await w.waitForSelector('.connect >> text=Waiting for your phone'); assert.match(await w.innerText('.connect ol'), /I already use Medsis[\s\S]*maya@example\.com/); await shot('73-on-the-phone'); step('links this laptop, gives the code, and says what to press on the phone')

  // The phone: the same sign-in, the code she typed, and the lines it writes each day.
  const { createHash, randomBytes } = await import('node:crypto'), verifier = randomBytes(48).toString('base64url')
  const ask = async (path: string, body: object, token = '') => { const r = await fetch(url + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-medsis-do': 'POST', ...(token ? { 'x-medsis-session': token } : {}) }, body: JSON.stringify(body) }), o = await r.json() as any; assert.ok(r.ok, JSON.stringify(o)); return o }
  const me = await ask('/login', { code: `maya~n~${createHash('sha256').update(verifier).digest('base64url')}`, verifier, nonce: 'n', redirect: 'http://127.0.0.1:1' }), { key } = await unwrapKey(me.wrapped, code)
  const got = await ask('/sync', { since: 0, items: [] }, me.token); assert.ok(got.items.some((x: any) => openItem(key, x).tbl === 'paper'), 'the code opens her papers on the phone')
  const today = localMinute().slice(0, 10), care = (k: string, answer: string) => ({ ...sealItem(key, { tbl: 'care', key: JSON.stringify([k]), row: { key: k, answer, at: localMinute() } }), at: Date.now() })
  await ask('/sync', { since: got.seq, items: [...Array.from({ length: 12 }, (_, i) => care(`day:${addDays(today, -i - 1)}`, i === 1 ? 'forgiven' : 'kept')), care(`stepgoal:${today}`, '3000'), care(`steps:${today}`, '2140'), care(`sleep:${today}`, '432'), care(`pulse:${today}`, '71'), care(`habit:sugar:${today}`, 'yes'), care(`habit:salt:${today}`, 'yes')] }, me.token)
  await w.waitForSelector('.streak .fire', { timeout: 75000 }); await w.waitForSelector('text=Your phone is connected'); assert.equal(await w.innerText('.streak'), '11'); assert.equal(await part(), 2 / 8); step('the phone arrives by itself, and the streak takes its place')
  assert.equal(await w.getAttribute('.streak', 'aria-label'), '11 days in a row. 2 of 8 done today'); if (!await w.locator('.streak-card:popover-open').count()) await w.click('.streak')
  await w.waitForSelector('.streak-card:popover-open'); assert.match((await w.innerText('.streak-card')).replace(/\s+/g, ' '), /11 days in a row.*2,140 of 3,000 steps.*7 h 12 min sleep.*71 pulse/); await shot('74-streak')
  await w.evaluate(() => { document.documentElement.dataset.theme = 'dark' }); await shot('75-streak-dark'); await w.evaluate(() => { document.documentElement.dataset.theme = 'light' }); await closed()
  await w.evaluate(async () => { await window.medsis.call('tookDose', ['morning', true]); dispatchEvent(new Event('focus')) }); await w.waitForFunction(() => document.querySelectorAll('.aims .done').length === 3); assert.equal(await part(), 3 / 8); step('a tablet ticked here feeds the fire at once')
  await fits('76-streak'); step('it fits every window, and covers nothing she needs')
  assert.deepEqual(errors, []); console.log('all good')
} finally { await app.close(); await server.close(); net.down() }
