/** The laptop shows the phone's day: the same goals, the same streak, and the numbers the phone counted. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import type { Ai } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'
import { goalsFor, partOf, progress, settle, streak } from '../src/main/game.ts'
import { addDays } from '../src/shared/dates.ts'
import type { Advice, End } from '../src/shared/types.ts'

const ai = { model: 'fake', status: async () => ({ state: 'no-model', model: 'fake', vision: false }), json: async () => { throw new Error('no AI') } } as unknown as Ai
const today = '2026-12-29', b = await createBackend({ dataDir: mkdtempSync(join(tmpdir(), 'medsis-game-')), resourcesDir: 'resources', ai, today: () => today, now: () => today + 'T10:00', send: () => {}, notify: () => {}, port: 1 })
await b.api.signUp('Maya', 'tea-shop-2026', 'maya'); after(() => b.close())
const w = b.world(), { slots } = b.api.overview().reminders, goals = goalsFor(w.record, w.advice, w.docs, slots), tablets = slots.map(s => s.id)
/** What the phone sends: lines of `care` and `taken`. */
const look = (care: { [key: string]: string }, taken: { [day: string]: string[] } = {}, now = today + 'T10:00') => progress(w.record, w.advice, w.docs, slots, new Map(Object.entries(care).map(([k, answer]) => [k, { answer, at: '' }])), d => taken[d] ?? [], now)
const yes = (day: string, ...h: string[]) => Object.fromEntries(h.map(x => [`habit:${x}:${day}`, 'yes'])), back = (n: number) => addDays(today, -n)

test('the same eight goals as on the phone', () => {
  assert.deepEqual(goals.map(g => g.id).sort(), ['habit:feet', 'habit:greens', 'habit:salt', 'habit:sugar', 'habit:walk', 'med:Atorvastatin', 'med:Losartan', 'med:Metformin'])
  const said = (text: string) => goalsFor({ ...w.record, medicines: [] }, [{ id: 'x', kind: 'other', text, by: '', date: today, icon: 'doctor', more: '', refs: [] } as Advice], [], []).map(g => g.id)
  assert.deepEqual(['Drink 2 litres of water a day.', 'Drink no more than 1 litre of water daily', 'Avoid fruit juice', 'Do the breathing exercise twice a day.', 'Keep this letter safe'].map(t => said(t)[0]), ['habit:water', 'habit:fluidlimit', undefined, 'habit:own-x', undefined])
})
test('steps, minutes and doses fill a goal', () => {
  const walk = goals.find(g => g.id === 'habit:walk')!, on = (answers: { [k: string]: string }) => partOf(walk, { date: today, taken: [], answers })
  assert.deepEqual([on({ steps: '1200', stepgoal: '3000' }), on({ steps: '9000' }), on({ cardio: '10' }), on({ cardio: '10', cardiogoal: '30', steps: '3000', stepgoal: '3000' }), on({ 'habit:walk': 'no' })], [.4, 0, 1, 1, 0])
  assert.equal(partOf(goals.find(g => g.id === 'med:Metformin')!, { date: today, taken: ['meal1'], answers: {} }), .5)
})
test('rest, forgiveness and the streak', () => {
  const ends = (e: End[]) => new Map(e.map((x, i) => [back(i + 1), x])), day = { date: today, taken: [], answers: {} }
  assert.equal(streak(ends(['kept', 'rest', 'kept', 'forgiven', 'kept', 'missed', 'kept']), today), 3); assert.equal(streak(new Map(), today), 0)
  assert.equal(settle(goals, day, new Map()), 'forgiven'); assert.equal(settle(goals, day, new Map([[back(6), 'forgiven']])), 'missed'); assert.equal(settle(goals, day, new Map([[back(7), 'forgiven']])), 'forgiven')
  assert.equal(settle(goals, { ...day, answers: { feel: 'bad' } }, new Map()), 'rest'); assert.equal(settle([], day, new Map()), 'rest')
})
test('shows what the phone sent', () => {
  const care = { [`day:${back(1)}`]: 'kept', [`day:${back(2)}`]: 'kept', [`stepgoal:${today}`]: '3000', [`steps:${today}`]: '1200', [`sleep:${today}`]: '420' }
  const p = look(care, { [today]: ['morning'] })
  assert.deepEqual([p.streak, p.done, p.goals.length, p.phone, p.steps, p.stepGoal, p.sleep, p.pulse], [2, 1, 8, true, 1200, 3000, 420, undefined]); assert.deepEqual(p.week.map(x => x.end), ['kept', '', '', '', '', '', '']); assert.equal(p.week[1].day, today)
  // Good enough, but the night tablet is still to come. Then it counts at once.
  const good = { ...care, ...yes(today, 'walk', 'sugar', 'salt') }
  assert.equal(look(good, { [today]: tablets.filter(t => t !== 'night') }, today + 'T20:00').streak, 2); assert.equal(look(good, { [today]: tablets }, today + 'T21:05').streak, 3)
})
test('a phone that was off does not end the streak', () => {
  const care = { [`day:${back(3)}`]: 'kept', ...yes(back(2), 'walk', 'sugar', 'salt') }
  assert.equal(look(care, { [back(2)]: tablets }).streak, 2, 'a good day counts, a day without news is forgiven'); assert.equal(look({ [`day:${back(3)}`]: 'kept' }).streak, 0, 'two are not')
  assert.equal(look({ [`stepgoal:${back(6)}`]: '3000' }).phone, true); assert.equal(look({ [`stepgoal:${back(7)}`]: '3000' }).phone, false, 'a phone not heard of for a week is connected again')
  const none = look({}); assert.deepEqual([none.streak, none.phone, none.steps], [0, false, undefined])
})
