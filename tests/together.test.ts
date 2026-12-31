/** One kind of account: everyone has the whole app, and someone else's update is only ever a summary beside it. */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, mock, test } from 'node:test'
import type { Ai } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'
import { find, sealUpdate } from '../src/main/family.ts'
import type { Notice } from '../src/main/reminders.ts'
import { dangers, needsHelp } from '../src/shared/episodes.ts'
import { summary, theirs } from '../src/shared/summary.ts'
import type { Overview, Shares, Update } from '../src/shared/types.ts'
import { keychain } from './app.ts'

const ai = { model: 'fake', status: async () => ({ state: 'ready', model: 'fake', vision: false, voice: false }), json: async () => ({ tool: 'medicines_now' }) } as unknown as Ai
const dir = () => mkdtempSync(join(tmpdir(), 'medsis-one-')), all: Shares = { warnings: true, medicines: true, reminders: true, results: true, visits: true, history: true }, none: Shares = { warnings: false, medicines: false, reminders: false, results: false, visits: false, history: false }
let port = 45000 + Math.floor(Math.random() * 500), now = '2026-12-28T12:00', file: Buffer | null = null
async function person(name: string, role: 'maya' | 'patient', extra: Partial<Parameters<typeof createBackend>[0]> = {}) {
  const seen: Notice[] = [], b = await createBackend({ dataDir: dir(), resourcesDir: 'resources', ai, today: () => now.slice(0, 10), now: () => now, send: () => {}, port, near: () => ['127.0.0.1'], notify: n => seen.push(n), pickUpdate: async () => file, ...extra })
  if (b.account.state().state === 'new') await b.api.signUp(name, 'a-long-password', role)
  let open = true
  const close = () => { if (open) { open = false; b.close() } }; after(close)
  return { ...b, seen, close }
}
type Person = Awaited<ReturnType<typeof person>>
const share = async (m: Person, name: string, shares = all) => { m.api.saveContact({ name, relation: '', phone: '', shares }); await m.api.setSharing(true); return m.api.overview().contacts.find(c => c.name === name)! }
const kin = (b: Person) => b.api.overview().cards.filter(c => c.key.startsWith('kin:'))

test('an account from an older Medsis that "looks after someone" opens as any other, with nothing lost', async () => {
  port++; now = '2026-12-28T12:00'
  const m = await person('Maya', 'maya'), c = await share(m, 'Asha'), dataDir = dir(), setup = { dataDir, keychain }
  const old = await createBackend({ dataDir, resourcesDir: 'resources', ai, today: () => now.slice(0, 10), now: () => now, send: () => {}, port, keychain }), code = await old.api.signUp('Asha', 'far-away-daughter', 'patient')
  await old.api.addPerson(c.code, `127.0.0.1:${port}`); const before = old.api.people(); old.close()
  // As that Medsis left it: the other kind of account, and no folder for papers.
  const at = join(dataDir, 'account.json'); writeFileSync(at, JSON.stringify({ ...JSON.parse(readFileSync(at, 'utf8')), role: 'family' })); rmSync(join(dataDir, 'papers'), { recursive: true })
  let a = await person('', 'patient', setup); assert.equal(a.account.isOpen(), true); assert.equal(a.account.state().name, 'Asha'); assert.equal(a.account.state().role, 'patient')
  assert.deepEqual(a.api.people(), before); assert.equal(a.api.people()[0].update!.medicines.length, 5); const o = await a.call('overview', []) as Overview; assert.deepEqual(o.docs, []); assert.ok(o.cards.length)
  await a.call('saveEntry', [{ category: 'illness', data: { what: 'Asthma' } }]); await a.call('signOut', []); await assert.rejects(a.call('people', []), /sign in/); await a.call('signIn', ['far-away-daughter']); await a.call('signOut', []); a.close()
  a = await person('', 'patient', setup); assert.equal(a.account.isOpen(), false); await a.call('resetPassword', [code, 'another-password']); assert.deepEqual(a.api.people(), before); assert.equal(a.api.overview().history[0].data.what, 'Asthma')
  await a.api.checkPeople(); assert.equal(a.api.people()[0].problem, ''); a.close(); m.close()
})

