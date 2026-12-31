/** When to remind her of what. Rules only: the doses come from her papers, the clock times from her. */
import type { DayPart, DoseSlot, OwnReminder, ReminderSettings } from '../shared/types.ts'
import { addDays, daysBetween, human } from '../shared/dates.ts'
import { fasting } from './advice.ts'
import { dose, type Record } from './record.ts'

export interface Notice { key: string; title: string; body: string; page: 'reminders' | 'visit' | 'home' | 'family'; /** Another key to count as shown with this one. */ also?: string }
/** Her papers say "morning", "at night" and "with meals", never a time. These are only starting points for her to change. */
export const DEFAULTS: ReminderSettings = { tablets: false, visits: true, checkins: true, habits: true, times: { morning: '08:00', meal1: '08:30', afternoon: '13:00', meal2: '19:00', evening: '18:00', night: '21:00' } }
/** What she saved, plus any time of day an older Medsis did not have yet. */
export const withDefaults = (was: Partial<ReminderSettings>): ReminderSettings => ({ ...DEFAULTS, ...was, times: { ...DEFAULTS.times, ...was.times } })
const NAME: { [k in DoseSlot['id']]: string } = { morning: 'Morning', meal1: 'With your first main meal', afternoon: 'Afternoon', meal2: 'With your second main meal', evening: 'Evening', night: 'Night' }

const PARTS: [DayPart, RegExp][] = [['morning', /morning|breakfast/], ['afternoon', /afternoon|midday|noon|lunch/], ['evening', /evening|dinner|supper/], ['night', /night|\bbed/]]
/** "with meals" and "after food" count. "before meals" and "on an empty stomach" do not. */
const withMeal = (how: string) => /\b(with|after|during)\b[^,;]*\b(meals?|food|breakfast|lunch|dinner|supper)\b/.test(how) && !/\b(not|without|empty|before)\b/.test(how)
/** Meals have no fixed part of the day, so the time she eats decides. */
const mealPart = (time: string): DayPart => time < '12:00' ? 'morning' : time < '17:00' ? 'afternoon' : 'evening'

export function slots(r: Record, s: ReminderSettings): { slots: DoseSlot[]; unclear: string[] } {
  const by = new Map<DoseSlot['id'], string[]>(), unclear: string[] = [], food = new Set<string>()
  for (const m of r.medicines.filter(m => m.status === 'current')) {
    const often = /\bonce\b/.test(m.how) ? 1 : /\btwice\b/.test(m.how) ? 2 : /\bthree times\b/.test(m.how) ? 3 : 0, text = `${m.name} ${m.mg ?? ''} mg`, said = PARTS.filter(([, x]) => x.test(m.how)).map(([id]) => id)
    // As many times named as tablets a day, or it is not clear.
    const at: DoseSlot['id'][] | null = often && said.length === often ? said : often === 1 && said.join() === 'evening,night' ? ['night'] : often === 2 && /meal|food/.test(m.how) ? ['meal1', 'meal2'] : null
    if (at && withMeal(m.how)) food.add(text)
    if (at) for (const a of at) by.set(a, [...(by.get(a) ?? []), text]); else unclear.push(`${m.name} ${dose(m)}`) // never guess a time
  }
  return { slots: (['morning', 'meal1', 'afternoon', 'evening', 'meal2', 'night'] as const).filter(id => by.has(id)).map(id => ({ id, name: NAME[id], time: s.times[id], medicines: by.get(id)!, part: id === 'meal1' || id === 'meal2' ? mealPart(s.times[id]) : id, food: by.get(id)!.filter(x => food.has(x)) })).sort((a, b) => a.time.localeCompare(b.time)), unclear }
}

export const SLOT_TITLE: { [k in DoseSlot['id']]: string } = { morning: 'Morning tablet', meal1: 'Tablet with your first meal', afternoon: 'Afternoon tablet', meal2: 'Tablet with your second meal', evening: 'Evening tablet', night: 'Night tablet' }

export const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
/** Later than this, a tablet reminder is dropped: "take your tablets" three hours late could lead to a double dose. */
export const LATE = 60

export interface State { settings: ReminderSettings; taken: Set<string>; shown: Set<string>; own: OwnReminder[]
  /** Whether she already said how she feels today, and whether there is a small question waiting. */
  felt?: boolean; question?: boolean; habit?: boolean; /** The time she gave for a blood test, by its day. */ testAt?: (date: string) => string | undefined }

