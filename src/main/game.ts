/** Today's goals, how the days went, and the streak. The same rules as the phone's Game.kt and Asked.kt, so both show the same day; phone/golden.ts checks the goals.
 *  Only reads: the phone settles each day and writes it down ("day:<date>"), and this laptop receives that like any other line. */
import type { Advice, Doc, DoseSlot, End, Progress } from '../shared/types.ts'
import { addDays } from '../shared/dates.ts'
import { habitsIn } from './advice.ts'
import type { Record } from './record.ts'
import { LATE, minutes } from './reminders.ts'

export interface Goal { /** "med:Metformin" or "habit:walk" */ id: string; title: string; icon: string; /** Times of day, for a tablet. */ slots: string[] }
/** One day of answers, keyed without the date: "habit:walk", "late:night", "feel", "steps", "stepgoal", "cardio", "cardiogoal". */
export interface Day { date: string; taken: string[]; answers: { [key: string]: string } }
type Answers = Map<string, { answer: string; at: string }>

/** Further things doctors ask for every day. "Limit your fluids" must never become "drink water", so limits come first. */
const MORE: [id: string, title: string, icon: string, re: RegExp][] = [
  ['fluidlimit', 'Keep to your fluid limit', 'water', /(limit|restrict|reduce|less|not more than|no more than|maximum)\b.*\b(fluids?|water|drinks?)\b|\bfluid restriction/i],
  ['water', 'Drink water', 'water', /\b(drink|plenty of|enough|intake of)\b.*\b(water|fluids?)\b|\b(water|fluids?)\b.*\b(litres?|liters?|glasses)\b/i],
  ['oil', 'Easy on oil and fat', 'meal2', /\b(oily|fried|fatty|fat|ghee|butter|saturated)\b/i],
  ['fruit', 'Eat fruit', 'leaf', /^(?!.*\b(avoid|limit|less|no)\b).*\bfruits?\b/i],
  ['sleep', 'Sleep enough', 'night', /\bsleep\b.*\bhours?\b|\bhours?\b.*\bsleep\b/i],
  ['bp', 'Measure blood pressure', 'heart', /\b(check|measure|monitor|record|keep a (record|diary))\b.*\b(blood pressure|bp)\b/i],
  ['glucose', 'Measure blood sugar', 'needle', /\b(check|measure|monitor|record|test)\b.*\b(blood sugar|glucose|sugar level)/i],
  ['weigh', 'Weigh yourself', 'chart', /\b(weigh yourself|check your weight|(record|monitor) (your )?weight)/i],
]
const DAILY = /\b(daily|every ?day|each day|(once|twice|three times) (a|per) day|every (morning|evening|night))\b/i

/** Tablets first, then what the doctor asked, then what a leaflet adds. A medicine whose time is not clear gives no goal: times are never guessed. */
export function goalsFor(r: Record, advice: Advice[], docs: Doc[], slots: DoseSlot[]): Goal[] {
  const tablets = r.medicines.filter(m => m.status === 'current').flatMap((m): Goal[] => { const at = slots.filter(s => s.medicines.some(x => x.startsWith(m.name + ' '))).map(s => s.id); return at.length ? [{ id: `med:${m.name}`, title: m.name + (m.mg ? ` ${m.mg} mg` : ''), icon: 'pill', slots: at }] : [] })
  const habits = habitsIn(advice, docs), some = (general: boolean) => habits.filter(h => h.general === general).map((h): Goal => ({ id: `habit:${h.id}`, title: h.title, icon: h.icon, slots: [] }))
  const more = advice.filter(a => a.kind === 'other' || a.kind === 'habit').flatMap((a): Goal[] => {
    const m = MORE.find(([, , , re]) => re.test(a.text))
    return m ? [{ id: `habit:${m[0]}`, title: m[1], icon: m[2], slots: [] }] : a.kind === 'other' && DAILY.test(a.text) && a.icon !== 'phone' ? [{ id: `habit:own-${a.id}`, title: a.text.replace(/\.$/, ''), icon: 'doctor', slots: [] }] : []
  })
  return [...tablets, ...some(false), ...more.filter((g, i) => more.findIndex(x => x.id === g.id) === i), ...some(true)]
}

