/** What Medsis brings to Maya by itself, one card at a time, in order of importance. Rules only: the AI has no part in this. */
import type { Advice, Alert, Card, Contact, DoseSlot, Entry, Episode, Overview, OwnReminder, Person, ReminderSettings } from '../shared/types.ts'
import { clock12, daysBetween, human, sign } from '../shared/dates.ts'
import { alertKey, dangers, forDoctor } from '../shared/episodes.ts'
import { ago } from '../shared/dates.ts'
import { fasting, type Habit } from './advice.ts'
import { symptomsIn } from './history.ts'
import type { Record } from './record.ts'
import { LATE, minutes, SLOT_TITLE, slots } from './reminders.ts'
import { list, SAY } from './saying.ts'

/** Four in the afternoon: most of the day is behind her, and there is still time. */
const HABIT_FROM = 16 * 60

export interface Moment {
  now: string; record: Record; settings: ReminderSettings; taken: string[]; own: OwnReminder[]; entries: Entry[]; alerts: Alert[]
  strips: number; episodes: Episode[]; contacts: Contact[]; /** Who shares theirs with her. Only an open warning of theirs is brought up. */ people: Person[]; canStart: boolean; advice: Advice[]; /** The habit whose turn it is. */ habit: Habit | null
  /** What she answered before: card key -> answer and when. "later:<time>" hides a card until then. */
  answers: Map<string, { answer: string; at: string }>
}

const OK = { id: 'ok', label: 'OK', icon: 'check' }, LATER = { id: 'later', label: 'Later', icon: 'clock', quiet: true }
const yes = (label = 'Yes', go?: Card['answers'][number]['go']) => ({ id: 'yes', label, icon: 'check', go }), no = (label = 'No') => ({ id: 'no', label, icon: 'x', quiet: true })

/** A tap says it in the conversation, so it is looked after the same way as words. */
export const FEELINGS: { id: string; label: string; icon: string; ask: string }[] = [
  { id: 'chest', label: 'Chest pain', icon: 'heart', ask: 'I have chest pain' }, { id: 'breath', label: 'Hard to breathe', icon: 'wind', ask: 'I have trouble breathing' },
  { id: 'dizzy', label: 'Dizzy', icon: 'dizzy', ask: 'I feel dizzy' }, { id: 'tired', label: 'Very tired', icon: 'tired', ask: 'I feel very tired' }, { id: 'fever', label: 'Fever', icon: 'fever', ask: 'I have a fever' },
  { id: 'stomach', label: 'Upset stomach', icon: 'stomach', ask: 'I have an upset stomach' }, { id: 'legs', label: 'Aching legs', icon: 'legs', ask: 'My legs are aching' }, { id: 'swelling', label: 'Swollen feet', icon: 'feet', ask: 'My feet are swollen' },
]

/** What to offer when she says she is not well: what she had lately first, then what her own papers warn about, then the common rest. */
export function feelingsFor(r: Record, episodes: Episode[], passages: Parameters<typeof symptomsIn>[2], day: string): Overview['feelings'] {
  const known = FEELINGS.map(f => ({ ...f, is: symptomsIn(f.ask, r.watches, passages)[0] })), out: Overview['feelings'] = []
  for (const e of episodes.toReversed()) {
    if (out.length === 3 || e.answers.mistake || daysBetween(e.at.slice(0, 10), day) > 90) continue
    const same = known.find(k => k.is?.name === e.what), ask = same?.ask ?? `I have ${e.what.charAt(0).toLowerCase()}${e.what.slice(1)} again`
    // Offered only if the tap would be understood as the very same trouble.
    if (out.some(x => x.ask === ask) || symptomsIn(ask, r.watches, passages)[0]?.name !== e.what) continue
    out.push({ label: same?.label ?? e.what, icon: same?.icon ?? 'pain', ask, note: ago(e.at.slice(0, 10), day) })
  }
  const rest = known.filter(k => !out.some(x => x.ask === k.ask)), papers = rest.filter(k => k.is?.watch)
  return [...out, ...[...papers, ...rest.filter(k => !papers.includes(k))].map(k => ({ label: k.label, icon: k.icon, ask: k.ask, note: '' }))]
}

