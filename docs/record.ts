/** Records the real app into GIFs for the README, or into pictures and films for the web page (site/media).
 *  Run from the project folder: node docs/record.ts [name], or node docs/record.ts site [name]   (needs ffmpeg; no AI needed) */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import { enter, go, launch } from '../tests/app.ts'

const site = process.argv[2] === 'site', OUT = site ? 'site/media' : 'docs/gifs', only = process.argv[site ? 3 : 2], WIDTH = 800
mkdirSync(OUT, { recursive: true })

/** Takes pictures as fast as the app allows while `act` runs, and keeps the real time between them. */
async function record(w: Page, name: string, act: () => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'gif-')), at: number[] = []
  let on = true
  const camera = (async () => { while (on) { const t = performance.now(); await w.screenshot({ path: join(dir, `${at.length}.jpg`), type: 'jpeg', quality: 95 }); at.push(t); await w.waitForTimeout(Math.max(0, 80 - (performance.now() - t))) } })()
  try { await act() } finally { on = false; await camera }
  writeFileSync(join(dir, 'list'), at.map((t, i) => `file '${i}.jpg'\nduration ${(((at[i + 1] ?? t + 1500) - t) / 1000).toFixed(3)}`).join('\n') + `\nfile '${at.length - 1}.jpg'\n`)
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(dir, 'list'), '-vf', `fps=10,scale=${WIDTH}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`, join(OUT, name + '.gif')])
  rmSync(dir, { recursive: true }); console.log('made', name)
}
/** The same for the web page: every change the window draws, at double size, as a film. */
async function film(w: Page, name: string, act: () => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'film-')), at: number[] = [], cdp = await w.context().newCDPSession(w)
  cdp.on('Page.screencastFrame', e => { writeFileSync(join(dir, `${at.length}.jpg`), Buffer.from(e.data, 'base64')); at.push(e.metadata.timestamp!); cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {}) })
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: 2400, maxHeight: 1500 })
  const t = performance.now(); await rest(500); await act(); const end = at[0] + (performance.now() - t) / 1000; await cdp.send('Page.stopScreencast'); await cdp.detach()
  writeFileSync(join(dir, 'list'), at.map((x, i) => `file '${i}.jpg'\nduration ${Math.max(.001, (at[i + 1] ?? Math.max(end, x + .1)) - x).toFixed(3)}`).join('\n') + `\nfile '${at.length - 1}.jpg'\n`)
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(dir, 'list'), '-vf', 'fps=30,scale=1440:900:flags=lanczos', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', join(OUT, name + '.mp4')])
  rmSync(dir, { recursive: true }); console.log('made', name)
}
const { app, w } = await launch(mkdtempSync(join(tmpdir(), 'medsis-gif-')), site ? ['--force-device-scale-factor=2'] : [], { MEDSIS_MODEL: 'none' })
await w.setViewportSize({ width: 1200, height: site ? 750 : 780 })
if (site) await (await w.context().newCDPSession(w)).send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 750, deviceScaleFactor: 2, mobile: false })
await enter(w)
await w.addStyleTag({ content: '.setup { display: none !important }' })
const rest = (ms: number) => w.waitForTimeout(ms), box = '.composer textarea'
const say = async (t: string) => { await w.click(box); await w.locator(box).pressSequentially(t, { delay: 38 }); await rest(350); const n = await w.locator('.answer').count(); await w.keyboard.press('Enter'); await w.waitForFunction(k => document.querySelectorAll('.answer').length > k, n); }
const today = async () => { await go(w, 'Today'); await w.waitForFunction(() => !document.querySelector('.answer') && !!document.querySelector('.hello')); await rest(500) }
const scene = async (name: string, act: () => Promise<void>, before?: () => Promise<void>) => { if (before) await before(); if (!only || only === name) { await today(); await record(w, name, async () => { await rest(700); await act() }) } }

if (site) {
  const picture = async (name: string) => { if (only && only !== name) return; await rest(900); const png = join(tmpdir(), `medsis-${process.pid}.png`); await w.screenshot({ path: png, scale: 'device' }); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-vf', 'scale=1600:1000:flags=lanczos', '-c:v', 'libwebp', '-quality', '86', join(OUT, name + '.webp')]); rmSync(png); console.log('made', name) }
  const shot = async (name: string, act: () => Promise<void>) => { if (!only || only === name) { await today(); await film(w, name, act) } }
  const ask = (name: string, t: string, source = true, wait = 1500) => shot(name, async () => { await say(t); if (!source) return rest(3700); await rest(wait); await w.locator('.answer').last().locator('.chip').first().click(); await rest(3000) })
  for (const [p, name] of [['Today', 'today'], ['My meds', 'meds'], ['Summary', 'summary'], ['Numbers', 'numbers'], ['Papers', 'papers'], ['Calendar', 'calendar'], ['Family', 'family']] as const) { await go(w, p); await picture(name) }
  await go(w, 'Today'); const theme = await w.evaluate(() => { const was = document.documentElement.dataset.theme; document.documentElement.dataset.theme = 'dark'; return was }); await picture('today-dark'); await w.evaluate(t => { if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme }, theme)
  await ask('dose', 'How much metformin should I take?'); await ask('paper', 'Why does the hospital paper say metformin 500?', true, 2200); await ask('visit', 'When is my next visit?')
  await ask('twice', 'I took my tablets twice', false); await ask('stopped', 'I took amlodipine today', false); await ask('took', 'I took my tablets, my pressure was 172/98', false)
  await shot('knee', async () => { await w.click('.quick >> text=Not feeling well?'); await rest(1100); await w.click('.unwell >> text=Pain >> nth=0'); await rest(1100); await w.locator('.press[aria-label="left knee"]').click(); await rest(1200); await w.click('.pain-kind >> text=Dull ache'); await rest(3000) })
  await app.close(); process.exit(0)
}

await scene('which-paper', async () => { await say('Why does the hospital paper say metformin 500?'); await rest(2600); await w.locator('.answer').last().locator('.chip').first().click(); await rest(3200) })
await scene('tour', async () => { for (const p of ['My meds', 'Summary', 'Numbers', 'Papers', 'Calendar', 'Family'] as const) { await go(w, p); await rest(1700) } })
await scene('where-it-hurts', async () => { await w.click('.quick >> text=Not feeling well?'); await rest(1100); await w.click('.unwell >> text=Pain >> nth=0'); await rest(1000); await w.locator('.press[aria-label="left knee"]').click(); await rest(1100); await w.click('.pain .seg >> text=Back'); await rest(700); await w.locator('.press[aria-label="lower back"]').click(); await rest(900); await w.click('.pain-kind >> text=Dull ache'); await rest(2400) })
await scene('chest-pain', async () => {
  await say('I have pain in my chest since this morning'); await w.waitForSelector('.call.first'); await rest(2600)
  for (const t of ['Yes, I called', 'Very strong', 'Some minutes', 'Walking, working', 'A few times']) { await w.click(`.care-ask >> text=${t}`); await rest(1000) }
  await rest(700); await go(w, 'Summary'); await w.locator('.happened').scrollIntoViewIfNeeded(); await rest(500); await w.click('.happened summary >> nth=0'); await rest(2600)
}, async () => { await today(); await say("my daughter Asha's number is 9800000000"); await w.click('text=Yes, save it'); await rest(600) })
await scene('dangerous-doses', async () => { await say('I took my tablets twice'); await rest(2800); await say('I took amlodipine today'); await rest(3000) })
await app.close()
