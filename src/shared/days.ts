/** What is known about each day, for the calendar: visits, reminders, troubles, readings, tests and papers. Only what has a real day is here. */
import type { Overview, Ref } from './types.ts'
import { clock12, human } from './dates.ts'
import { shown } from './summary.ts'

export interface DayItem { kind: 'visit' | 'own' | 'urgent' | 'felt' | 'number' | 'paper'; icon: string; /** For the small space on the calendar. */ short: string; title: string; more: string; refs: Ref[] }
/** The most important first, because the calendar shows only the first ones. */
const ORDER: DayItem['kind'][] = ['visit', 'urgent', 'own', 'felt', 'number', 'paper']

export function dayItems(o: Pick<Overview, 'upcoming' | 'reminders' | 'episodes' | 'history' | 'series' | 'docs'>): Map<string, DayItem[]> {
  const days = new Map<string, DayItem[]>(), put = (day: string, x: DayItem) => { if (/^\d{4}-\d{2}-\d{2}$/.test(day)) days.set(day, [...days.get(day) ?? [], x]) }
  const visit = o.upcoming.find(u => u.id === 'visit')
  if (visit) put(visit.date, { kind: 'visit', icon: 'doctor', short: 'Visit', title: visit.title, more: '', refs: [visit.ref] })
  for (const r of o.reminders.own) if (r.date !== 'daily') put(r.date, { kind: 'own', icon: 'bell', short: r.text, title: r.text, more: clock12(r.time), refs: [] })
  for (const e of o.episodes) if (!e.answers.mistake) put(e.at.slice(0, 10), { kind: e.urgent ? 'urgent' : 'felt', icon: e.urgent ? 'urgent' : 'heart', short: e.what, title: e.what, more: `${clock12(e.at.slice(11))}, you said "${e.said}"`, refs: [] })
  for (const e of o.history) if (e.category === 'reading') put(e.data.when || e.createdAt.slice(0, 10), { kind: 'number', icon: 'chart', short: e.data.value, title: `${e.data.kind} ${e.data.value}`, more: ['Measured at home', e.data.note].filter(Boolean).join('. '), refs: [{ kind: 'you', entryId: e.id, quote: `${e.data.kind} ${e.data.value}` }] })
  const tests = new Map<string, { text: string; ref: Ref }[]>()
  for (const s of o.series) for (const p of s.points) tests.set(p.date, [...tests.get(p.date) ?? [], { text: `${s.label} ${shown(p)} ${s.unit}`.trim(), ref: p.ref }])
  for (const [day, t] of tests) put(day, { kind: 'number', icon: 'chart', short: t.length === 1 ? t[0].text : `${t.length} results`, title: t.length === 1 ? 'Test result' : `${t.length} test results`, more: t.map(x => x.text).join(', '), refs: t.map(x => x.ref) })
  for (const d of o.docs) { const p = d.sections.flatMap(s => s.passages)[0]; if (d.personal && d.date) put(d.date, { kind: 'paper', icon: 'paper', short: d.title, title: d.title, more: d.org, refs: p ? [{ kind: 'paper', docId: d.id, lines: p.lines, quote: p.text }] : [] }) }
  for (const list of days.values()) list.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))
  return days
}
/** One day in words, for someone who can't see the colours. */
export const dayWords = (day: string, items: DayItem[], mood = '', ticked = 0) => [human(day), mood && { good: 'felt good', okay: 'felt so-so', bad: 'not well' }[mood], ticked && `${ticked} ticked`, ...items.map(x => x.short)].filter(Boolean).join(', ')