test("their data never mixes with one's own", async () => {
  port++; now = '2026-12-28T12:10'
  const m = await person('Maya', 'maya'), h = await person('Hari', 'patient'); h.api.saveEntry({ category: 'medicine', data: { what: 'Tulsi tea', taking: 'Yes' } }); h.api.saveEntry({ category: 'illness', data: { what: 'Asthma' } })
  h.api.saveContact({ name: 'Ram', relation: '', phone: '', shares: all }); const ram = h.api.overview().contacts[0].id
  m.api.saveEntry({ category: 'medicine', data: { what: 'Amlodipine', taking: 'Yes' } }); await m.api.ask(null, 'I have chest pain')
  const own = () => { const { people: _, cards, ...o } = h.api.overview(); return JSON.parse(JSON.stringify({ ...o, cards: cards.filter(c => !c.key.startsWith('kin:')) })) }
  const world = () => JSON.stringify([h.world().facts, h.world().record, h.world().entries, h.world().me.episodes]), was = own(), sent = h.api.previewUpdate(ram), sheet = summary(h.api.overview()), knew = world()
  assert.ok(await h.api.addPerson((await share(m, 'Hari')).code, '')); assert.equal(h.api.people()[0].update!.medicines.length, 5); assert.equal(kin(h).length, 1)
  assert.deepEqual(own(), was); assert.deepEqual(h.api.previewUpdate(ram), sent); assert.deepEqual(summary(h.api.overview()), sheet); assert.equal(world(), knew)
  for (const q of ['what medicines do I take now?', 'Do I have any allergies?', 'what is my blood sugar?', 'what is wrong with me?', 'What is next today?', 'How is Maya?', 'when is my next visit?', 'am I taking losartan?']) { const id = await h.api.ask(null, q); assert.doesNotMatch(JSON.stringify(h.api.messages(id).filter(x => x.role === 'medsis')), /etformin|enicillin|HbA1c|7\.\d|chest pain|February|50 mg/, q) }
  h.seen.length = 0; h.api.setReminders({ ...h.api.overview().reminders.settings, tablets: true })
  for (now of ['2026-12-28T13:00', '2026-12-28T19:00', '2026-12-28T21:00']) h.tick()
  assert.doesNotMatch(JSON.stringify(h.seen.filter(n => !n.key.startsWith('family:'))), /Maya|etformin/); assert.deepEqual(h.api.overview().reminders.slots, []); assert.equal(h.api.overview().progress.streak, was.progress.streak)
  // Both ways at once: what Hari shares with Maya is his alone.
  const back = h.api.previewUpdate(ram); assert.doesNotMatch(JSON.stringify(back), /Maya|etformin|chest/i)
  m.close(); h.close()
})

test('their warning is one card, after her own, and goes once it is answered or over', async () => {
  port++; now = '2026-12-28T20:00'
  const m = await person('Maya', 'maya'), a = await person('Anu', 'maya'); a.api.setReminders({ ...a.api.overview().reminders.settings, tablets: true }); now = '2026-12-28T20:05'
  assert.ok(await a.api.addPerson((await share(m, 'Anu')).code, '')); assert.equal(kin(a).length, 0)
  now = '2026-12-28T21:05'; await m.api.ask(null, 'I have chest pain'); await a.api.checkPeople(); assert.deepEqual(a.seen.filter(n => /may need/.test(n.title)).map(n => n.page), ['home'])
  await a.api.ask(null, 'I fainted'); now = '2026-12-28T21:16'
  const order = a.api.overview().cards.map(c => c.key.split(':')[0]); assert.deepEqual([order[0], order.includes('dose')], ['check', true]); assert.ok(order.indexOf('dose') < order.indexOf('kin')); assert.ok(order.indexOf('kin') < order.indexOf('feel'))
  const [card] = kin(a); assert.equal(card.title, 'Maya may need help'); assert.match(card.detail, /Chest pain/); assert.match(card.say.join(' '), /about Maya, not about you.*chest pain today at 9:05 pm/); assert.equal(card.answers[0].go, `person:${a.api.people()[0].id}`)
  a.api.answerCard(card.key, 'see'); assert.equal(kin(a).length, 1, 'looking is not answering')
  await a.api.replyTo(a.api.people()[0].id, 'e1', 'I am calling you now'); assert.equal(kin(a).length, 0); assert.equal(m.api.overview().episodes[0].told[0].reply, 'I am calling you now')
  await m.api.ask(null, 'I can not breathe'); await a.api.checkPeople(); assert.equal(kin(a).length, 1); a.api.answerCard(kin(a)[0].key, 'ok'); assert.equal(kin(a).length, 0); assert.equal(dangers(a.api.people()[0].update).length, 1)
  now = '2026-12-28T21:40'; await a.api.checkPeople(); assert.match(kin(a)[0].say.join(' '), /got no answer/, 'silence is news again'); m.api.dropEpisode(2); await a.api.checkPeople(); assert.equal(kin(a).length, 0)
  m.close(); a.close()
})

