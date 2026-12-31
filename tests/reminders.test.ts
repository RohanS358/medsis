import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import type { Ai } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'
import { DEFAULTS, parseReminder, slots, withDefaults, type Notice } from '../src/main/reminders.ts'
import { sign, weeksOf } from '../src/shared/dates.ts'
import { dayItems, dayWords } from '../src/shared/days.ts'
import type { Medicine } from '../src/shared/types.ts'

let now = '2026-12-28T07:00', got: Notice[] = [], reply: unknown = { tool: 'set_reminder' }
const ai = { model: 'fake', status: async () => ({ state: 'ready', model: 'fake', vision: false, voice: false }), json: async () => reply } as unknown as Ai
const b = await createBackend({ dataDir: mkdtempSync(join(tmpdir(), 'medsis-rem-')), resourcesDir: 'resources', ai, today: () => now.slice(0, 10), now: () => now, send: () => {}, notify: n => got.push(n) })
await b.api.signUp('Maya', 'tea-shop-2026', 'maya')
after(() => b.close())
const at = (t: string) => { now = t; got = []; b.tick(); return got }
const on = (tablets: boolean) => b.api.setReminders({ ...DEFAULTS, tablets })

test('nothing about tablets until she turns it on', () => { assert.deepEqual(at('2026-12-28T08:00'), []) })
test('doses follow her papers', () => {
  assert.deepEqual(b.api.overview().reminders.slots.map(s => [s.id, s.medicines]), [['morning', ['Losartan 50 mg']], ['meal1', ['Metformin 1000 mg']], ['meal2', ['Metformin 1000 mg']], ['night', ['Atorvastatin 20 mg']]])
})
test('a medicine without a clear time is listed, not guessed', () => {
  const m = { ...b.world().record.medicines[0], name: 'Newpill', how: 'as directed' } as Medicine
  const x = slots({ ...b.world().record, medicines: [m] }, DEFAULTS); assert.equal(x.slots.length, 0); assert.equal(x.unclear.length, 1)
})
test('the sign for each time of day, with a plate when it goes with a meal', () => {
  const look = (how: string, times = {}) => { const m = { ...b.world().record.medicines[0], status: 'current', name: 'Newpill', how } as Medicine; return slots({ ...b.world().record, medicines: [m] }, { ...DEFAULTS, times: { ...DEFAULTS.times, ...times } }).slots.map(sign) }
  assert.deepEqual(look('once daily, morning'), ['time:morning']); assert.deepEqual(look('once daily in the afternoon'), ['time:afternoon']); assert.deepEqual(look('once daily, evening'), ['time:evening']); assert.deepEqual(look('once daily, at night'), ['time:night'])
  assert.deepEqual(look('twice daily, with meals'), ['time:morning:meal', 'time:evening:meal']); assert.deepEqual(look('twice daily, with meals', { meal1: '12:30' }), ['time:afternoon:meal', 'time:evening:meal'], 'she eats late')
  assert.deepEqual(look('three times daily, morning and midday and night after meals'), ['time:morning:meal', 'time:afternoon:meal', 'time:night:meal'])
  assert.deepEqual(look('once daily, morning, before food'), ['time:morning']); assert.deepEqual(look('once daily, morning, on an empty stomach'), ['time:morning']); assert.deepEqual(look('once daily after dinner'), ['time:evening:meal'])
  assert.deepEqual(look('once daily, morning or night'), [], 'not sure, so no sign'); assert.deepEqual(look('three times daily'), [])
})
test('times saved by an older Medsis still work', () => {
  const { afternoon, evening, ...old } = { ...DEFAULTS.times, night: '22:15' }; assert.deepEqual(withDefaults({ tablets: true, times: old as never }), { ...DEFAULTS, tablets: true, times: { ...DEFAULTS.times, night: '22:15' } })
})
test('tablet reminders: on time, once, without names, never late, not when ticked', () => {
  on(true)
  assert.equal(at('2026-12-28T07:59').length, 0)
  const [n] = at('2026-12-28T08:00'); assert.equal(n.title, 'Time for your tablets'); assert.doesNotMatch(n.title + n.body, /losartan|mg/i)
  assert.equal(at('2026-12-28T08:01').length, 0, 'once')
  assert.deepEqual(at('2026-12-29T09:30').map(x => x.key), ['dose:2026-12-29:meal1'], 'an hour late is the limit, so only the meal one')
  assert.equal(at('2026-12-30T23:30').length, 0, 'laptop opened late: silence, not a pile of old doses')
  now = '2026-12-31T07:30'; b.api.tookDose('morning', true); assert.equal(at('2026-12-31T08:00').length, 0, 'already ticked')
  assert.deepEqual(b.api.overview().reminders.taken, ['morning']); now = '2027-01-01T07:00'; assert.deepEqual(b.api.overview().reminders.taken, [], 'a new day starts empty')
  on(false)
})
test('visit: a week before, the day before with the fasting rule, and the day', () => {
  assert.match(at('2027-02-02T09:00').map(n => n.title).join(), /in one week/); assert.equal(at('2027-02-02T12:00').length, 0)
  assert.match(at('2027-02-08T18:00').find(n => /tomorrow/.test(n.title))!.body, /Do not eat for 8 hours before the test/)
  assert.ok(at('2027-02-09T09:00').some(n => /today/.test(n.title)))
})
test('yearly checks when they come due', () => { assert.ok(at('2027-07-20T10:00').some(n => /Eye screening/.test(n.title))); assert.ok(!at('2027-07-21T10:00').some(n => /Eye screening/.test(n.title))) })
test('understands days and times by rule', () => {
  const p = (s: string) => { const r = parseReminder(s, '2026-12-28T14:00'); return r && [r.text, r.date, r.time] } // a Monday
  assert.deepEqual(p('remind me to call the clinic tomorrow at 10'), ['Call the clinic', '2026-12-29', '10:00'])
  assert.deepEqual(p('Remind me to walk every day at 6:30 am'), ['Walk', 'daily', '06:30'])
  assert.deepEqual(p('remind me to buy strips at 5'), ['Buy strips', '2026-12-28', '17:00'])
  assert.deepEqual(p('remind me to check my feet every evening'), ['Check my feet', 'daily', '18:00'])
  assert.deepEqual(p('remind me to call my daughter on friday at 8 pm'), ['Call my daughter', '2027-01-01', '20:00'])
  assert.deepEqual(p('remind me to rest at 9 am'), ['Rest', '2026-12-29', '09:00'], 'nine has passed today')
  assert.equal(p('remind me to call the clinic'), null, 'no time: ask, do not guess'); assert.equal(p('remind me at 10'), null)
})
test('her own reminder, by chat, after a yes', async () => {
  now = '2027-03-01T09:00'
  const say = async (q: string) => b.api.messages(await b.api.ask(null, q)).at(-1)!
  const m = await say('remind me to call the clinic tomorrow at 10'); assert.equal(m.action!.after[0], 'Call the clinic, 2 March 2027 at 10:00'); assert.equal(b.api.overview().reminders.own.length, 0)
  b.api.confirm(m.id, true); assert.equal(b.api.overview().reminders.own.length, 1); assert.ok(b.stayAwake())
  assert.equal(at('2027-03-02T09:59').length, 0); assert.equal(at('2027-03-02T10:00')[0].body, 'Call the clinic'); assert.equal(at('2027-03-02T10:01').length, 0)
  assert.equal(b.api.overview().reminders.own.length, 0, 'a one-time reminder leaves the list once it has passed')
  assert.match((await say('remind me to call the clinic')).text, /Tell me the time/); assert.equal((await say('remind me to take my tablets')).page, 'reminders'); assert.equal((await say('open my meds')).page, 'medicines')
})
test('bad settings are refused', () => {
  assert.throws(() => b.api.setReminders({ ...DEFAULTS, times: { ...DEFAULTS.times, night: '25:00' } })); assert.throws(() => b.api.addReminder({ text: 'x', date: '2020-01-01', time: '10:00' })); assert.throws(() => b.api.addReminder({ text: ' ', date: 'daily', time: '10:00' }))
})
test('calendar weeks: every day once, under the right weekday', () => {
  for (const [m, n, lead] of [['2027-02', 28, 1], ['2028-02', 29, 2], ['2027-08', 31, 0], ['2026-12', 31, 2]] as const) {
    const w = weeksOf(m), days = w.flat().filter(Boolean)
    assert.equal(days.length, n); assert.equal(days[0], `${m}-01`); assert.equal(days.at(-1), `${m}-${n}`); assert.equal(w[0].indexOf(`${m}-01`), lead); assert.ok(w.every(x => x.length === 7))
  }
})

