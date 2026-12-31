/** The laptop's real sharing on this computer, for the phone to find, and the other way round: node phone/family.ts <gradle command...> */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Ai } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'

const port = 47655, phone = 47656, invite = 'ABCDEFGHJKMNPQRSTVWXYZ2345678923', dir = mkdtempSync(join(tmpdir(), 'medsis-both-'))
const ai = { model: 'none', status: async () => ({ state: 'no-ollama', model: 'none', vision: false, voice: false }), json: async () => { throw new Error('no AI') } } as unknown as Ai
const base = { resourcesDir: join(import.meta.dirname, '../resources'), ai, today: () => '2026-12-29', now: () => '2026-12-29T10:00', send: () => {}, port }
const maya = await createBackend({ ...base, dataDir: join(dir, 'maya') }), asha = await createBackend({ ...base, dataDir: join(dir, 'asha') })
await maya.api.signUp('Maya', 'only-for-this', 'maya'); await asha.api.signUp('Asha', 'only-for-this', 'patient')
maya.api.saveContact({ name: 'Asha', relation: 'Daughter', phone: '98', shares: { warnings: true, medicines: true, reminders: true, results: true, visits: true, history: true } }); await maya.api.ask(null, 'I have chest pain'); await maya.api.setSharing(true)
// The phone opens its door only while its test runs.
const look = setInterval(() => { void asha.api.addPerson(invite, `127.0.0.1:${phone}`).then(() => clearInterval(look), () => {}) }, 500)
const [cmd, ...args] = process.argv.slice(2)
const p = spawn(cmd, args, { stdio: 'inherit', env: { ...process.env, MEDSIS_LAPTOP_PORT: String(port), MEDSIS_LAPTOP_CODE: maya.api.overview().contacts[0].code.replaceAll('-', ''), MEDSIS_PHONE_PORT: String(phone), MEDSIS_PHONE_CODE: invite } })
const code = await new Promise<number>(done => p.on('exit', n => done(n ?? 1)))
clearInterval(look)
try {
  assert.equal(code, 0, 'the phone'); assert.equal(maya.api.overview().episodes[0].told[0].state, 'reached', 'the laptop knows that the phone has it'); assert.equal(asha.api.people()[0].update!.episodes[0].what, 'Dizziness', "the phone's update opened on the laptop")
  console.log('Laptop and phone confirm to each other.')
} finally { maya.close(); asha.close(); rmSync(dir, { recursive: true, force: true }) }
process.exit(code)
