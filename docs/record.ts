/** Records the real app into GIFs for the README. Run from the project folder: node docs/record.ts [name]   (needs ffmpeg; no AI needed) */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import { enter, go, launch } from '../tests/app.ts'

const OUT = 'docs/gifs', only = process.argv[2], WIDTH = 800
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
const { app, w } = await launch(mkdtempSync(join(tmpdir(), 'medsis-gif-')), [], { MEDSIS_MODEL: 'none', MEDSIS_TODAY: '2026-12-28' })
await w.setViewportSize({ width: 1200, height: 780 }); await enter(w)
await w.addStyleTag({ content: '.setup { display: none !important }' })
const rest = (ms: number) => w.waitForTimeout(ms), box = '.composer textarea'
const say = async (t: string) => { await w.click(box); await w.locator(box).pressSequentially(t, { delay: 38 }); await rest(350); const n = await w.locator('.answer').count(); await w.keyboard.press('Enter'); await w.waitForFunction(k => document.querySelectorAll('.answer').length > k, n); }
const today = async () => { await go(w, 'Today'); await w.waitForFunction(() => !document.querySelector('.answer') && !!document.querySelector('.hello')); await rest(500) }
const scene = async (name: string, act: () => Promise<void>, before?: () => Promise<void>) => { if (before) await before(); if (!only || only === name) { await today(); await record(w, name, async () => { await rest(700); await act() }) } }

await scene('which-paper', async () => { await say('Why does the hospital paper say metformin 500?'); await rest(2600); await w.locator('.answer').last().locator('.chip').first().click(); await rest(3200) })
await scene('chest-pain', async () => {
  await say('I have pain in my chest since this morning'); await w.waitForSelector('.call.first'); await rest(2600)
  for (const t of ['Yes, I called', 'Very strong', 'Some minutes', 'Walking, working', 'A few times']) { await w.click(`.care-ask >> text=${t}`); await rest(1000) }
  await rest(700); await go(w, 'Summary'); await w.locator('.happened').scrollIntoViewIfNeeded(); await rest(500); await w.click('.happened summary >> nth=0'); await rest(2600)
}, async () => { await today(); await say("my daughter Asha's number is 9800000000"); await w.click('text=Yes, save it'); await rest(600) })
await scene('dangerous-doses', async () => { await say('I took my tablets twice'); await rest(2800); await say('I took amlodipine today'); await rest(3000) })
await scene('tour', async () => { for (const p of ['My meds', 'Summary', 'Numbers', 'Papers', 'Calendar', 'Family'] as const) { await go(w, p); await rest(1700) } })
await scene('where-it-hurts', async () => { await w.click('.quick >> text=Not feeling well?'); await rest(1100); await w.click('.unwell >> text=Pain >> nth=0'); await rest(1000); await w.locator('.press[aria-label="left knee"]').click(); await rest(1100); await w.click('.pain .seg >> text=Back'); await rest(700); await w.locator('.press[aria-label="lower back"]').click(); await rest(900); await w.click('.pain-kind >> text=Dull ache'); await rest(2400) })
await app.close()
