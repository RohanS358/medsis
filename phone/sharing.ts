/** Laptop and phone, put together through the real server and a real Postgres, with a stand-in for Google. Needs Docker.
 *  node phone/sharing.ts <command that runs gradle> */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Ai } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'
import { cloud, pickAccount } from '../tests/cloud.ts'

const c = await cloud(), dir = mkdtempSync(join(tmpdir(), 'medsis-sharing-'))
let ok = false
try {
  const s = await c.up(), server = `http://127.0.0.1:${s.port}`
  const ai = { model: 'none', status: async () => ({ state: 'no-ollama', model: 'none', vision: false, voice: false }), json: async () => { throw new Error('no AI') } } as unknown as Ai
  const laptop = await createBackend({ dataDir: dir, resourcesDir: join(import.meta.dirname, '../resources'), ai, today: () => '2026-12-29', now: () => '2026-12-29T10:00', send: () => {}, server, openUrl: u => void pickAccount(u, 'maya') })
  await laptop.api.signUp('Maya', 'only-for-this', 'maya')
  laptop.api.tookDose('morning', true); laptop.api.saveEntry({ category: 'reading', data: { kind: 'Blood pressure', value: '172/98', when: '2026-12-28' } })
  laptop.api.saveContact({ name: 'Asha', relation: 'Daughter', phone: '98', shares: { warnings: true, medicines: true, reminders: true, results: true, visits: true, history: true } })
  const code = await laptop.api.linkGoogle(); await laptop.sync()
  const [cmd, ...args] = process.argv.slice(2)
  const exit = await new Promise(done => spawn(cmd, [...args, ':app:testDebugUnitTest', '--tests', '*SharingTest*', '--rerun'], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, MEDSIS_TEST_SERVER: server, MEDSIS_TEST_CODE: code } }).on('exit', done).stdout!.on('data', d => { if (/e: |FAILED|Error|Exception/.test(String(d))) process.stdout.write(d) }))
  assert.equal(exit, 0, 'the phone')
  await laptop.sync(); const o = laptop.api.overview()
  assert.deepEqual(o.reminders.taken.toSorted(), ['meal1', 'morning'], 'ticked on the phone'); assert.ok(o.history.some(e => e.data.what === 'Peanuts')); assert.ok(o.questions.some(q => q.text === 'May I travel?')); assert.equal(o.episodes.at(-1)!.what, 'Dizziness')
  assert.equal(o.docs.length, 9, 'a paper removed on the phone is gone here'); assert.equal(laptop.api.account().name, 'Maya R'); assert.equal(o.notes[0].told.reply, 'I am calling you now')
  assert.equal(o.advice.find(a => a.habit === 'walk')!.habit, 'walk'); assert.equal(o.moods.at(-1)!.mood, 'bad')
  const { rows } = await s.query('SELECT data FROM items'); assert.ok(rows.length > 15); for (const r of rows) assert.doesNotMatch(r.data.toString('latin1'), /Peanuts|Metformin|Maya/, 'the server can read nothing')
  await laptop.close(); await s.close(); ok = true
} finally { c.down(); rmSync(dir, { recursive: true, force: true }) }
console.log(ok ? 'Laptop, phone, server and family: all agree.' : 'failed'); process.exit(ok ? 0 : 1)
