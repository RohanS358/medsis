/** Settled facts in plain words, each line with its sources. These are the only lines an answer can contain. */
import type { Doc, Entry, Medicine, Passage, Ref, Statement } from '../shared/types.ts'
import { daysBetween, human, humanise } from '../shared/dates.ts'
import { dose, ref, type Record } from './record.ts'
import { summary } from './history.ts'

/** The first `keep` lines always come together, so an old dose never appears without the current one, or a result without the doctor's words. */
export interface Fact { id: string; topic: string; lines: Statement[]; boost: number; keep: number }

const list = (x: string[]) => x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x.at(-1)}`
export const reading = (p: { value: number; value2?: number }) => p.value2 ? `${p.value}/${p.value2}` : String(p.value)
const unit = (u: string) => u === '%' ? '%' : ' ' + u

const NAMES: { [key: string]: string } = { hba1c: 'long-term blood sugar (HbA1c)', bp: 'blood pressure', ldl: 'LDL cholesterol', weight: 'weight', glucose: 'fasting glucose', creatinine: 'creatinine (a kidney test)', egfr: 'eGFR (a kidney test)', potassium: 'potassium' }

export function buildFacts(r: Record, docs: Doc[], entries: Entry[], today: string): Fact[] {
  const out: Fact[] = []
  const passages = docs.flatMap(d => d.sections.flatMap(s => s.passages))
  const add = (id: string, topic: string, boost: number, lines: (Statement | false | undefined)[], keep = 1) => out.push({ id, topic, boost, keep, lines: lines.filter(x => !!x) })
  const say = (text: string, ...refs: (Ref | undefined)[]): Statement => ({ text, refs: refs.filter(x => !!x) })
  const decided = (m: Medicine) => m.events.filter(e => e.action !== 'reported' && e.action !== 'confirmed').at(-1)!

  const now = r.medicines.filter(m => m.status === 'current'), gone = r.medicines.filter(m => m.status !== 'current')
  if (now.length) add('meds-now', 'All your medicines, tablets, strips you should be taking now', 1.7, [
    say(`You have ${now.length} medicines to take now: ${list(now.map(m => `${m.name} ${dose(m)}`)).replace(/, (once|twice)/g, ' $1')}.`, ...now.map(m => decided(m).ref)),
    gone.length > 0 && say(`These are no longer on your list: ${list(gone.map(m => `${m.name} (${m.status === 'stopped' ? 'stopped' : 'short course, finished'} ${human(m.since.slice(0, 7))})`))}.`, ...gone.map(m => decided(m).ref)),
  ], 2)
  for (const m of r.medicines) {
    const key = decided(m), start = m.events[0], name = m.name.toLowerCase()
    const conflict = r.disagreements.find(d => d.medicine === m.name), again = m.events.filter(e => e.action === 'confirmed').at(-1)
    const about = docs.flatMap(d => d.sections.flatMap(s => withContext(s.passages))).filter(p => p.text.includes(name) && /side effect|can cause|can upset|no dizziness/i.test(p.text))
    add('med-' + m.name, `${m.name} ${m.purpose}, how much, dose, ${m.status}`, 1.7, [
      m.status === 'current' ? say(`Your ${name} now is ${dose(m)}. ${key.by} ${m.oldDoses.length ? 'set this dose' : 'started it'} on ${human(key.date)}.`, key.ref)
        : m.status === 'stopped' ? say(`${m.name} was stopped on ${human(m.since)} by ${key.by}.${key.ref.kind === 'paper' && /do not take/i.test(key.ref.quote) ? ' The note says "Do not take".' : ''}`, key.ref)
        : say(`${m.name} was a short course given on ${human(m.since)}: ${dose(m)}. It is finished.`, key.ref),
      m.status === 'current' && again && again.date > key.date && say(`On ${human(again.date)}, ${again.by} wrote to continue ${name} at the same dose.`, again.ref),
      ...m.oldDoses.map(o => say(`Before that, your ${name} was ${o.mg} mg. That older dose ended on ${human(o.until)}.`, o.ref)),
      conflict && say(/not checked against records/.test(conflict.settled) ? `The hospital paper of ${conflict.a.label.split(', ').at(-1)} lists ${name} ${conflict.a.text}, but it says that list was "as told by the patient, not checked against records".` : `The paper of ${conflict.a.label.split(', ').at(-1)} lists ${name} ${conflict.a.text}, but that is a list of what you took before, not a decision.`, conflict.a.ref),
      ...about.map(p => quoted(p)),
      m.status !== 'finished' && say(`You were first given ${name} on ${human(start.date)}.`, start.ref),
    ])
  }
  for (const x of r.listed) add('listed-' + x.name, `${x.name}, how much, dose, medicines on an old list`, 1.4, [say(`A paper of ${human(x.date)} lists ${x.name.toLowerCase()} ${x.text} as something you took. None of your papers shows a doctor prescribing it, so I don't count it as yours to take now. Please ask your doctor.`, x.ref)])
  for (const d of r.disagreements) add('conflict-' + d.id, 'Papers that disagree, contradict, do not match', 1.6, [
    say(`Your papers disagree in one place: ${d.title.split('about ')[1]}. ${d.a.label} says ${d.a.text}. ${d.b.label} says ${d.b.text}.`, d.a.ref, d.b.ref), say(d.settled, d.settledBy)], 2)
  for (const s of r.series) {
    const first = s.points[0], last = s.points.at(-1)!, name = NAMES[s.key] ?? s.label
    const word = last.value < first.value ? 'gone down' : last.value > first.value ? 'gone up' : 'stayed the same'
    add('series-' + s.key, `${s.label} results over time, getting better, now`, ['hba1c', 'bp', 'ldl', 'weight'].includes(s.key) ? 1.5 : 1, [
      s.points.length > 1 ? say(`Your ${name} has ${word}: ${s.points.map(p => `${reading(p)}${unit(s.unit)} on ${human(p.date, p === last)}`).join(', ')}.`, last.ref, ...s.points.slice(0, -1).map(p => p.ref))
        : say(`Your ${name} was measured once: ${reading(first)}${unit(s.unit)} on ${human(first.date)}.`, first.ref),
      s.doctorSays && say(`On ${human(s.doctorSays.date)} the doctor wrote: "${s.doctorSays.text}"`, s.doctorSays.ref),
      !!s.range && say(`The laboratory's usual range for this test is ${s.range}${s.range.match(/\d$/) ? unit(s.unit) : ''}.`, s.points.filter(p => /lab/i.test(p.where)).at(-1)?.ref),
    ], s.doctorSays ? 2 : 1)
  }
  const main = r.series.filter(s => ['hba1c', 'bp', 'ldl'].includes(s.key) && s.points.length > 1)
  if (main.length) add('overall', 'Overall, is your condition improving, how are you doing, getting better, health this year', 1.5, [
    say(`Since ${human(main[0].points[0].date)}: ${list(main.map(s => `your ${NAMES[s.key]} went from ${reading(s.points[0])} to ${reading(s.points.at(-1)!)}`))}.`, ...main.map(s => s.points.at(-1)!.ref)),
    ...[...new Map(main.flatMap(s => s.doctorSays ? [[s.doctorSays.text, s.doctorSays] as const] : [])).values()].map(x => say(`On ${human(x.date)} the doctor wrote: "${x.text}"`, x.ref)),
  ], 3)
  const bring = passages.findLast(p => /^Bring all current medicines/i.test(p.text))
  for (const u of r.upcoming) {
    const visit = u.id === 'visit' && u.date >= today
    add('next-' + u.id, `${u.title}, when is the next one${visit ? ', next appointment, before the blood test, eat, fasting, water' : ', due'}${u.id === 'eyes' ? ', eye damage, eye result' : ''}`, 1.4, [
      say(u.id === 'pneumonia' ? u.note : visit ? `Your next visit is on ${u.when}, in ${daysBetween(today, u.date)} days, to see ${u.title.replace('Visit to ', '')}. ${u.note}` : `${u.title}: next one ${u.when.replace(/^Around/, 'around')}. ${u.note}`, u.ref), visit && bring && quoted(bring)], 2)
  }
  if (r.allergies.length) add('allergy', 'What you are allergic to, allergy, allergic', 1.5, r.allergies.map(a => say(`You are allergic to ${a.name.toLowerCase()}${a.reaction && ` (${a.reaction})`}.`, a.ref)))
  const found = passages.find(p => /newly diagnosed/i.test(p.text)), pressure = passages.find(p => /^High blood pressure\.$/.test(p.text) && p.section === 'Assessment'), when = docs.find(d => d.id === found?.docId)
  if (found && when) add('diagnosis', 'When were you first told, diagnosed, diagnosis, what illness, condition do you have, diabetes', 1.1, [
    say(`${when.author || when.org || 'A doctor'} wrote on ${human(when.date)} that you have ${found.text.split(',')[0].toLowerCase()}, "newly diagnosed"${pressure ? ', and high blood pressure' : ''}.`, ref(found), pressure && ref(pressure))])
  const target = passages.filter(p => /agree a target|still above target/i.test(p.text)), agree = target.find(p => /agree a target/i.test(p.text))
  if (target.length) add('target', 'Target, goal, what number should it be, HbA1c target', 1.3, [say('Your papers use the word "target", but none of them gives your target number for blood sugar, blood pressure or cholesterol.', ...target.map(ref)), agree && quoted(agree)], 2)
  for (const d of docs) {
    const all = d.sections.flatMap(x => x.passages), when = (w: string) => all.map(p => p.text.match(new RegExp(`^${w} (\\d{4}-\\d{2}-\\d{2})`))?.[1]).find(Boolean)
    const came = when('Admitted'), left = when('Discharged'), why = d.sections.find(x => x.title === 'Diagnosis')?.passages[0]
    if (!came || !left || !why) continue
    const illness = why.text.replace(/\.$/, '').toLowerCase(), better = passages.find(p => /^Fully recovered/.test(p.text) && docs.find(x => x.id === p.docId)!.date > d.date)
    add('stay-' + d.id, 'What happened in hospital, hospital stay, why were you in hospital', 1.6, [
      say(`You were in ${d.org || 'hospital'} from ${human(came, false)} to ${human(left)}. The diagnosis was: ${illness}.`, ref(why)),
      ...all.filter(p => p.section === 'Hospital stay' && !/;/.test(p.text)).slice(0, 2).map(p => quoted(p)), better && quoted(better)], 4)
  }
  for (const e of entries) add('you-' + e.id, `What you told me, my history, ${LABEL[e.category]}`, 1.3, [say(`You wrote in About me (${LABEL[e.category]}): ${summary(e)}.`, { kind: 'you', entryId: e.id, quote: summary(e) })])
  const people = [...new Map(docs.filter(d => d.author).map(d => [d.author, d] as const)).values()].sort((a, b) => Number(/visit/i.test(b.title)) - Number(/visit/i.test(a.title)))
  add('people', 'Who is my doctor, name of the doctor, nurse, who treated me', 1.4, people.slice(0, 1).map(d => say(`Your visit notes are signed by ${[d.author, d.org].filter(Boolean).join(', ')}.`, authorLine(d)))
    .concat(people.length > 1 ? [say(`Others who signed your papers: ${list(people.slice(1).map(d => d.org ? `${d.author} (${d.org})` : d.author))}.`, ...people.slice(1).map(authorLine))] : []))
  for (const p of safePassages(docs)) out.push({ id: p.id, topic: `${p.title}. ${p.section}`, boost: p.row ? 0.7 : /^(Result|Diagnosis|Assessment)$/.test(p.section) ? 1.4 : 1, keep: 1, lines: [quoted(p)] })
  return out
}

