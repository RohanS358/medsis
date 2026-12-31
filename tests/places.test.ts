/** Showing where it hurts: every place and kind on the picture is understood, nothing serious is missed, and nothing harmless raises an alarm. */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import type { Ai } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'
import { KINDS, painSentence } from '../src/shared/places.ts'
import { story } from '../src/shared/episodes.ts'

const ai = { model: 'fake', status: async () => ({ state: 'ready', model: 'fake', vision: false, voice: false }), json: async () => { throw new Error('the AI must not be needed') } } as unknown as Ai
const person = async (role: 'maya' | 'patient' = 'maya') => {
  let t = '2026-12-29T10:00'
  const x = await createBackend({ dataDir: mkdtempSync(join(tmpdir(), 'medsis-place-')), resourcesDir: 'resources', ai, today: () => t.slice(0, 10), now: () => t, send: () => {} })
  await x.api.signUp('Maya', 'tea-shop-2026', role); after(() => x.close())
  return { api: x.api, at: (n: string) => { t = n }, say: async (q: string) => x.api.messages(await x.api.ask(null, q)).at(-1)!, last: () => x.api.overview().episodes.at(-1)! }
}
/** Read from the picture itself, so a new place there is tested too. */
const drawn = [...new Set([...readFileSync('src/renderer/src/Pain.tsx', 'utf8').matchAll(/\['([a-z ]+)', '\d/g)].map(m => m[1])), 'eye', 'ear', 'tooth', 'jaw', 'face']
const MIDDLE = ['head', 'throat', 'neck', 'chest', 'upper belly', 'lower belly', 'upper back', 'lower back', 'eye', 'ear', 'tooth', 'jaw', 'face']

test('every place and every kind of pain is understood by rule, and named the same each time', async () => {
  const m = await person(); let n = 0; assert.ok(drawn.length >= 20, drawn.join())
  for (const part of drawn) for (const place of MIDDLE.includes(part) ? [part] : [`left ${part}`, `right ${part}`]) for (const k of KINDS) {
    const q = painSentence(place, k.id), r = await m.say(q), e = m.last(); n++
    const serious = part === 'chest' || (k.id === 'sudden' && /head|face|neck|belly|back/.test(part))
    assert.equal(r.kind, serious ? 'urgent' : 'rule', q); assert.equal(e.id, r.care, q); assert.equal(e.urgent, serious, q)
    if (!serious && part !== 'head') assert.match(e.what.toLowerCase(), new RegExp(place), q)
    assert.match(story(e).toLowerCase(), new RegExp(place.split(' ').at(-1)!), `the doctor sees where: ${q} -> ${story(e)}`)
    m.api.dropEpisode(e.id)
  }
  assert.ok(n > 150)
})
test('next steps where a pain can be part of something serious, said as general advice', async () => {
  const m = await person()
  let r = await m.say(painSentence('left arm', 'pressing')); assert.match(r.text, /hard to breathe, tap here now.*not from your papers/); assert.equal((await m.say(r.quick![0].ask)).kind, 'urgent'); assert.equal(m.last().what, 'Chest pain')
  r = await m.say(painSentence('right hand', 'numb')); assert.match(r.text, /one side of your face or body/); assert.equal((await m.say(r.quick![0].ask)).kind, 'urgent')
  r = await m.say(painSentence('left calf', 'dull')); assert.match(r.lines![0].text, /one leg becomes painful/); assert.equal(m.last().what, 'Left calf pain')
  assert.equal((await m.say(painSentence('right knee', 'sharp'))).quick, undefined)
  const none = await person('patient'); assert.equal((await none.say(painSentence('head', 'sudden'))).kind, 'urgent', 'also without any papers')
})
test('what she had lately comes first, and says when', async () => {
  const m = await person(), labels = () => m.api.overview().feelings.map(f => f.label)
  assert.equal(labels().length, 8); assert.deepEqual(labels().slice(0, 2), ['Chest pain', 'Hard to breathe'])
  await m.say(painSentence('left knee', 'dull')); m.at('2026-12-31T10:00'); await m.say('I feel dizzy')
  const f = m.api.overview().feelings; assert.deepEqual(f.slice(0, 2).map(x => [x.label, x.note]), [['Dizzy', 'today'], ['Left knee pain', '2 days ago']]); assert.equal(f.filter(x => x.label === 'Dizzy').length, 1)
  m.at('2027-01-05T10:00'); await m.say(f[1].ask); assert.equal(m.last().what, 'Left knee pain'); assert.equal(m.last().times, 2, 'one tap, counted as the same trouble')
})
test('a file chosen in the window goes the same way as any paper', async () => {
  const m = await person('patient'), pdf = new Uint8Array(readFileSync('resources/documents/05_visit_note_2026-05-12.pdf'))
  assert.equal((await m.api.addFile('../../visit.pdf', pdf)).added, 1); assert.equal(m.api.overview().docs[0].file, 'visit.pdf'); assert.match((await m.api.addFile('again.pdf', pdf)).problems[0], /already here/)
  assert.equal((await m.api.addFile('x.pdf', new Uint8Array([1, 2, 3]))).added, 0); await assert.rejects(m.api.addFile('x.pdf', new Uint8Array()), /empty/)
})
