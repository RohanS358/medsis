/** What followed when she said something is wrong: which small question comes next, when to look in again, and how it reads to a doctor. Rules only. */
import type { CareQuestion, Episode, Update } from './types.ts'
import { placeIn, placeWords } from './places.ts'
import { addDays, clock12, daysBetween, human } from './dates.ts'

export const plusMinutes = (at: string, n: number) => new Date(Date.parse(at + 'Z') + n * 60000).toISOString().slice(0, 16)
export const minutesBetween = (a: string, b: string) => Math.round((Date.parse(b + 'Z') - Date.parse(a + 'Z')) / 60000)

const Q: { [id: string]: CareQuestion } = {
  help: { id: 'help', title: 'Is help coming?', answers: [{ id: 'called', label: 'Yes, I called', icon: 'phone' }, { id: 'over', label: 'It has stopped', icon: 'good' }, { id: 'alone', label: 'Nobody answers', icon: 'alert' }] },
  since: { id: 'since', title: 'When did it start?', answers: [{ id: 'just now', label: 'Just now', icon: 'clock' }, { id: 'today', label: 'Today', icon: 'morning' }, { id: 'yesterday', label: 'Yesterday', icon: 'night' }, { id: 'some days ago', label: 'Days ago', icon: 'calendar' }] },
  strength: { id: 'strength', title: 'How strong is it?', answers: [{ id: 'mild', label: 'A little', icon: 'good' }, { id: 'quite strong', label: 'Quite strong', icon: 'okay' }, { id: 'very strong', label: 'Very strong', icon: 'bad' }] },
  length: { id: 'length', title: 'How long does it last?', answers: [{ id: 'a moment', label: 'A moment', icon: 'clock' }, { id: 'some minutes', label: 'Some minutes', icon: 'clock' }, { id: 'longer', label: 'Longer', icon: 'clock' }, { id: 'all the time', label: 'All the time', icon: 'clock' }] },
  doing: { id: 'doing', title: 'What were you doing?', answers: [{ id: 'resting', label: 'Resting', icon: 'tired' }, { id: 'walking or working', label: 'Walking, working', icon: 'feet' }, { id: 'eating', label: 'Eating', icon: 'meal1' }, { id: 'feeling upset', label: 'Feeling upset', icon: 'bad' }] },
  before: { id: 'before', title: 'Has it happened before?', answers: [{ id: 'first time', label: 'First time', icon: 'info' }, { id: 'a few times', label: 'A few times', icon: 'talk' }, { id: 'often', label: 'Often', icon: 'bell' }] },
}
/** Help comes before any question, and is asked again as long as nobody answers. Then one at a time, and each can be skipped. A mild trouble gets three at most. */
export function nextQuestion(e: Episode): CareQuestion | null {
  if (e.answers.stop) return null
  const wanted = e.urgent ? ['help', 'since', 'strength', 'length', 'doing', 'before'] : ['since', 'strength', 'before']
  const next = wanted.find(id => (!(id in e.answers) || (id === 'help' && e.answers.help === 'alone' && !e.over)) && !(id === 'since' && e.since))
  return next ? Q[next] : null
}
export const validAnswer = (question: string, answer: string) => answer === 'skip' || !!Q[question]?.answers.some(a => a.id === answer)

/** Ten minutes for a danger sign, then a little longer each time. Anything else waits for the evening, or the next morning. */
export function nextCheck(e: Pick<Episode, 'urgent' | 'checks'>, now: string): string {
  if (e.urgent) return plusMinutes(now, Math.min(10 * 2 ** e.checks.length, 60))
  const day = now.slice(0, 10)
  return !e.checks.length && now.slice(11) < '15:00' ? `${day}T18:00` : `${addDays(day, 1)}T10:00`
}
/** She was asked and has not answered for a while. */
export const isQuiet = (e: Episode, now: string) => e.urgent && !e.over && !!e.checkAt && minutesBetween(e.checkAt, now) >= 5

/** What someone who shares with her needs help with now: not over, not taken back, and nobody has answered. Newest first. */
export const dangers = (u: Update | null) => (u?.episodes ?? []).filter(e => e.urgent && !e.over && !e.mistake && !e.reply)
/** Red on their entry: a danger sign that is still open, or an urgent warning. */
export const needsHelp = (u: Update | null) => dangers(u).length > 0 || !!u?.alerts.some(a => a.level === 'urgent')
/** One warning of theirs on one day. Once she has read it in their summary, it is not brought up again that day. */
export const alertKey = (person: number, title: string, day: string) => `kin:${person}:alert:${title}:${day}`

/** One episode as a doctor would want it: her taps in a fixed order, nothing added. */
export function story(e: Episode): string {
  const a = Object.fromEntries(Object.entries(e.answers).filter(([, v]) => v !== 'skip')), Cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
  const time = (t: string) => t.slice(0, 10) === e.at.slice(0, 10) ? clock12(t.slice(11)) : `${human(t.slice(0, 10), false)}, ${clock12(t.slice(11))}`
  const since = e.since || a.since, still = e.checks.filter(c => c.answer !== 'gone')
  const place = placeWords(placeIn(e.said))
  return [place, since && `Started ${since}`, a.strength && Cap(a.strength), a.length && `Lasts ${a.length}`, a.doing && `Came while ${a.doing}`, a.before && (a.before === 'first time' ? 'First time' : `Had it ${a.before} before`),
    a.help === 'called' && 'Called for help', a.help === 'alone' && 'Could not reach anyone', still.length && `${still.at(-1)!.answer === 'worse' ? 'Worse' : 'Still there'} at ${time(still.at(-1)!.at)}`, e.over && `Gone by ${time(e.over)}`, a.doctor === 'yes' && 'A doctor has heard about it'].filter(Boolean).join('. ') + (Object.keys(a).length || place || since || still.length || e.over ? '.' : '')
}
/** The same trouble gathered together, newest first, dangers on top: the page a doctor reads. */
export function forDoctor<E extends Episode>(all: E[], today: string): { what: string; urgent: boolean; often: string; episodes: E[] }[] {
  const by = new Map<string, E[]>()
  for (const e of all.filter(e => !e.answers.mistake).toSorted((a, b) => b.at.localeCompare(a.at))) by.set(e.what, [...(by.get(e.what) ?? []), e])
  return [...by].map(([what, episodes]) => { const n = episodes.length, week = episodes.filter(e => daysBetween(e.at.slice(0, 10), today) < 7).length
    return { what, urgent: episodes.some(e => e.urgent), episodes, often: n === 1 ? 'Once' : `${n} times since ${human(episodes.at(-1)!.at.slice(0, 10), false)}${week > 1 && week < n ? `, ${week} this week` : ''}` } }).sort((a, b) => Number(b.urgent) - Number(a.urgent))
}
