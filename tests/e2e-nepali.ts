/** Walks through every page in Nepali, and lists what is still in English. Medicine names, units, people and quotes from papers are meant to stay. */
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { enter, launch } from './app.ts'

/** `pages` or `questions`; both when left out. The two can run at the same time. */
const part = process.argv[2], shots = process.env.SHOTS ?? 'shots'; mkdirSync(shots, { recursive: true })
const { app, w } = await launch(mkdtempSync(join(tmpdir(), 'medsis-ne-')), [], { MEDSIS_SERVER: 'none', MEDSIS_PORT: String(27900 + Math.floor(Math.random() * 90)), MEDSIS_TODAY: '2026-12-30' })
const left = new Map<string, Set<string>>()
const look = async (page: string) => {
  await w.waitForTimeout(500); await w.screenshot({ path: join(shots, `${page}.png`) })
  const found = await w.evaluate(() => { const out: string[] = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n = walk.nextNode(); n; n = walk.nextNode()) if (/[A-Za-z]{3}/.test(n.nodeValue!) && !n.parentElement!.closest('script,style,.pane,[translate=no]')) out.push(n.nodeValue!.trim()); document.querySelectorAll('[title],[aria-label],[placeholder]').forEach(e => ['title', 'aria-label', 'placeholder'].forEach(a => { const v = e.getAttribute(a); if (v && /[A-Za-z]{3}/.test(v)) out.push(`@${v}`) })); return out })
  for (const t of found) if (![...left.values()].some(s => s.has(t))) left.set(page, (left.get(page) ?? new Set()).add(t))
}
try {
  await enter(w); await w.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('lang')) localStorage.setItem(k, 'ne'); localStorage.setItem('lang', 'ne') }); await w.reload()
  await w.waitForSelector('.hello, .login-in', { timeout: 30000 }); await look('home')
  if (part !== 'questions') {
  const nav = await w.locator('footer nav button:visible').count()
  for (let i = 1; i < nav; i++) {
    await w.locator('footer nav button:visible').nth(i).click(); await look(`place-${i}-0`)
    for (let k = 1, n = await w.locator('.subnav button').count(); k < n; k++) { await w.locator('.subnav button').nth(k).click(); await look(`place-${i}-${k}`) }
  }
  await w.click('footer .me'); await look('settings'); await w.locator('footer .family h2 button').first().click(); await look('family')
  }
  if (part !== 'pages')
  for (const [name, q] of [['chest', 'मेरो छाती दुख्यो'], ['meds', 'कुन औषधि खाने?'], ['sugar', 'मेरो चिनी कस्तो छ?'], ['visit', 'डाक्टरलाई कहिले भेट्ने?'], ['knee', 'देब्रे घुँडा दुख्यो'], ['stop', 'औषधि छोड्न हुन्छ?']]) {
    await w.locator('footer nav button').first().click(); await w.waitForSelector('.composer textarea'); await w.fill('.composer textarea', q); await w.press('.composer textarea', 'Enter')
    await w.waitForSelector('.answer', { timeout: 120000 }); await look(`ask-${name}`)
    if (name === 'chest') assert.ok(await w.locator('.answer.urgent .call').count(), 'a danger sign in Nepali brings the numbers to call')
  }
} finally { writeFileSync(join(shots, `left-${part ?? 'all'}.txt`), [...left].map(([p, s]) => `## ${p}\n${[...s].join('\n')}`).join('\n')); await app.close().catch(() => {}) }
