/** Emergencies called by their name. The phone reads the same sentences. */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import type { Ai } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'
import { symptomsIn } from '../src/main/history.ts'

const T = JSON.parse(readFileSync(new URL('./emergency.json', import.meta.url), 'utf8')) as { now: { [said: string]: string }; not: string[] }
let asked = 0
const ai = { model: 'fake', status: async () => ({ state: 'ready', model: 'fake', vision: false }), json: async () => { asked++; throw new Error('no AI') } } as unknown as Ai
test('help comes at once, without the AI', async () => {
  const b = await createBackend({ dataDir: mkdtempSync(join(tmpdir(), 'medsis-em-')), resourcesDir: 'resources', ai, today: () => '2026-12-29', now: () => '2026-12-29T10:00', send: () => {} }); after(() => b.close()); await b.api.signUp('Maya', 'tea-shop-2026', 'maya')
  for (const [q, name] of Object.entries(T.now)) { assert.equal(symptomsIn(q, [], []).find(s => s.urgent)?.name, name, q); const m = b.api.messages(await b.api.ask(null, q)).at(-1)!; assert.equal(m.kind, 'urgent', q); assert.equal(m.call, 'ambulance', q) }
  assert.equal(asked, 0)
})
test('stories, fears and other words do not', () => { const names = new Set(Object.values(T.now)); for (const q of T.not) assert.ok(!symptomsIn(q, [], []).some(s => names.has(s.name)), q) })