/** How far a goal is, from 0 to 1: doses taken, or steps walked. 1 is done. Ten active minutes count as a walk when no paper names a number. */
export function partOf(g: Goal, d: Day): number {
  if (g.slots.length) return g.slots.filter(s => d.taken.includes(s)).length / g.slots.length
  if (d.answers[g.id] === 'yes') return 1
  if (g.id !== 'habit:walk') return 0
  const n = (k: string) => Number(d.answers[k]) || 0
  return Math.min(1, Math.max(n('stepgoal') && n('steps') / n('stepgoal'), n('cardio') / (n('cardiogoal') || 10)))
}
const done = (goals: Goal[], d: Day) => goals.filter(g => partOf(g, d) === 1).length

/** Two thirds of the goals make a good day. One miss in a week is forgiven. */
export function settle(goals: Goal[], d: Day, before: Map<string, End>): End {
  if (!goals.length || d.answers.feel === 'bad') return 'rest'
  if (done(goals, d) * 3 >= goals.length * 2) return 'kept'
  return [1, 2, 3, 4, 5, 6].some(n => ['forgiven', 'missed'].includes(before.get(addDays(d.date, -n)) ?? '')) ? 'missed' : 'forgiven'
}
/** Kept days in a row, up to today. Rest and forgiven days neither add to it nor end it. */
export function streak(ends: Map<string, End>, today: string): number {
  for (let n = 0, day = ends.has(today) ? today : addDays(today, -1); ; day = addDays(day, -1)) { const e = ends.get(day); if (!e || e === 'missed') return n; if (e === 'kept') n++ }
}

/** `now` is local time, "2026-12-29T21:30". */
export function progress(r: Record, advice: Advice[], docs: Doc[], slots: DoseSlot[], answers: Answers, taken: (day: string) => string[], now: string): Progress {
  const today = now.slice(0, 10), goals = goalsFor(r, advice, docs, slots)
  const on = (date: string): Day => ({ date, taken: taken(date), answers: Object.fromEntries([...answers].filter(([k]) => k.includes(date)).map(([k, a]) => [k.replace(`:${date}`, ''), a.answer])) })
  const d = on(today), ends = new Map<string, End>([...answers].filter(([k, a]) => k.startsWith('day:') && k.slice(4) < today && ['kept', 'rest', 'forgiven', 'missed'].includes(a.answer)).map(([k, a]) => [k.slice(4), a.answer as End]))
  // Days the phone has not settled yet, because it was off or out of reach: judged the same way here, but not written down.
  const last = [...ends.keys()].sort().at(-1)
  if (last) for (let day = addDays(last, 1); day < today; day = addDays(day, 1)) ends.set(day, settle(goals, on(day), ends))
  // Today counts at once when it is good enough and no tablet is still to come. Only a finished day can count against her.
  const settled = slots.every(s => d.taken.includes(s.id) || ['yes', 'no', 'unsure'].includes(d.answers[`late:${s.id}`]) || minutes(now.slice(11, 16)) - minutes(s.time) > LATE)
  if (settled && settle(goals, d, ends) === 'kept') ends.set(today, 'kept')
  const number = (k: string) => Number(d.answers[k]) || undefined, monday = addDays(today, -((new Date(today).getUTCDay() + 6) % 7))
  return {
    streak: streak(ends, today), resting: d.answers.feel === 'bad', done: done(goals, d), goals: goals.map(g => ({ id: g.id, title: g.title, icon: g.icon, part: partOf(g, d) })),
    week: [0, 1, 2, 3, 4, 5, 6].map(n => { const day = addDays(monday, n); return { day, end: ends.get(day) ?? '' } }),
    phone: [0, 1, 2, 3, 4, 5, 6].some(n => answers.has(`stepgoal:${addDays(today, -n)}`)), steps: d.answers.steps === undefined ? undefined : Number(d.answers.steps) || 0, stepGoal: number('stepgoal'), active: number('cardio'), sleep: number('sleep'), pulse: number('pulse'),
  }
}