const authorLine = (d: Doc): Ref => { const i = Math.max(0, d.lines.findIndex(l => l.text.includes(' by: ' + d.author)), d.lines.findIndex(l => l.text.includes(d.author))); return { kind: 'paper', docId: d.id, lines: [i], quote: d.lines[i].text } }

/** A line copied word for word from a paper. */
const quoted = (p: Passage): Statement => ({ quote: true, text: `"${humanise(p.text)}"`, refs: [ref(p)] })
const LABEL: { [k: string]: string } = { illness: 'past illness', allergy: 'allergy', medicine: 'medicine', family: 'family history', symptom: 'symptom', habit: 'daily habit', reading: 'home reading' }

/** Papers lines that are safe to show the AI: old medicine instructions are left out, because the facts above replace them. */
export function safePassages(docs: Doc[]): (Passage & { row: boolean; title: string })[] {
  const latest = docs.filter(d => d.personal).map(d => d.date).sort().at(-1)
  return docs.flatMap(d => d.sections.flatMap(s => withContext(s.passages).filter(p =>
    !/medicine|medication|drug|supply|^continue$|^rx$|℞|prescription|^treatment/i.test(s.title) && !/\d\s*(mg|mcg|µg|units?|iu)\b(?!\/)/i.test(p.text) && !/^(age|sex|dob|date of birth|mrn|uhid|lab no|patient)\b/i.test(p.text) && !/all three medicines/i.test(p.text)
    && !(s.tables.length && /test|measurement|investigation|parameter|analyte/i.test(s.tables[0].header[0]) && s.tables.some(t => t.rows.some(r => r.lines.join() === p.lines.join())))
    && !/^(Next (visit|appointment|review)|Follow[- ]?up on|Do not eat|Water is allowed|Pneumonia vaccine|To be discussed)/.test(p.text) // the visit facts say this
    && !(/^Return in/.test(p.text) && d.date !== latest),
  ).map(p => ({ ...p, title: d.title, row: s.tables.some(t => t.rows.some(r => r.lines.join() === p.lines.join())) }))))
}

/** "This often settles." means nothing alone, so it stays with the sentence before it. */
function withContext(list: Passage[]): Passage[] {
  const out: Passage[] = []
  for (const p of list) {
    const before = out.at(-1)
    if (before && /^(This|It|That|The result is|Do not drive until this|To be discussed)\b/.test(p.text)) out[out.length - 1] = { ...before, text: `${before.text} ${p.text}`, lines: [...new Set([...before.lines, ...p.lines])] }
    else out.push(p)
  }
  return out
}

/** What has changed since a paper was written, so an old paper can't mislead her. */
export function changedSince(r: Record, doc: Doc): string[] {
  const out: string[] = []
  for (const m of r.medicines) {
    const here = m.events.filter(e => e.ref.kind === 'paper' && e.ref.docId === doc.id)
    if (!here.length) continue
    const mg = here.at(-1)!.mg
    if (m.status === 'stopped' && m.since > doc.date) out.push(`${m.name} was stopped on ${human(m.since)}.`)
    else if (m.status === 'current' && mg !== null && mg !== m.mg) out.push(`${m.name} is now ${dose(m)}, not ${mg} mg.`)
  }
  return out
}