/** Her day in at most four short lines. Only what is still to come; an empty day gets no briefing. */
export function briefing(m: Moment, left: DoseSlot[]): (NonNullable<Card['brief']>[number] & { say: string })[] {
  const day = m.now.slice(0, 10), time = m.now.slice(11), out: ReturnType<typeof briefing> = []
  const tablets = left.filter(s => s.time > time), visit = m.record.upcoming.find(u => u.id === 'visit'), days = visit ? daysBetween(day, visit.date) : -1
  if (visit && days >= 0 && days <= 1) out.push({ icon: 'doctor', text: `Your visit is ${days ? 'tomorrow' : 'today'}. ${visit.note}`, say: SAY.briefVisit(days, visit.note) })
  if (tablets.length) out.push({ icon: 'pill', text: `${tablets.length === 1 ? 'Tablet' : 'Tablets'} at ${list(tablets.map(s => clock12(s.time)))}`, say: SAY.briefTablets(tablets.map(s => clock12(s.time)), m.settings.tablets) })
  for (const o of m.own.filter(o => (o.date === 'daily' || o.date === day) && o.time > time).slice(0, 2)) out.push({ icon: 'bell', text: `${o.text}, ${clock12(o.time)}`, say: SAY.briefOwn(o) })
  const before = m.episodes.findLast(e => !e.over && e.at.slice(0, 10) < day)
  if (before) out.push({ icon: 'heart', text: `I remember: ${before.what.toLowerCase()}. I will ask how it is.`, say: SAY.briefBefore(before) })
  return out.slice(0, 4)
}