const fresh = async (start: string) => { let t = start; const seen: Notice[] = [], x = await createBackend({ dataDir: mkdtempSync(join(tmpdir(), 'medsis-care-')), resourcesDir: 'resources', ai, today: () => t.slice(0, 10), now: () => t, send: () => {}, notify: n => seen.push(n) }); await x.api.signUp('Maya', 'tea-shop-2026', 'maya'); after(() => x.close()); return { api: x.api, tick: () => { seen.length = 0; x.tick(); return seen.map(n => n.key) }, at: (n: string) => { t = n }, keys: () => x.api.overview().cards.map(c => c.key) } }
test('cards: the first day, then tablets by the clock', async () => {
  const m = await fresh('2026-12-29T07:00')
  assert.deepEqual(m.keys().map(k => k.replace(/^conflict:.*/, 'conflict')), ['brief:2026-12-29', 'conflict', 'setup:tablets', 'feel:2026-12-29', 'q:report:muscle pain or weakness:2026-12']); m.api.answerCard('brief:2026-12-29', 'ok')
  m.api.answerCard('setup:tablets', 'yes'); assert.ok(m.api.overview().reminders.settings.tablets); assert.ok(m.keys().includes('setup:times'))
  m.at('2026-12-29T08:00'); assert.equal(m.keys()[0], 'dose:2026-12-29:morning')
  m.api.answerCard('dose:2026-12-29:morning', 'later'); assert.ok(!m.keys().includes('dose:2026-12-29:morning')); m.at('2026-12-29T08:20'); assert.equal(m.keys()[0], 'dose:2026-12-29:morning')
  m.at('2026-12-29T09:01'); assert.ok(!m.keys().includes('dose:2026-12-29:morning'), 'never "take it now" after an hour'); assert.ok(m.keys().includes('late:2026-12-29:morning'))
  assert.match(m.api.answerCard('late:2026-12-29:morning', 'no'), /Don't take double/); assert.deepEqual(m.api.overview().reminders.taken, [])
  m.api.answerCard('dose:2026-12-29:meal1', 'taken'); assert.deepEqual(m.api.overview().reminders.taken, ['meal1']); assert.throws(() => m.api.answerCard('dose:2026-12-29:meal1', 'taken'), /already/)
})
test('the daily briefing: once a day, only what is still to come, never before something that cannot wait', async () => {
  const m = await fresh('2026-12-29T07:00'), brief = () => m.api.overview().cards.find(c => c.brief), lines = () => brief()?.brief!.map(b => b.text)
  assert.deepEqual(lines(), ['Tablets at 8:00 am, 8:30 am, 7:00 pm and 9:00 pm']); assert.equal(m.keys()[0], 'brief:2026-12-29')
  m.api.answerCard('brief:2026-12-29', 'ok'); assert.equal(brief(), undefined); m.at('2026-12-29T18:00'); assert.equal(brief(), undefined, 'once a day')
  await m.api.ask(null, 'I feel dizzy'); m.api.addReminder({ text: 'Call the clinic', date: '2026-12-30', time: '15:00' })
  m.at('2026-12-30T09:00'); assert.deepEqual(lines(), ['Tablets at 7:00 pm and 9:00 pm', 'Call the clinic, 3:00 pm', 'I remember: dizziness. I will ask how it is.'])
  m.at('2026-12-30T13:00'); assert.equal(brief()!.title, 'The rest of your day')
  await m.api.ask(null, 'I have chest pain'); assert.match(m.keys()[0], /^alert:/); assert.ok(m.keys().indexOf('brief:2026-12-30') > 0, 'danger comes first')
  m.at('2027-02-08T07:00'); assert.match(lines()![0], /^Your visit is tomorrow\. .*[Dd]o not eat for 8 hours/)
  const none = await createBackend({ dataDir: mkdtempSync(join(tmpdir(), 'medsis-care-')), resourcesDir: 'resources', ai, today: () => '2026-12-29', now: () => '2026-12-29T07:00', send: () => {} }); after(() => none.close())
  await none.api.signUp('Hari', 'tea-shop-2026', 'patient'); assert.ok(!none.api.overview().cards.some(c => c.brief), 'nothing to say, nothing shown')
})
test('the AI is woken by the first look of the day, and only once', async () => {
  let t = '2026-12-29T07:00', woken = 0, ready = () => {}
  const x = await createBackend({ dataDir: mkdtempSync(join(tmpdir(), 'medsis-care-')), resourcesDir: 'resources', ai: { ...ai, warm: () => { woken++; return new Promise<void>(ok => { ready = ok }) } }, today: () => t.slice(0, 10), now: () => t, send: () => {} }); after(() => x.close())
  await x.api.signUp('Maya', 'tea-shop-2026', 'maya'); assert.equal(x.api.overview().warming, true); x.api.overview(); assert.equal(woken, 1)
  ready(); await new Promise(r => setTimeout(r, 5)); assert.equal(x.api.overview().warming, false); assert.equal(woken, 1)
})
test('cards: feeling unwell is written down and followed up; danger goes to the danger rules', async () => {
  const m = await fresh(new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 11) + '12:00'), day = m.api.overview().today
  m.api.answerCard(`feel:${day}`, 'bad'); const c = m.api.overview().cards.find(x => x.key === `where:${day}`)!; assert.equal(c.answers.find(a => a.id === 'chest')!.ask, 'I have chest pain')
  m.api.answerCard(c.key, 'fever'); await m.api.ask(null, c.answers.find(a => a.id === 'fever')!.ask!); assert.equal(m.api.overview().history[0].data.what, 'Fever'); assert.ok(m.keys()[0].startsWith('alert:'), 'her papers mention fever, so it leads')
  const id = m.api.overview().history[0].id, next = new Date(Date.parse(day) + 2 * 86400000).toISOString().slice(0, 10); m.at(next + 'T12:00'); assert.equal(id, m.api.overview().episodes[0].entryId); const check = m.keys()[0]; assert.match(check, /^check:/)
  m.api.answerCard(check, 'gone'); assert.equal(m.api.overview().history[0].data.ongoing, 'No'); assert.ok(!m.keys().some(k => k.startsWith('alert:')))
  assert.equal(m.api.overview().moods.length, 7)
})
test('every danger tile really sets off the danger rules', async () => {
  const m = await fresh('2026-12-29T12:00'); m.api.answerCard('feel:2026-12-29', 'bad')
  for (const a of m.api.overview().cards.find(c => c.tiles)!.answers.filter(a => ['chest', 'breath'].includes(a.id))) assert.equal(m.api.messages(await m.api.ask(null, a.ask!)).at(-1)!.kind, 'urgent', a.label)
})
test('one small question a day, and never one a doctor should answer', async () => {
  const m = await fresh('2026-12-29T12:00'), seen: string[] = []
  for (let d = 0; d < 21; d++) {
    m.at(new Date(Date.parse('2026-12-29') + d * 86400000).toISOString().slice(0, 10) + 'T12:00')
    const q = m.api.overview().cards.filter(c => c.key.startsWith('q:')); assert.ok(q.length <= 1)
    for (const c of q) { seen.push(c.title); m.api.answerCard(c.key, c.answers.some(a => a.id === 'no') ? 'no' : 'done') } assert.ok(!m.keys().some(k => k.startsWith('q:')))
  }
  assert.ok(seen.length >= 5); assert.doesNotMatch(seen.join(' '), /allerg|diabetes|pressure\?|pneumonia|did you have|mother/i, seen.join(' | '))
})
test('pop-ups: one gentle repeat, a check-in, a question, and nothing at night', async () => {
  const m = await fresh('2026-12-29T07:00'); m.api.answerCard('setup:tablets', 'yes'); const all: string[] = []
  for (let t = 0; t < 24 * 60; t++) { m.at(`2026-12-30T${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`); for (const k of m.tick()) all.push(`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')} ${k.split(':')[0]}`) }
  assert.deepEqual(all, ['08:00 dose', '08:30 again', '08:30 dose', '09:00 again', '10:30 feel', '16:30 question', '19:00 dose', '19:30 again', '21:00 dose', '21:30 again'].sort((a, b) => a.slice(0, 5).localeCompare(b.slice(0, 5))))
})
test('the calendar remembers each day: how she felt, what she ticked, and what the papers and she wrote', () => {
  now = '2027-04-05T09:00'; b.api.feel('good'); b.api.tookDose('morning', true); b.api.saveEntry({ category: 'reading', data: { kind: 'Blood pressure', value: '128/80', when: '2027-04-05' } })
  now = '2027-04-06T09:00'; b.api.feel('bad'); b.api.feel('okay'); b.api.addReminder({ text: 'Buy strips', date: '2027-04-09', time: '10:00' })
  assert.throws(() => b.api.feel('great' as never), /No such answer/)
  const o = b.api.overview(), log = new Map(o.log.map(x => [x.day, x])), days = dayItems(o)
  assert.deepEqual(log.get('2027-04-05'), { day: '2027-04-05', mood: 'good', taken: ['morning'] }); assert.equal(log.get('2027-04-06')!.mood, 'okay', 'she can change her mind the same day')
  assert.deepEqual(days.get('2027-04-05')!.map(x => x.title), ['Blood pressure 128/80']); assert.deepEqual(days.get('2027-04-09')!.map(x => [x.kind, x.title, x.more]), [['own', 'Buy strips', '10:00 am']])
  assert.equal(days.get('2027-02-09')![0].kind, 'visit', 'the visit comes first on its day'); assert.deepEqual([...days.values()].flat().filter(x => /Eye screening|Flu vaccine/.test(x.title) && x.kind === 'visit'), [], 'what is known only to the month is on no day')
  const test = days.get('2026-02-10')!; assert.ok(test.some(x => x.kind === 'number' && x.refs.length)); assert.ok(test.some(x => x.kind === 'paper'))
  assert.match(dayWords('2027-04-05', days.get('2027-04-05')!, 'good', 1), /^5 April 2027, felt good, 1 ticked, 128\/80$/)
})
