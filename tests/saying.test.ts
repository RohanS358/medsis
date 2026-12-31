/** The voice explains a card in its own words, and never loses a dose, a time or who to call. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import type { Ai } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'
import { sentences } from '../src/main/speech.ts'
import type { Card } from '../src/shared/types.ts'

const ai = { status: async () => ({ state: 'no-ollama', model: '', vision: false, voice: false }) } as unknown as Ai
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

test('every card and warning is explained, not read out', async () => {
  let t = '2026-12-29T07:00'
  const x = await createBackend({ dataDir: mkdtempSync(join(tmpdir(), 'medsis-say-')), resourcesDir: 'resources', ai, today: () => t.slice(0, 10), now: () => t, send: () => {}, atLogin: { can: true, get: () => false, set: () => {} } }), { api } = x; after(() => x.close())
  await api.signUp('Maya', 'tea-shop-2026', 'maya')
  const seen = new Map<string, Card>(), look = () => { for (const c of api.overview().cards) seen.set(c.level === 'urgent' || c.key.startsWith('q:') ? c.title : c.key.split(':').slice(0, c.key.startsWith('setup') ? 2 : 1).join(':') + (c.key.startsWith('alert') ? c.title : ''), c) }
  look(); api.answerCard('setup:tablets', 'yes'); look(); t = '2026-12-29T17:00'; look(); t = '2026-12-29T07:00' // a habit is only asked while she is well
  for (const [category, data] of [
    ['medicine', { what: 'Amoxicillin' }], ['medicine', { what: 'Tulsi tea' }], ['medicine', { what: 'Metformin', dose: '500 mg', often: 'Once a day' }], ['medicine', { what: 'Metformin', taking: 'No' }],
    ...api.overview().medicines.filter(m => m.status !== 'current').map(m => ['medicine', { what: m.name }]),
    ['allergy', { what: 'None' }], ['allergy', { what: 'Peanuts' }], ['illness', { what: 'Tuberculosis' }], ['reading', { kind: 'Blood pressure', value: '182/104' }], ['reading', { kind: 'Blood pressure', value: '80/50' }], ...['45', '65', '200', '450', '25'].map(value => ['reading', { kind: 'Blood sugar', value }]), ['symptom', { what: 'Chest pain' }], ['symptom', { what: 'Fever' }],
  ] as [Parameters<typeof api.saveEntry>[0]['category'], Record<string, string>][]) await api.saveEntry({ category, data })
  look(); await api.ask(null, 'I have chest pain'); await api.ask(null, 'I feel dizzy')
  api.addReminder({ text: 'Call the clinic', date: '2026-12-29', time: '15:00' }); api.answerCard('feel:2026-12-29', 'bad')
  for (const at of ['2026-12-29T08:05', '2026-12-29T10:30', '2026-12-29T19:10', '2026-12-30T09:00', '2027-02-02T12:00']) { t = at; look(); const q = api.overview().cards.find(c => c.key.startsWith('q:report')); if (q) { api.answerCard(q.key, 'no'); look() } }
  const visit = api.overview().upcoming.find(u => u.id === 'visit')!.date
  for (const [n, at] of [[-1, '07:00'], [-1, '19:00'], [0, '07:00'], [2, '12:00']] as const) { t = new Date(Date.parse(visit) + n * 86400000).toISOString().slice(0, 10) + 'T' + at; look() }

  const kinds = new Set([...seen.values()].map(c => c.key.split(':')[0]))
  for (const k of ['brief', 'conflict', 'setup', 'feel', 'q', 'dose', 'late', 'own', 'check', 'alert', 'where', 'visit', 'test', 'nofood', 'habit']) assert.ok(kinds.has(k), `${k} was looked at`)
  for (const c of seen.values()) {
    const said = sentences(c.say), all = said.join(' '), name = `${c.key}: ${all}`
    if (process.env.SHOW) console.log(`\n[${c.title}]\n  ${said.join('\n  ')}`)
    assert.ok(said.length >= 2, name); assert.doesNotMatch(all, /undefined|null|NaN|\.\.|\bA M pm|\bP M am/, name)
    if (!c.key.startsWith('own:')) assert.ok(!said.some(s => plain(s) === plain(c.title)), // her own reminder is hers to word
      'not the title read out: ' + name)
    for (const m of `${c.title} ${c.detail}`.matchAll(/(\d+(?:\.\d+)?) ?mg\b(?!\/)/g)) assert.ok(all.includes(`${m[1]} milligrams`), `keeps ${m[0]}: ${name}`)
    if (c.emergency) assert.match(said.slice(0, 2).join(' '), /call the ambulance/, 'what to do comes first: ' + name)
    if (c.key.startsWith('late:')) assert.match(all, /don't take double/, name)
  }
  assert.ok([...seen.values()].filter(c => c.key.startsWith('alert:')).length >= 8, 'the warnings were looked at')
})
test('a time on a card is said with the right half of the day', () => {
  assert.deepEqual(sentences(['Tablets at 7:00 pm and 8:30 am.', 'At 12:15 am, 12:00 pm, or 18:05.']), ['Tablets at 7 P M and 8 thirty A M.', 'At 12 fifteen A M, 12 P M, or 6 oh five P M.'])
})
