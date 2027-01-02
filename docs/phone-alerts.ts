/** Films the card, notifications and widgets "outside the app" from phone/ui.html, into docs/gifs/phone-alerts.gif.
 *  Run from the project folder: node docs/phone-alerts.ts   (needs ffmpeg and Chrome, or MEDSIS_CHROME with the path of a Chromium) */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'

const own = process.env.MEDSIS_CHROME, b = await chromium.launch(own ? { executablePath: own } : { channel: 'chrome' })
const w = await b.newPage({ viewport: { width: 1100, height: 960 }, deviceScaleFactor: 2 }), dir = mkdtempSync(join(tmpdir(), 'alert-')), list: string[] = []
await w.goto('file://' + resolve('phone/ui.html')); await w.click('[data-scene="Widgets"]')
// The state of the scene "Widgets" (a long streak, 8:35), seen from outside the app with the card up.
await w.evaluate("S.stage='outside';S.over=true;render()"); await w.waitForTimeout(900)
const keep = async (seconds: number) => { const f = join(dir, `${list.length}.png`); await w.locator('.phone').first().screenshot({ path: f }); list.push(`file '${f}'\nduration ${seconds}`) }
await keep(1.8); await w.click('[aria-label="Remind me later"]'); await w.waitForTimeout(700); await keep(1.9)
await w.click('[aria-label="Remind me later"]'); await w.waitForTimeout(700); await keep(.9)
await w.locator('[aria-label="I took it"]').first().click(); await w.waitForTimeout(900); await keep(2); await keep(2.2)
await b.close()
writeFileSync(join(dir, 'list'), list.join('\n') + `\nfile '${join(dir, `${list.length - 1}.png`)}'\n`)
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(dir, 'list'), '-vf', 'fps=10,scale=384:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=200[p];[b][p]paletteuse=dither=none', 'docs/gifs/phone-alerts.gif'])
rmSync(dir, { recursive: true }); console.log('made phone-alerts')
