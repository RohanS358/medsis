import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Ai } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'
import { keychain } from './app.ts'
import { isLook, readLook, SHAPES, TINTS, writeLook } from '../src/shared/looks.ts'

test('the pictures are the same on the laptop and the phone', () => {
  const kt = readFileSync('phone/app/src/main/kotlin/app/medsis/phone/ui/Medicine.kt', 'utf8'), line = (name: string) => kt.split('\n').find(l => l.startsWith(`val ${name} =`))!
  assert.deepEqual([...line('SHAPES').matchAll(/"(\w+)" to "([^"]+)"/g)].map(m => [m[1], m[2]]), SHAPES.map(s => [...s]))
  assert.deepEqual([...line('TINTS').matchAll(/"(\w+)" to 0xFF(\w{6})/g)].map(m => [m[1], '#' + m[2]]), Object.entries(TINTS))
})
test('a look is written as the phone writes it, and nonsense is a bottle', () => {
  assert.equal(writeLook('oval', '', 'red'), 'oval:white'); assert.equal(writeLook('capsule', 'blue', ''), 'capsule:blue:white')
  for (const bad of ['', 'oval', 'pill:red', 'oval:plaid', 'oval:red:blue', 'capsule:red', 'constructor:red', 'oval:constructor', '<svg>:red']) assert.ok(!isLook(bad), bad)
  assert.deepEqual(readLook('dragon:constructor'), { shape: 'jar', tint: '', other: '' })
})
test('what she chose is kept, only for her medicines, and only those who see her medicines see it', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'medsis-look-')), ai = { model: 'fake', status: async () => ({ state: 'ready', model: 'fake', vision: false, voice: false }), json: async () => ({}) } as unknown as Ai
  const open = () => createBackend({ dataDir, resourcesDir: 'resources', ai, keychain, today: () => '2026-12-31', now: () => '2026-12-31T10:00', send: () => {}, port: 1 })
  let b = await open(); await b.call('signUp', ['Maya', 'tea-shop-2026', 'maya'])
  await b.call('setLook', ['Losartan', 'capsule:orange:white']); await assert.rejects(b.call('setLook', ['Aspirin', 'oval:white']), /No such/); await assert.rejects(b.call('setLook', ['Losartan', 'oval:plaid']), /No such/)
  const all = { warnings: true, medicines: true, reminders: true, results: true, visits: true, history: true }
  for (const [name, medicines] of [['Asha', true], ['Ram', false]] as const) b.api.saveContact({ name, relation: '', phone: '', shares: { ...all, medicines } })
  const sees = (n: string) => b.api.previewUpdate(b.api.overview().contacts.find(c => c.name === n)!.id).about!.looks
  assert.deepEqual(sees('Asha'), { Losartan: 'capsule:orange:white' }); assert.deepEqual(sees('Ram'), {})
  b.close(); b = await open(); assert.deepEqual(b.api.overview().looks, { Losartan: 'capsule:orange:white' }); b.close()
})