/** What to show at this minute. `now` is local time, "2026-12-28T08:00". Each key is shown once. */
export function due(now: string, r: Record, s: State): Notice[] {
  const day = now.slice(0, 10), clock = minutes(now.slice(11, 16)), out: Notice[] = []
  const passed = (time: string, late = 24 * 60) => clock >= minutes(time) && clock - minutes(time) <= late
  if (s.settings.tablets) for (const x of slots(r, s.settings).slots) {
    // No medicine names: other people may see the screen.
    if (passed(x.time, LATE) && !s.taken.has(`${day}:${x.id}`) && !s.shown.has(`dose:${day}:${x.id}`)) out.push({ key: `dose:${day}:${x.id}`, title: 'Time for your tablets', body: `${x.name}. Tap to see which.`, page: 'home', also: clock - minutes(x.time) > 20 ? `again:${day}:${x.id}` : undefined })
    // One gentle repeat, well inside the hour, and only if the first one was on time.
    else if (s.shown.has(`dose:${day}:${x.id}`) && clock - minutes(x.time) >= 30 && passed(x.time, LATE) && !s.taken.has(`${day}:${x.id}`)) out.push({ key: `again:${day}:${x.id}`, title: 'Did you take your tablets?', body: 'Tap to tell me.', page: 'home' })
  }
  if (s.settings.visits && passed('09:00')) for (const u of r.upcoming) {
    const left = daysBetween(day, u.date)
    if (u.id === 'visit') {
      if (left === 7) out.push({ key: `visit7:${u.date}`, title: 'Your visit is in one week', body: `${human(u.date)}. Look through your questions and add any new ones.`, page: 'visit' })
      if (left === 1) out.push({ key: `visit1:${u.date}`, title: 'Your visit is tomorrow', body: `${u.note} Bring all your medicines.`, page: 'visit' })
      const food = left === 1 && clock >= 20 * 60 ? fasting(u, s.testAt?.(u.date)) : null
      if (food) out.push({ key: `nofood:${u.date}`, title: food.line, body: 'For your blood test tomorrow.', page: 'home' })
      if (left === 0) out.push({ key: `visit0:${u.date}`, title: 'Your visit is today', body: u.note, page: 'visit' })
    } else if (u.id !== 'pneumonia' && left <= 14 && left >= -30) out.push({ key: `due:${u.id}:${u.date}`, title: `${u.title}: due ${u.when.replace(/^Around/, 'around')}`, body: 'Ask the clinic about booking it.', page: 'visit' })
  }
  for (const o of s.own) if ((o.date === 'daily' ? passed(o.time, LATE) : (o.date < day || (o.date === day && passed(o.time))))) out.push({ key: `own:${o.id}:${o.date === 'daily' ? day : o.date}`, title: 'Your reminder', body: o.text, page: 'home' })
  if (s.settings.checkins && !s.felt && passed('10:30', LATE)) out.push({ key: `feel:${day}`, title: 'How are you today?', body: 'Tap to tell me.', page: 'home' })
  // One pop-up for either: a habit never adds another.
  if ((s.question || s.habit) && passed('16:30', LATE)) out.push({ key: `question:${day}`, title: 'One small question for you', body: 'It takes a second.', page: 'home' })
  return out.filter(n => !s.shown.has(n.key))
}

const WEEK = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

/** "remind me to call the clinic tomorrow at 10" -> what, which day, what time. Null if there is no time to be sure of. */
export function parseReminder(said: string, now: string): { text: string; date: string; time: string } | null {
  const q = said.toLowerCase(), today = now.slice(0, 10)
  const t = q.match(/\b(?:at|by|around)\s+(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|o'?clock)?\b/) ?? q.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)/)
  let time = ''
  if (t) {
    let h = Number(t[1])
    const pm = /^p/.test(t[3] ?? '') || (!/^a/.test(t[3] ?? '') && h < 12 && (/\b(evening|afternoon|tonight|night)\b/.test(q) || h < 7)) // "at 5" is five in the afternoon
    if (pm && h < 12) h += 12
    if (/^a/.test(t[3] ?? '') && h === 12) h = 0
    if (h > 23 || Number(t[2] ?? 0) > 59) return null
    time = `${String(h).padStart(2, '0')}:${t[2] ?? '00'}`
  } else time = /\bmorning\b/.test(q) ? '08:00' : /\bafternoon\b/.test(q) ? '14:00' : /\b(evening|tonight)\b/.test(q) ? '18:00' : /\b(at|every) night\b/.test(q) ? '21:00' : ''
  if (!time) return null
  const day = WEEK.findIndex(d => new RegExp(`\\b${d}\\b`).test(q)), dow = new Date(today + 'T00:00:00Z').getUTCDay()
  let date = /\b(every ?day|daily|every (morning|evening|night|afternoon))\b/.test(q) ? 'daily' : /\btomorrow\b/.test(q) ? addDays(today, 1) : day >= 0 ? addDays(today, (day - dow + 7) % 7 || 7) : today
  if (date === today && time <= now.slice(11, 16)) date = addDays(today, 1)
  const text = said.replace(/^.*?\bremind me\s*(to|about|that|of)?\s*/i, '').replace(/\b(at|by|around)\s+\d{1,2}([:.]\d{2})?\s*(am|pm|a\.m\.|p\.m\.|o'?clock)?/i, '').replace(/\b\d{1,2}([:.]\d{2})?\s*(am|pm)\b/i, '').replace(/\b(every ?day|daily|tomorrow|today|tonight|(on|next|this)\s+\w+day|every (morning|evening|night|afternoon)|in the (morning|evening|afternoon)|at night|morning|evening|afternoon)\b/gi, '').replace(/\s+/g, ' ').replace(/[\s,.]+$/, '').trim()
  return text ? { text: text.charAt(0).toUpperCase() + text.slice(1), date, time } : null
}
