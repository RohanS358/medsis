/** What a doctor asked of her: sorted by rules, in the doctor's words, and gone once it is done or no longer true. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import type { Ai } from '../src/main/ai.ts'
import { fasting, readAdvice } from '../src/main/advice.ts'
import { createBackend } from '../src/main/backend.ts'
import { readPhotoText } from '../src/main/photo.ts'
import { buildRecord } from '../src/main/record.ts'
import type { Notice } from '../src/main/reminders.ts'
import { summary } from '../src/shared/summary.ts'

const ai = { model: 'fake', status: async () => ({ state: 'no-model', model: 'fake', vision: false }), json: async () => { throw new Error('no AI') } } as unknown as Ai
async function maya(start = '2026-12-29T10:00') {
  let t = start
  const seen: Notice[] = [], b = await createBackend({ dataDir: mkdtempSync(join(tmpdir(), 'medsis-advice-')), resourcesDir: 'resources', ai, today: () => t.slice(0, 10), now: () => t, send: () => {}, notify: n => seen.push(n), port: 1 })
  await b.api.signUp('Maya', 'tea-shop-2026', 'maya'); after(() => b.close())
  return { ...b, at: (n: string) => { t = n }, card: (k: string) => b.api.overview().cards.find(c => c.key.startsWith(k)), tick: () => { seen.length = 0; b.tick(); return seen }, of: (re: RegExp) => b.api.overview().advice.find(a => re.test(a.text)) }
}

test('sorts what her papers ask, and leaves out what is over', async () => {
  const m = await maya(), all = m.api.overview().advice
  assert.deepEqual(all.map(a => [a.kind, a.text, !!a.done]), [
    ['job', 'Return old and unused medicine strips to the pharmacy.', false],
    ['report', 'Report any muscle pain or weakness that has no clear cause.', false],
    ['visit', 'Bring all current medicines to the next visit.', false],
    ['habit', 'Cut down sugar in tea and avoid sweet drinks.', false],
    ['habit', 'Walk daily, building up slowly.', false],
    ['habit', 'Reduce salt, including pickles and packet noodles.', false],
    ['job', 'Ask the clinic about a flu vaccine once fully recovered.', true],
    ['job', 'Book the yearly eye screening.', true],
  ])
  assert.match(m.of(/eye/)!.more, /2 August 2026/); assert.match(m.of(/flu/)!.more, /Done/); assert.match(m.of(/^Walk/)!.more, /November 2026: "Walks about 30 minutes most days"$/)
  // Every line is the paper's own, and opens it.
  for (const a of all) { assert.ok(a.refs.length); for (const r of a.refs) { if (r.kind !== 'paper') continue; const d = m.api.overview().docs.find(x => x.id === r.docId)!; assert.ok(d.personal, 'never from the leaflet'); assert.ok(r.lines.every(i => d.lines[i]), a.text) } }
})
test('a job stays until it is done, and is not nagged about', async () => {
  const m = await maya(), job = m.card('q:job:')
  assert.equal(m.card('q:strips'), undefined, 'not asked twice in two ways'); assert.match(m.card('q:report:')!.title, /Any muscle pain or weakness\?/)
  assert.equal(job, undefined, 'one small question a day')
  m.api.answerCard(m.card('q:report:')!.key, 'no'); assert.equal(m.card('q:'), undefined); assert.match(m.of(/muscle/)!.more, /None, on 29 December/)
  m.at('2026-12-30T10:00'); const k = m.card('q:job:')!; assert.match(k.detail, /Dr\. A\. Sample asked for this, 7 weeks ago/); assert.match(m.api.answerCard(k.key, 'later'), /in a week/)
  m.at('2027-01-02T10:00'); assert.equal(m.card('q:job:'), undefined); m.at('2027-01-06T10:01'); m.api.answerCard(m.card('q:job:')!.key, 'done')
  assert.ok(m.of(/strips/)!.done); assert.equal(m.of(/strips/)!.own, true); m.at('2027-01-20T10:00'); assert.equal(m.card('q:job:'), undefined)
  m.api.tickJob(m.of(/strips/)!.id, false); assert.ok(!m.of(/strips/)!.done); assert.throws(() => m.api.tickJob('nonsense', true))
  const s = summary(m.api.overview()); assert.match(s.advice.find(a => /muscle/.test(a.text))!.more!, /None/); assert.equal(s.advice.find(a => /muscle/.test(a.text))!.own, true)
})
test('saying yes to muscle pain is looked after like any other trouble', async () => {
  const m = await maya(), c = m.card('q:report:')!, yes = c.answers.find(a => a.id === 'yes')!
  m.api.answerCard(c.key, 'yes'); const r = m.api.messages(await m.api.ask(null, yes.ask!)).at(-1)!
  assert.match(m.api.overview().alerts.map(a => a.title + a.body).join(), /muscle/i); assert.ok(r.care, 'it is written down'); assert.ok(m.api.overview().episodes.length === 1); assert.match(m.of(/muscle/)!.more, /^Yes/)
  m.at('2027-01-05T10:00'); assert.equal(m.card('q:report:'), undefined, 'not asked about while it is there')
})
test('the evening before a fasting test she is told when to stop eating', async () => {
  const m = await maya('2027-02-04T10:00'), t = m.card('test:')!
  assert.ok(m.api.overview().questions.some(q => /wait with my morning metformin/.test(q.text)))
  assert.match(t.detail, /8 hours/); assert.match(m.api.answerCard(t.key, '09:00'), /after 1:00 am/)
  m.at('2027-02-08T19:59'); assert.ok(!m.tick().some(n => n.key.startsWith('nofood'))); m.at('2027-02-08T20:00'); const n = m.tick().find(n => n.key.startsWith('nofood'))!; assert.equal(n.title, 'Nothing to eat after 1:00 am. Water is allowed.')
  assert.ok(!m.tick().some(n => n.key.startsWith('nofood')), 'once'); assert.ok(m.card('nofood:')); m.at('2027-02-09T09:30'); assert.equal(m.card('nofood:'), undefined)
  const v = { note: 'Do not eat for 8 hours before the test. Water is allowed.' } as never
  assert.equal(fasting(v, '08:00')!.line, 'Nothing to eat after midnight. Water is allowed.'); assert.equal(fasting(v, 'unknown')!.line, 'Nothing to eat for 8 hours before the test. Water is allowed.'); assert.equal(fasting({ note: '' } as never), null)
})
test('"what did my doctor ask me to do" is answered from the list', async () => {
  const m = await maya()
  for (const q of ['what did my doctor ask me to do?', 'what does the doctor want me to do', 'show me the doctor\'s advice']) { const r = m.api.messages(await m.api.ask(null, q)).at(-1)!; assert.match(r.lines!.map(l => l.text).join(), /Return old and unused/, q); assert.doesNotMatch(r.lines!.map(l => l.text).join(), /eye screening|upset the stomach/, q) }
})
test('other clinics: what the rules do not know is listed as written, and never becomes a reminder', () => {
  const doc = (id: string, text: string) => readPhotoText(text, id, id + '.jpg')
  const a = doc('a', 'Hill Clinic\nVisit note\nDate: 2026-06-01\nPatient: Ram\n\nAdvice\n- Get a chest X-ray.\n- Keep the wound dry.\n- Avoid alcohol.\n- Tab. Losartan 50 mg once daily.\n- Do not drive at night.\nSeen by: Dr. Rai'), b = doc('b', 'Hill Clinic\nChest X-ray report\nDate: 2026-06-09\nPatient: Ram\n\nResult\n- Normal.')
  const read = (docs: ReturnType<typeof doc>[]) => readAdvice(buildRecord(docs), docs, '2026-07-01', new Map()).map(x => [x.kind, x.text, !!x.done])
  assert.deepEqual(read([a]), [['job', 'Get a chest X-ray.', false], ['other', 'Keep the wound dry.', false], ['other', 'Do not drive at night.', false], ['habit', 'Avoid alcohol.', false]])
  assert.deepEqual(read([a, b]).at(-1), ['job', 'Get a chest X-ray.', true]); assert.deepEqual(read([]), [])
})
test('one habit a day: late in the day, in turn, and never when she is unwell', async () => {
  const m = await maya('2026-12-29T15:59'); assert.equal(m.card('habit:'), undefined, 'not before four'); m.at('2026-12-29T16:00')
  const seen: string[] = []
  for (let d = 0; d < 10; d++) {
    m.at(`${new Date(Date.parse('2026-12-29') + d * 86400000).toISOString().slice(0, 10)}T17:00`)
    const all = m.api.overview().cards.filter(c => c.key.startsWith('habit:')); assert.equal(all.length, 1); const c = all[0]; seen.push(c.key.split(':')[1])
    assert.equal(c.refs!.length, 1); assert.ok(c.refs![0].quote.includes(c.detail.match(/"(.+)"/)![1]), 'opens the paper it quotes'); assert.match(c.detail, /feet|vegetables/i.test(c.title) ? /^General advice from a leaflet: "/ : /^(You were doing well\. November 2026: "|Dr\. A\. Sample: ")/)
    assert.doesNotMatch(m.api.answerCard(c.key, d % 2 ? 'no' : 'yes'), /streak|should|must|missed/i); assert.equal(m.card('habit:'), undefined, 'once a day')
  }
  assert.deepEqual(new Set(seen.slice(0, 5)), new Set(['sugar', 'walk', 'salt', 'feet', 'greens'])); assert.deepEqual(seen.slice(5), seen.slice(0, 5), 'each in its turn'); assert.doesNotMatch(seen.slice(0, 3).join(), /feet|greens/, 'her doctor before the leaflet')
  m.at('2027-01-08T17:00'); assert.ok(m.card('habit:')); m.api.setReminders({ ...m.api.overview().reminders.settings, habits: false }); assert.equal(m.card('habit:'), undefined); m.api.setReminders({ ...m.api.overview().reminders.settings, habits: true }); assert.ok(m.card('habit:'))
  await m.api.ask(null, 'I feel dizzy'); assert.equal(m.card('habit:'), undefined, 'not while something is wrong')
  const n = await maya('2026-12-29T17:00'); n.api.feel('bad'); assert.equal(n.card('habit:'), undefined)
})
test('what she says about a habit reaches the doctor only once there is enough of it', async () => {
  const m = await maya()
  for (let i = 0; i < 11; i++) { m.at(`${new Date(Date.parse('2026-12-29') + i * 86400000).toISOString().slice(0, 10)}T17:00`); const c = m.card('habit:')!; if (i === 9) assert.doesNotMatch(m.api.overview().advice.map(a => a.more).join(), /days asked/); m.api.answerCard(c.key, i ? 'yes' : 'no') }
  const a = m.api.overview().advice.find(a => /days asked/.test(a.more))!; assert.equal(a.more, 'Yes on 2 of the 3 days asked'); assert.equal(a.own, true)
})
test('a habit never adds a pop-up of its own', async () => {
  const m = await maya('2026-12-29T16:30'); assert.equal(m.tick().filter(n => n.key.startsWith('question:')).length, 1); assert.equal(m.tick().length, 0)
})