test('an urgent warning of theirs is one card too, until it was read or is gone, and comes back on another day', async () => {
  port++; now = '2026-12-28T12:00'
  const m = await person('Maya', 'maya'), a = await person('Asha', 'patient'), id = await a.api.addPerson((await share(m, 'Asha')).code, ''), sugar = (value: string) => m.api.saveEntry({ category: 'reading', data: { kind: 'Blood sugar', value, when: now.slice(0, 10) } }), title = () => kin(a).map(c => c.detail)
  assert.equal(needsHelp(a.api.people()[0].update), false); assert.ok(a.api.people()[0].update!.disagreements.length); assert.equal(kin(a).length, 0, 'what only needs checking stays in the summary')
  sugar('45'); await a.api.checkPeople(); const low = a.api.people()[0].update!.alerts.find(x => x.level === 'urgent')!; assert.deepEqual(title(), [low.title]); assert.ok(needsHelp(a.api.people()[0].update)); assert.deepEqual(kin(a)[0].answers.map(x => x.id), ['see']); assert.ok(kin(a)[0].say.join(' ').includes(low.title))
  a.api.answerCard(kin(a)[0].key, 'see'); assert.equal(kin(a).length, 1); assert.equal(await a.call('openedPerson', [id]), true); assert.equal(kin(a).length, 0); assert.equal(a.api.openedPerson(id), false); assert.ok(needsHelp(a.api.people()[0].update), 'still red on their entry')
  // A different one is news. With a danger sign there is still one card, and the danger sign is it.
  m.api.saveEntry({ category: 'medicine', data: { what: 'Amlodipine', taking: 'Yes' } }); await a.api.checkPeople(); assert.equal(title().length, 1); assert.match(title()[0], /amlodipine/i)
  await m.api.ask(null, 'I have chest pain'); await a.api.checkPeople(); assert.equal(title().length, 1); assert.match(title()[0], /Chest pain/); await a.api.replyTo(id, 'e1', 'I have seen it'); assert.match(title()[0], /amlodipine/i); a.api.openedPerson(id); assert.equal(kin(a).length, 0)
  now = '2026-12-29T09:00'; await a.api.checkPeople(); assert.equal(kin(a).length, 1, 'the same one on a later day')
  for (const e of m.api.overview().history) m.api.deleteEntry(e.id); await a.api.checkPeople(); assert.equal(kin(a).length, 0, 'gone from their update'); assert.equal(m.api.overview().cards.filter(c => c.key.startsWith('kin:')).length, 0)
  m.close(); a.close()
})