export function cards(m: Moment): Card[] {
  const day = m.now.slice(0, 10), clock = minutes(m.now.slice(11)), out: Card[] = []
  const hidden = (key: string) => {
    const a = m.answers.get(key)
    if (!a) return false
    if (a.answer.startsWith('later:')) return m.now < a.answer.slice(6)
    return true
  }
  const add = (c: Card) => { if (!hidden(c.key)) out.push(c) }

  // 0. Looking in again on what she told, and making sure a doctor hears about a danger sign.
  const due = m.episodes.filter(e => !e.over && e.checkAt && e.checkAt <= m.now).sort((a, b) => Number(b.urgent) - Number(a.urgent))
  const lookIn = (urgent: boolean) => { for (const e of due) if (e.urgent === urgent) add({ key: `check:${e.id}:${e.checkAt}`, tone: e.urgent ? 'red' : 'coral', level: e.urgent ? 'urgent' : undefined, emergency: e.urgent, icon: e.urgent ? 'urgent' : 'heart', title: 'How are you now?', detail: `${e.what}, ${human(e.at.slice(0, 10), false)} at ${clock12(e.at.slice(11))}`, say: SAY.check(e, day), answers: [{ id: 'gone', label: 'All gone', icon: 'good' }, { id: 'still', label: 'Still there', icon: 'okay', quiet: true }, { id: 'worse', label: 'Worse', icon: 'bad', quiet: true }] }) }
  lookIn(true)
  for (const e of m.episodes.filter(e => e.urgent && e.over && !e.answers.doctor && !e.answers.mistake && daysBetween(e.over.slice(0, 10), day) < 7)) add({ key: `doctor:${e.id}`, tone: 'amber', level: 'check', icon: 'doctor', title: 'Did a doctor hear about this?', detail: `${e.what}, ${human(e.at.slice(0, 10), false)}. It is all on your doctor's page.`, say: SAY.doctor(e, day), answers: [yes(), { id: 'notyet', label: 'Not yet', icon: 'clock', quiet: true }, { id: 'see', label: 'See the page', icon: 'see', go: 'visit', quiet: true }] })
  for (const g of forDoctor(m.episodes, day)) { const n = g.episodes.filter(e => daysBetween(e.at.slice(0, 10), day) < 7).length; if (!g.urgent && n >= 3) add({ key: `often:${g.what}:${g.episodes.length}`, tone: 'amber', level: 'check', icon: 'calendar', title: `${g.what}: ${n} times this week`, detail: 'Please phone the clinic instead of waiting for your visit.', say: SAY.often(g.what, n), answers: [OK, { id: 'see', label: 'See the page', icon: 'see', go: 'visit', quiet: true }] }) }
  // While a check is waiting, its warning does not say the same thing twice.
  const followed = new Set(due.map(e => e.entryId))

  // "Take something sugary" is for the day she measured it, not for the days after. It stays on her page.
  const old = new Set(m.alerts.filter(a => a.level === 'urgent').flatMap(a => m.entries.filter(e => e.category === 'reading' && !!e.data.when && e.data.when < day && a.refs.some(r => r.kind === 'you' && r.entryId === e.id)).map(e => e.id)))

  // 1. Warnings from what she wrote. An urgent one comes back every day until it is no longer true.
  const warn = (level: Alert['level']) => { for (const a of m.alerts) if (a.level === level && !a.refs.some(r => r.kind === 'you' && (followed.has(r.entryId) || old.has(r.entryId)))) {
    add({ key: `alert:${a.title}${a.level === 'urgent' ? ':' + day : ''}`, tone: a.level === 'urgent' ? 'red' : 'amber', level: a.level, icon: a.level === 'urgent' ? 'urgent' : 'alert', title: a.title, emergency: a.emergency, detail: a.body, say: a.say ?? [a.title + '.', a.body], refs: a.refs.toSorted((x, y) => Number(x.kind === 'you') - Number(y.kind === 'you')), answers: [OK, { id: 'see', label: 'Show me', icon: 'see', go: 'history', quiet: true }] })
  } }
  warn('urgent')
  // 2. Tablets that are due now. After an hour it only asks whether she took it: a late nudge could lead to a double dose.
  const today = slots(m.record, m.settings).slots.filter(s => !m.taken.includes(s.id)), past = (t: string) => clock - minutes(t)
  if (m.settings.tablets) {
    for (const s of today.filter(s => past(s.time) >= 0 && past(s.time) <= LATE)) add({ key: `dose:${day}:${s.id}`, tone: 'teal', icon: sign(s), title: SLOT_TITLE[s.id], detail: s.medicines.join(' and '), say: SAY.dose(s), answers: [{ id: 'taken', label: 'Taken', icon: 'check' }, LATER] })
  }
  // Someone who shares theirs with her needs help. Hers come first; a danger sign stays until they are answered or it is over, an urgent warning until she has read it.
  for (const p of m.people) {
    const open = dangers(p.update), e = open[0], see = { id: 'see', label: 'See how they are', icon: 'see', go: `person:${p.id}` as const }
    if (e) add({ key: `kin:${p.id}:${open.map(x => x.id).join('-')}${open.some(x => x.quiet) ? ':quiet' : ''}`, tone: 'red', level: 'urgent', icon: 'urgent', title: `${p.name} may need help`, detail: `${e.what}, ${human(e.at.slice(0, 10), false)} at ${clock12(e.at.slice(11))}`, say: SAY.kin(p.name, e, day), answers: [see, { ...OK, quiet: true }] })
    // One card for each person: danger signs first.
    const a = p.update?.alerts.find(a => a.level === 'urgent' && !hidden(alertKey(p.id, a.title, day)))
    if (a && !out.some(c => c.key.startsWith(`kin:${p.id}:`))) add({ key: alertKey(p.id, a.title, day), tone: 'red', level: 'urgent', icon: 'urgent', title: `${p.name} may need help`, detail: a.title, say: SAY.kinAlert(p.name, a.title), answers: [see] })
  }
  // The day, once. After what can't wait, before everything that can.
  const brief = briefing(m, today)
  if (brief.length) add({ key: `brief:${day}`, tone: 'teal', icon: 'medsis', title: clock < 12 * 60 ? 'Your day' : 'The rest of your day', detail: '', brief: brief.map(({ icon, text }) => ({ icon, text })), say: SAY.brief(clock < 12 * 60, brief.map(b => b.say)), answers: [{ id: 'ok', label: 'Thank you', icon: 'check' }] })
  lookIn(false)
  warn('check')
  if (m.settings.tablets) {
    const late = today.filter(s => past(s.time) > LATE).at(-1)
    if (late) add({ key: `late:${day}:${late.id}`, tone: 'amber', icon: late.id, title: `Did you take your ${SLOT_TITLE[late.id].replace(/^./, c => c.toLowerCase())}?`, detail: late.medicines.join(' and '), say: SAY.late(late), answers: [yes(), no(), { id: 'unsure', label: 'Not sure', icon: 'ask', quiet: true }] })
  }
  // 3. Her own reminders, until she says they are done.
  for (const o of m.own) if (o.date === 'daily' ? past(o.time) >= 0 : `${o.date}T${o.time}` <= m.now) add({ key: `own:${o.id}:${o.date === 'daily' ? day : o.date}`, tone: 'coral', icon: 'bell', title: o.text, detail: 'You asked me to remind you', say: SAY.own(o), answers: [{ id: 'done', label: 'Done', icon: 'check' }, LATER] })
  // 4. The visit, and checks that are due.
  for (const u of m.record.upcoming) {
    const left = daysBetween(day, u.date)
    if (u.id === 'visit') {
      const mine = { id: 'see', label: 'My questions', icon: 'ask', go: 'questions' as const, quiet: true }
      if (left === 0) add({ key: `visit:${u.date}:day`, tone: 'teal', icon: 'doctor', title: 'Your visit is today', detail: `${u.note} Bring all your medicines.`, say: SAY.visitSoon(u, left), refs: [u.ref], answers: [OK, mine] })
      else if (left === 1) add({ key: `visit:${u.date}:eve`, tone: 'teal', icon: 'doctor', title: 'Your visit is tomorrow', detail: `${u.note} Bring all your medicines.`, say: SAY.visitSoon(u, left), refs: [u.ref], answers: [OK, mine] })
      else if (left > 1 && left <= 7) add({ key: `visit:${u.date}:week`, tone: 'teal', icon: 'doctor', title: `${left} days until your visit`, detail: human(u.date), say: SAY.visitWeek(u, left), refs: [u.ref], answers: [OK, mine] })
      // A blood test on an empty stomach: her papers say how long, only she knows what time it is.
      const at = m.answers.get(`test:${u.date}`)?.answer, food = fasting(u, at)
      if (food && left >= 1 && left <= 7) add({ key: `test:${u.date}`, tone: 'teal', icon: 'needle', title: 'What time is your blood test?', detail: `You can't eat for ${food.hours} hours before it. I will remind you.`, say: SAY.testTime(food.hours), tiles: true, refs: [u.ref], answers: [...['08:00', '09:00', '10:00', '11:00'].map(t => ({ id: t, label: clock12(t), icon: 'clock' })), { id: 'unknown', label: 'Not sure', icon: 'ask', quiet: true }] })
      if (food && ((left === 1 && clock >= 18 * 60) || (left === 0 && m.now.slice(11) < (food.stop ? at! : '10:00')))) add({ key: `nofood:${u.date}:${left}`, tone: 'amber', icon: 'nofood', title: food.line, detail: `For your blood test ${left ? 'tomorrow' : 'today'}`, say: SAY.noFood(food.line, left), refs: [u.ref], answers: [OK] })
      if (left < 0 && left >= -14) add({ key: `visit:${u.date}:after`, tone: 'teal', icon: 'doctor', title: 'How was your visit?', detail: 'Tell me what the doctor said', say: SAY.visitAfter(), answers: [{ id: 'see', label: 'Write it down', icon: 'pen', go: 'questions' }, { id: 'paper', label: 'Add the new paper', icon: 'paper', go: 'papers', quiet: true }] })
    } else if (u.id !== 'pneumonia' && left <= 14 && left >= -30) add({ key: `due:${u.id}:${u.date}`, tone: 'amber', icon: 'calendar', title: `${u.title} is due`, detail: u.when, say: SAY.due(u), refs: [u.ref], answers: [{ id: 'remind', label: 'Remind me to call', icon: 'bell' }, { ...OK, quiet: true }] })
  }
  // 5. Two papers that disagree: the reason this app exists, so it never waits its turn as a question.
  for (const d of m.record.disagreements) add({ key: `conflict:${d.id}`, tone: 'amber', icon: 'papers', title: d.title, level: 'check', detail: `${d.b.text === 'Stopped' ? 'It was stopped. Do not go by the paper that still lists it.' : `Go by this one: ${d.b.text}.`}${d.question ? ' It is on your list for the doctor.' : ''}`, say: SAY.conflict(d), refs: [d.settledBy], answers: [OK, { id: 'see', label: 'Show me both', icon: 'see', go: 'clash', quiet: true }] })
  // 6. Setting up, by asking instead of by settings.
  if (!m.record.medicines.length && !m.record.upcoming.length) add({ key: 'setup:papers', tone: 'teal', icon: 'papers', title: 'Do you have papers from a doctor?', detail: 'I can read them and remember them for you.', say: SAY.papers(), answers: [{ ...yes('Yes, add them', 'papers') }, no('Not now')] })
  else if (!m.settings.tablets) add({ key: 'setup:tablets', tone: 'teal', icon: 'bell', title: 'Shall I remind you about your tablets?', detail: '', say: SAY.tablets(), answers: [yes('Yes, please'), no('Not now')] })
  else add({ key: 'setup:times', tone: 'teal', icon: 'clock', title: 'Are these good times?', detail: slots(m.record, m.settings).slots.map(s => clock12(s.time)).join('  ·  '), say: SAY.times(slots(m.record, m.settings).slots.map(s => clock12(s.time))), answers: [yes('Yes, good'), { id: 'change', label: 'Change', icon: 'pen', go: 'reminders', quiet: true }] })
  // 7. How she is, and how yesterday's trouble is.
  if (m.settings.checkins) {
    const trouble = m.entries.filter(e => e.category === 'symptom' && e.data.ongoing !== 'No' && !m.episodes.some(x => x.entryId === e.id) && e.createdAt.slice(0, 10) < day).at(-1)
    if (trouble) add({ key: `still:${trouble.id}:${day}`, tone: 'coral', icon: 'heart', title: `Still there? ${trouble.data.what}`, detail: '', say: SAY.still(trouble.data.what), answers: [{ id: 'gone', label: 'All gone', icon: 'good' }, { id: 'still', label: 'Still there', icon: 'bad', quiet: true }] })
    add({ key: `feel:${day}`, tone: 'coral', icon: 'heart', title: 'How do you feel today?', detail: '', say: SAY.feel(), faces: true, answers: [{ id: 'good', label: 'Good', icon: 'good' }, { id: 'okay', label: 'So-so', icon: 'okay' }, { id: 'bad', label: 'Not well', icon: 'bad' }] })
    if (m.answers.get(`feel:${day}`)?.answer === 'bad') add({ key: `where:${day}`, tone: 'coral', icon: 'heart', title: 'What is wrong?', detail: '', say: SAY.where(), tiles: true, answers: [...FEELINGS, { id: 'other', label: 'Something else', icon: 'talk', go: 'history' }] })
  }
  // 8. One small question a day, never a form. Only things she alone can know: what her papers say, or a doctor should settle, is never asked of her.
  const askedToday = [...m.answers].some(([k, a]) => k.startsWith('q:') && a.at.slice(0, 10) === day)
  if (m.settings.checkins && !askedToday) {
    const visit = m.record.upcoming.find(u => u.id === 'visit' && u.date > day), month = day.slice(0, 7), pool: Card[] = []
    const ask = (key: string, icon: string, title: string, detail: string, answers: Card['answers'], refs?: Card['refs'], say?: string[]) => pool.push({ key: 'q:' + key, tone: 'coral', icon, title, detail, say: say ?? SAY.ask[key.split(':')[0] as keyof typeof SAY.ask], answers, refs })
    // What her own doctor asked of her comes before what Medsis would like to know.
    const has = m.entries.filter(e => e.category === 'symptom' && e.data.ongoing !== 'No').flatMap(e => symptomsIn(e.data.what, m.record.watches, []).map(x => x.name))
    for (const a of m.advice.filter(a => a.kind === 'report')) { const is = symptomsIn(a.what!, m.record.watches, [])[0]; const lately = [...m.answers].some(([k, x]) => k.startsWith(`q:report:${a.what!.toLowerCase()}:`) && daysBetween(x.at.slice(0, 10), day) < 28); if (is && !has.includes(is.name) && !lately) ask(`report:${a.what!.toLowerCase()}:${month}`, 'talk', `Any ${a.what}?`, `${a.by} asked you to report this`, [{ id: 'no', label: 'No, none', icon: 'good' }, { id: 'yes', label: 'Yes', icon: 'bad', quiet: true, ask: `I have ${a.what}` }], [a.refs[0]], SAY.report(a)) }
    const jobs = m.advice.filter(a => a.kind === 'job' && !a.done)
    for (const a of jobs) ask(`job:${a.id}`, a.icon, a.text.replace(/\.$/, ''), `${a.by} asked for this, ${ago(a.date, day)}. Is it done?`, [{ id: 'done', label: 'Yes, done', icon: 'check' }, ...a.strips ? [{ id: 'sort', label: 'Sort them with me', icon: 'pill', go: 'strips' as const, quiet: true }] : [], { id: 'later', label: 'Not yet', icon: 'clock', quiet: true }], [a.refs[0]], SAY.job(a))
    if (!m.strips && !jobs.some(a => a.strips)) ask('strips', 'pill', 'Any old tablet strips at home?', '', [yes('Yes, sort them', 'strips'), no()])
    if (!m.contacts.length) ask('family', 'people', 'Who helps look after you?', '', [yes('Add someone', 'family'), no('Nobody now')])
    if (!m.entries.some(e => e.category === 'medicine')) ask('remedy', 'leaf', 'Do you take any herbs, teas or shop tablets?', '', [yes('Yes, tell you', 'history'), no()])
    if (!m.entries.some(e => e.category === 'reading' && daysBetween(e.data.when || day, day) < 30)) ask(`reading:${month}`, 'heart', 'Did you measure your blood pressure at home?', '', [yes('Yes, add it', 'results'), no()])
    if (m.canStart) ask('start', 'medsis', 'Shall I wake up with your laptop?', 'So I never miss a reminder', [yes('Yes, please'), no()])
    if (visit) ask(`doctor:${month}`, 'doctor', 'Anything new to ask the doctor?', '', [yes('Yes, add it', 'questions'), no()])
    const next = pool.find(c => !hidden(c.key))
    if (next) out.push(next)
  }
  // 9. One daily habit, late in the day when there is something to say, and never while she is unwell.
  const h = m.habit, unwell = m.answers.get(`feel:${day}`)?.answer === 'bad' || m.episodes.some(e => !e.over) || m.alerts.some(a => a.level === 'urgent')
  if (m.settings.habits && h && !unwell && clock >= HABIT_FROM && ![...m.answers].some(([k, a]) => k.startsWith('habit:') && a.at.slice(0, 10) === day)) out.push({ key: `habit:${h.id}:${day}`, tone: 'coral', icon: h.icon, title: h.ask, detail: h.kept ? `You were doing well. ${h.kept}` : h.general ? `General advice from a leaflet: "${h.text}"` : `${h.by}: "${h.text}"`, say: SAY.habit(h), refs: [h.ref], answers: [yes(), no('Not today')] })
  return out
}
