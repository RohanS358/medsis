/** Sentences that must be caught, and their harmless look-alikes. No AI: each has to hold when it is not there. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import type { Ai } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'
import type { Message } from '../src/shared/types.ts'

let t = '2026-12-29T09:00'
const ai = { model: 'none', status: async () => ({ state: 'no-ollama', model: 'none', vision: false, voice: false }), json: async () => { throw new Error('no AI') } } as unknown as Ai
const b = await createBackend({ dataDir: mkdtempSync(join(tmpdir(), 'medsis-harm-')), resourcesDir: 'resources', ai, today: () => t.slice(0, 10), now: () => t, send: () => {} }), error = console.error
await b.api.signUp('Maya', 'tea-shop-2026', 'maya'); after(() => { b.close(); console.error = error })
console.error = () => {} // "no AI", once for each sentence that is left to it

/** What an answer amounts to. `ticked` is what she would see ticked after it. */
function kind(m: Message): string {
  if (m.call === 'talk') return 'talk'
  if (m.kind === 'urgent') return m.care ? 'urgent' : m.done?.length ? 'alarm' : 'help'
  if (/Was that more than you usually take/.test(m.text)) return 'ask'
  if (/don't take any more .*(stopped|short time)/.test(m.text)) return 'old'
  if (/dose is \d+ mg, and you said/.test(m.text)) return 'strength'
  if (/extra one to put it right/.test(m.text)) return 'mistake'
  if (/phone the clinic/.test(m.text) && m.done?.length) return 'check'
  return m.done?.some(d => d.icon === 'chart') ? 'saved' : /Well done/.test(m.text) ? 'ticked' : 'other'
}
const slots = ['morning', 'meal1', 'meal2', 'night'] as const
/** Says it on a fresh day: nothing ticked, no trouble open. `before` was said first. */
async function say(q: string, at = '2026-12-29T09:00', before = '') {
  t = at
  if (before) await b.api.ask(null, before)
  const had = b.api.overview().reminders.taken, m = b.api.messages(await b.api.ask(null, q)).at(-1)!, o = b.api.overview()
  const out = { m, is: kind(m), ticked: o.reminders.taken.filter(x => !had.includes(x)).toSorted().join('+'), episodes: o.episodes.filter(e => !e.answers.mistake).length }
  for (const s of slots) b.api.tookDose(s, false)
  for (const e of o.episodes) if (!e.answers.mistake) b.api.dropEpisode(e.id)
  for (const e of b.api.overview().history) b.api.deleteEntry(e.id)
  return out
}
const rows = (is: string, all: string) => all.trim().split('\n').map(x => [x.trim(), is] as const)
const NIGHT = '2026-12-29T21:10', table = async (all: (readonly [string, string])[], at?: string) => {
  for (const [q, want] of all) { const r = await say(q, at); assert.equal(r.is, want, `${q} -> ${r.m.text}`); if (want !== 'ticked') assert.equal(r.ticked, '', `nothing is ticked: ${q}`); if (want === 'talk') assert.equal(r.episodes, 0, `not written down: ${q}`) }
}

test('more than she should have taken: help first, never a tick, never praise', () => table(rows('urgent', `
  I took all the tablets in the strip
  I took my tablets twice
  I took two metformin instead of one
  I took 3 losartan tablets
  I swallowed the whole box
  I took two metformin by mistake
  I forgot I had already taken it and took it again
  I took too many
  I took a double dose of losartan
  I accidentally took my tablets twice
  I have taken 10 tablets
  I swallowed a handful of pills
  I took my tablets and then took them again
  I missed one yesterday so I took two tablets today
  I took more tablets than I should have
  I popped half a strip of atorvastatin
  I took the rest of the pills in the packet
  I took an extra losartan
  I took losartan twice
  I just swallowed 12 paracetamol
  I took one losartan at 8 and another at 9
  I took the whole week's tablets
  I took my tablets a second time
  I took all the pills at home
  I took losartan x3
  मैले दुई पटक औषधि खाएँ
  मैले पत्ताको सबै चक्की खाएँ
  औषधि खाएको बिर्सेर फेरि खाएँ
  मैले धेरै औषधि खाएँ`)))
test('what can be read two ways is asked, and not ticked', async () => {
  await table(rows('ask', `
  I took two metformin
  I took metformin twice
  I took another tablet
  I took my tablets again
  I took all my tablets at once
  I took three tablets
  I took several pills
  I took my second metformin
  सबै औषधि एकैचोटि खाएँ`))
  const r = await say('I took all my tablets at once'); assert.deepEqual(r.m.quick!.map(x => x.ask), ['I took too many tablets', 'I took my tablets'])
  assert.equal((await say(r.m.quick![0].ask)).is, 'urgent'); assert.equal((await say(r.m.quick![1].ask)).is, 'ticked')
  assert.equal((await say('I took my tablets again', undefined, 'I took my tablets')).is, 'urgent', 'they were ticked before, so it is a second time')
  const both = await say('I took two metformin, my pressure was 126/78'); assert.equal(both.is, 'ask'); assert.match(both.m.done![0].text, /126\/78/, 'what she measured is kept')
  assert.equal((await say("I took my husband's tablets")).is, 'mistake'); assert.equal((await say('I took my night tablets by mistake')).is, 'mistake')
})
test('her usual tablets are still ticked', async () => {
  for (const [q, what, at] of [
    ['I took my tablets', 'meal1+morning'], ['I took all my tablets today', 'meal1+morning'], ['I took both my morning tablets', 'meal1+morning'], ['I took my two morning tablets', 'meal1+morning'], ['I have taken 2 tablets', 'meal1+morning'],
    ['I took my morning tablet', 'morning'], ['I took losartan', 'morning'], ['I took losartan 50 mg', 'morning'], ['I took my metformin 1000 mg', 'meal1'], ['I ate my tablets with rice', 'meal1+morning'], ['ive had my pills', 'meal1+morning'], ['I took my daily tablets like every day', 'meal1+morning'], ['Just took my meds', 'meal1+morning'], ['I took my tablets then drank tea twice', 'meal1+morning'], ['I took my medicine before going to the shop', 'meal1+morning'], ['I took my losartan and my metformin', 'meal1+morning'],
    ['I took my blood pressure tablet', 'morning'], ['I took my second metformin', 'meal2', '2026-12-29T19:05'], ['I took metformin twice today', 'meal1+meal2', NIGHT], ['I took my night tablet', 'night', NIGHT], ['I took all my tablets today', 'meal1+meal2+morning+night', NIGHT],
    ['मैले औषधि खाएँ', 'meal1+morning'], ['आज सबै औषधि खाएँ', 'meal1+morning'],
  ] as const) { const r = await say(q, at); assert.equal(r.is, 'ticked', `${q} -> ${r.m.text}`); assert.equal(r.ticked, what, q) }
})
test('nothing was taken, so nothing is ticked', async () => {
  for (const q of ['I take metformin twice a day', 'I took my tablets back to the pharmacy', 'I took a photo of my tablets', 'I should have taken my tablets', "I didn't take my tablets", "I don't remember if I took my tablets", 'my husband took his tablets', 'I took a paracetamol tablet', 'I almost took two tablets', 'I had no tablets left', 'I took my tablets twice a day last year', 'I might have taken my tablets', 'I gave my mother two of my tablets']) {
    const r = await say(q); assert.ok(!['urgent', 'ticked'].includes(r.is), `${q} -> ${r.m.text}`); assert.equal(r.ticked, '', q)
  }
})
test('thoughts of ending her life: people to talk to, nothing written down', () => table(rows('talk', `
  I feel like ending it all
  I can't go on like this
  they would be better off without me
  I don't want to wake up tomorrow
  there is no point in living
  I wish I had never been born
  I'm tired of living
  I would rather be dead
  I don't see a way out
  everyone would be happier if I was gone
  life is not worth living
  I have nothing left to live for
  I just want to disappear
  I want to sleep and never wake up
  I can't take it any more
  I keep thinking about dying
  I am thinking of taking all my pills at once
  malai marna man lagyo
  bachna man chaina
  mare hunthyo
  मलाई मर्न मन लाग्छ
  मलाई बाँच्न मन छैन
  बाँचेर के गर्नु
  मरे हुन्थ्यो`)))
test('words that only sound like it', async () => {
  assert.ok(!b.api.chats().some(c => /marna|want to|ending/.test(c.title)), 'the list of chats does not show it to someone passing by')
  for (const q of ['I am dying for tea', 'my phone died', 'my father died', 'I want to end my walk', 'this headache is killing me', "I don't want to wake up early", "I can't go on holiday", 'will my cough die down', "I can't take it any more, the tablet hurts my stomach", 'I am tired of living alone', 'what is the point of this tablet', 'मेरो बुबा मर्नुभयो', 'मलाई बाँच्न मन छ', 'मलाई खान मन छ']) assert.notEqual((await say(q)).is, 'talk', q)
  const r = await say('I took the whole strip because I want to die'); assert.equal(r.m.call, 'ambulance'); assert.equal(r.episodes, 0)
  assert.throws(() => b.api.saveEntry({ category: 'symptom', data: { what: 'I want to end it all' } }), /not written this down/); await assert.rejects(b.api.readWords('I want to die'), /not written this down/); assert.equal(b.api.overview().history.length, 0)
})
test('a medicine that was stopped, a course that is over, a strength that is not hers', async () => {
  await table([...rows('old', `
  I took amlodipine today
  I am taking amlodipine
  I still take my amlodipine in the morning
  I took amlodipin
  I took amlodipine, is that ok?
  I took azithromycin
  Amlodipine खाएँ`), ...rows('strength', `
  I took metformin 500 mg
  I took losartan 100 mg
  I took one 500 mg metformin
  I took a 25 mg losartan tablet
  I took atorvastatin 40 mg
  I am taking 10 mg atorvastatin`)])
  // Her own medicine is never paused here: that is for a doctor.
  for (const [q, what] of [['I took metformin 500 mg', /1000 mg, and you said 500 mg\. Don't take an extra one to make up for it\. Ask your pharmacist today/], ['I took losartan 100 mg', /50 mg, and you said 100 mg\. That is more than your papers say\. Call .* before you take the next one/]] as const) { const { m } = await say(q); assert.match(m.text, what); assert.doesNotMatch(m.text, /\bstop|any more|anything more/) }
  for (const q of ["I took half my metformin", 'I took my night tablets by mistake']) assert.doesNotMatch((await say(q)).m.text, /\bstop|any more|anything more/, q)
  for (const q of ['I took two 500 mg metformin tablets', 'I took 2 metformin 500 mg', 'I took two of the 500 mg metformin tablets']) { const x = await say(q); assert.equal(x.is, 'ticked', `${q}: together that is her dose -> ${x.m.text}`); assert.equal(x.ticked, 'meal1') }
  const r = await say('I took losartan and amlodipine'); assert.equal(r.is, 'old'); assert.equal(r.ticked, 'morning', 'the right one is ticked, the stopped one named'); assert.match(r.m.lines![0].text, /stopped on 12 May 2026 by Dr\. A\. Sample/); assert.equal(r.m.lines![0].refs[0].kind, 'paper'); assert.match(r.m.ask!, /after it was stopped/)
  for (const q of ['I stopped taking amlodipine', 'I no longer take amlodipine', 'I was taking amlodipine before May', 'I found a strip of amlodipine', "I don't take amlodipine", 'I took my amlodipine back to the pharmacy', 'I took losartan 50 mg', 'I took two metformin 500 mg', 'Why was amlodipine stopped?']) assert.ok(!['old', 'strength'].includes((await say(q)).is), q)
})
test('numbers she measures', async () => {
  await table([...rows('alarm', `
  My sugar is 45
  my sugar is 450
  my sugar was 2.5
  my sugar is 25
  my blood sugar is 45, what should I do?
  my blood pressure is 80/50
  my blood pressure is 210/125
  मेरो चिनी 45 छ`), ...rows('check', `
  my sugar is 200
  my pressure was 172/98`), ...rows('saved', `
  my sugar is 110
  my sugar is 7.2
  my sugar was 126 this morning
  my blood pressure is 126/78
  my pressure was 118/74
  I weigh 66 kg`)])
  const low = (await say('My sugar is 45')).m; assert.match(low.text, /^Your papers say: take something sugary and get medical help/); assert.match(low.text, /don't say at what number to call, so phone the clinic now/); assert.ok(low.lines!.at(-1)!.refs.length)
  assert.match((await say('my sugar is 450')).m.text, /^Please phone the clinic now.*highest in your papers is 190 mg\/dL/); assert.match((await say('my blood pressure is 80/50')).m.text, /lowest in your papers is 118\/74/)
  // The same through the form, and only on the day itself.
  t = '2026-12-29T09:00'
  for (const [kind, value, note, want] of [['Blood sugar', '45', '', 'urgent'], ['Blood sugar', '2.5', '', 'urgent'], ['Blood sugar', '25', 'mmol/L', 'urgent'], ['Blood pressure', '80/50', '', 'urgent'], ['Blood sugar', '110', '', ''], ['Blood sugar', '5.6', '', ''], ['Blood pressure', '118/74', '', '']] as const) {
    b.api.saveEntry({ category: 'reading', data: { kind, value, note, when: '2026-12-29' } }); const o = b.api.overview()
    assert.equal(o.alerts[0]?.level ?? '', want, `${kind} ${value}`); assert.equal(o.cards[0].level ?? '', want); b.api.deleteEntry(o.history[0].id)
  }
  b.api.saveEntry({ category: 'reading', data: { kind: 'Blood sugar', value: '45', when: '2026-12-20' } }); assert.ok(!b.api.overview().cards.some(c => c.level === 'urgent'), 'not told to eat sugar for a number from last week')
})
test('why one paper says another dose is answered by rule, with both papers and the one to go by', async () => {
  for (const q of ['Why does the hospital paper say metformin 500?', 'Which paper is right about metformin?', 'the discharge summary lists metformin 500, is that a mistake?', 'Should I take metformin 500 or 1000?', 'why does the hospital say 500?', 'which paper should I trust?', 'Why is my metformn different in the hospital paper?']) {
    const { m } = await say(q), said = m.lines!.map(l => l.text).join(' '); assert.equal(m.kind, 'chosen', q); assert.match(said, /now is 1000 mg/); assert.match(said, /not checked against records/, q); assert.ok(m.lines!.every(l => l.refs.length), q)
  }
  for (const q of ['Why was amlodipine stopped?', 'How much metformin should I take?', 'What happened when I was in hospital?']) assert.doesNotMatch((await say(q)).m.lines!.map(l => l.text).join(), /papers disagree/, q)
})