test('nobody types an address: they are found at home, also after they moved, and the home is not searched all the time', async () => {
  port++; now = '2026-12-28T12:00'
  const m = await person('Maya', 'maya'), a = await person('Asha', 'patient'), code = (await share(m, 'Asha')).code; await m.api.setSharing(false)
  assert.equal(await a.api.addPerson(code, ''), 0); assert.equal(a.api.people()[0].update, null); assert.match(a.api.people()[0].problem, /not on this Wi-Fi/)
  await assert.rejects(m.api.addPerson(code, ''), /code you gave/); await assert.rejects(a.api.addPerson(code, '8.8.8.8'), /home network/)
  mock.timers.enable({ apis: ['Date'], now: Date.now() }); after(() => mock.timers.reset())
  await a.api.checkPeople(); await m.api.setSharing(true); await a.api.checkPeople(); assert.equal(a.api.people()[0].update, null, 'a quiet check does not search again so soon')
  mock.timers.tick(5 * 60000 + 1000); await a.api.checkPeople(); const [p] = a.api.people(); assert.equal(p.name, 'Maya'); assert.match(p.address, new RegExp(`^127\\.0\\.0\\.\\d+:${port}$`)); assert.ok(m.api.overview().contacts[0].seenAt, 'the receipt went to where they were found')
  mock.timers.reset()
  // The router gave out new addresses.
  const plain = code.replaceAll('-', ''), moved = await find(plain, '127.0.0.1:19', true, ['127.0.0.1'], port); assert.equal(moved.update.from, 'Maya'); await assert.rejects(find(plain, '127.0.0.1:19', false, ['127.0.0.1'], port), /can't reach/)
  await assert.rejects(find(plain, '', true, ['93.184.216.34'], port), /not on this Wi-Fi/); await assert.rejects(find('A'.repeat(32), '', true, ['127.0.0.1'], port), /not on this Wi-Fi/)
  m.close(); a.close()
})

test('the summary part of an update has the shape and the limits of the phone', async () => {
  port++; now = '2026-12-28T12:00'
  const kt = readFileSync('phone/rules/src/main/kotlin/app/medsis/rules/Share.kt', 'utf8'), names = (cls: string) => [...kt.match(new RegExp(`data class ${cls}\\((.*?)\\n?\\) ?[{\\n]`, 's'))![1].matchAll(/val (\w+):/g)].map(x => x[1]).sort()
  const m = await person('Maya', 'maya'), see = (s: Partial<Shares>) => { m.api.saveContact({ id: m.api.overview().contacts[0]?.id, name: 'X', relation: '', phone: '', shares: { ...none, ...s } }); return m.api.previewUpdate(m.api.overview().contacts[0].id) }
  m.api.feel('good'); const a = see(all).about!
  assert.deepEqual(Object.keys(a).sort(), names('UAbout')); assert.deepEqual(Object.keys(a.organs[0]).sort(), names('UOrgan')); assert.equal(a.sex, 'Female'); assert.equal(a.mood, 'good'); assert.equal(a.organs.find(o => o.id === 'heart')!.unit, 'mmHg'); assert.ok(a.conditions.length && a.said.length && a.papers.length === 9 && a.of > 0)
  const bare = { sex: '', mood: '', resting: false, done: 0, of: 0, streak: 0, steps: null, organs: [], conditions: [], said: [], saidBy: '', papers: [], looks: {} }
  assert.deepEqual(see({}).about, bare); assert.deepEqual(see({ warnings: true }).about, bare); assert.deepEqual(see({ medicines: true }).about, bare); assert.deepEqual(see({ visits: true }).about, bare)
  assert.deepEqual(see({ reminders: true }).about, { ...bare, done: a.done, of: a.of, streak: a.streak }); assert.deepEqual(see({ results: true }).about, { ...bare, sex: 'Female', organs: a.organs }); assert.deepEqual(see({ history: true }).about, { ...bare, sex: 'Female', mood: 'good', resting: a.resting, steps: a.steps, conditions: a.conditions })
  m.close()
})

test('an update from an older Medsis, or a phone, still makes a page', async () => {
  port++; const m = await person('Maya', 'maya'); m.api.saveContact({ name: 'X', relation: '', phone: '', shares: all }); m.api.saveEntry({ category: 'illness', data: { what: 'Asthma' } }); m.api.saveEntry({ category: 'symptom', data: { what: 'Headache', ongoing: 'Yes' } })
  const u = m.api.previewUpdate(m.api.overview().contacts[0].id), { about: _, ...old } = u, now_ = theirs(u), t = theirs(old)
  assert.deepEqual(now_.spots.filter(s => s.mark !== undefined).map(s => [s.id, s.value]), t.spots.filter(s => s.series).map(s => [s.id, s.value]), 'the numbers on the body are the same either way')
  assert.equal(now_.sex, 'Female'); assert.equal(t.sex, ''); assert.ok(t.conditions.some(c => c.text === 'Asthma')); assert.ok(now_.conditions.length > 1); assert.equal(t.numbers.length, 15); assert.equal(t.felt[0].text, 'Headache'); assert.deepEqual(t.allergies.map(a => a.text), ['Penicillin (skin rash)'])
  for (const x of [now_, t]) for (const f of [...x.spots, ...x.conditions, ...x.allergies, ...x.felt]) assert.deepEqual(f.refs, [], 'no line leads to a paper')
  // From Kotlin: what is not there is null, and an organ this Medsis may not know.
  const phone = JSON.parse(JSON.stringify({ ...old, about: null, results: old.results.map(r => ({ ...r, doctorSays: r.doctorSays ?? null, points: r.points.map(p => ({ ...p, value2: p.value2 ?? null })) })) })) as Update; assert.equal(theirs(phone).spots.length, t.spots.length); assert.equal(theirs(phone).numbers[0].points[0].value2, undefined)
  const empty = theirs({ ...old, results: [], history: [], allergies: [] }); assert.deepEqual([empty.spots, empty.conditions, empty.allergies, empty.numbers], [[], [], [], []])
  file = sealUpdate(old, 'A'.repeat(32)); const a = await person('Asha', 'patient'); await a.api.addPerson('A'.repeat(32), ''); assert.equal(await a.api.openUpdateFile(), 'Maya'); file = null; m.close(); a.close()
})

test('a dangerous number alarms the family on the day it was measured, not every day after', async () => {
  let now = '2026-12-28T09:00'
  const b = await createBackend({ dataDir: mkdtempSync(join(tmpdir(), 'medsis-old-')), resourcesDir: 'resources', ai: { model: 'fake', status: async () => ({}), json: async () => ({}), see: async () => '' } as never, today: () => now.slice(0, 10), now: () => now, send: () => {} })
  await b.api.signUp('Ram', 'only-for-this', 'patient')
  b.api.saveContact({ name: 'Asha', relation: '', phone: '', shares: { warnings: true, medicines: false, reminders: false, results: false, visits: false, history: false } })
  b.api.saveEntry({ category: 'reading', data: { kind: 'Blood sugar', value: '45', when: '2026-12-28' } })
  const levels = () => b.api.previewUpdate(b.api.overview().contacts[0].id).alerts.map(a => a.level)
  assert.deepEqual(levels(), ['urgent']); now = '2026-12-29T09:00'; assert.deepEqual(levels(), ['check'])
  b.close()
})
