/** Her health on one page, in the order a clinician reads it. Rules only: every line is copied or counted from her papers and notes, and says where it came from. */
import { ago, fromToday, human, humanise } from './dates.ts'
import { forDoctor, story } from './episodes.ts'
import type { Category, Doc, Overview, Point, Ref, Series, Update } from './types.ts'

export interface Fact { /** A picture for it. */ icon?: string; text: string; more?: string; refs: Ref[]; /** She said it herself. No paper confirms it. */ own?: boolean }
export interface Drug extends Fact { name: string; dose: string; /** Stopped or finished. */ past: boolean }
/** A place on the body picture, with what is known about it. */
export interface Spot { id: 'eyes' | 'thyroid' | 'lungs' | 'heart' | 'liver' | 'sugar' | 'fats' | 'kidneys' | 'feet' | 'brain' | 'ears' | 'teeth' | 'stomach' | 'gut' | 'gall' | 'spleen' | 'bones' | 'joints' | 'blood' | 'bladder' | 'prostate' | 'womb' | 'skin' | 'nerves'; label: string; value: string; more: string; series?: Series; /** For a number that came from someone else, without the series. */ mark?: Mark; refs: Ref[] }
/** '' when no paper says. */
export type Sex = 'Female' | 'Male' | ''
export const MAIN = ['hba1c', 'bp', 'ldl', 'weight']
export const shown = (p: { value: number; value2?: number }) => p.value2 ? `${p.value}/${p.value2}` : `${p.value}`

/** Which way it went. "Above range" beside a falling number would otherwise read as a rise. */
export const moved = (a: { value: number; value2?: number }, b: { value: number; value2?: number }) => { const n = b.value - a.value || (b.value2 ?? 0) - (a.value2 ?? 0); return n < 0 ? 'down from' : n > 0 ? 'up from' : 'the same as' }
/** The latest value beside the laboratory's own range. Null when the paper gives no range. */
export function against(s: Series): 'Inside' | 'Higher' | 'Lower' | null {
  const v = s.points.at(-1)!.value, n = (s.range.match(/[\d.]+/g) ?? []).map(Number)
  if (!n.length) return null
  if (/^below/.test(s.range)) return v < n[0] ? 'Inside' : 'Higher'
  if (/^above/.test(s.range)) return v > n[0] ? 'Inside' : 'Lower'
  return v < n[0] ? 'Lower' : v > (n[1] ?? Infinity) ? 'Higher' : 'Inside'
}

/** Commonly used laboratory alert limits. General, not from her papers, and only for tests that have them. BP is the level for urgent care. */
const ALERT: { [key: string]: { unit: string; low?: number; high?: number; high2?: number } } = { glucose: { unit: 'mg/dL', low: 54, high: 400 }, potassium: { unit: 'mmol/L', low: 2.5, high: 6 }, hb: { unit: 'g/dL', low: 7, high: 20 }, bp: { unit: 'mmHg', high: 180, high2: 120 } }
export type Mark = { is: 'Inside' | 'Higher' | 'Lower'; critical: boolean } | null
/** Good, higher, lower, or far enough out that a laboratory would phone. */
export function mark(s: Series): Mark {
  const p = s.points.at(-1)!, a = ALERT[s.key]?.unit === s.unit ? ALERT[s.key] : undefined
  if (a?.high !== undefined && (p.value >= a.high || (p.value2 ?? 0) >= (a.high2 ?? Infinity))) return { is: 'Higher', critical: true }
  if (a?.low !== undefined && p.value <= a.low) return { is: 'Lower', critical: true }
  const is = against(s)
  return is && { is, critical: false }
}
const PICTURE: [RegExp, string][] = [[/diabet|sugar/i, 'needle'], [/pressure|heart|chest pain/i, 'heart'], [/chest|lung|cough|breath|asthma/i, 'wind'], [/dizz/i, 'dizzy'], [/fever/i, 'fever'], [/tired|weak/i, 'tired'], [/stomach|vomit|loose/i, 'stomach'], [/leg|calf|calves|ankle|muscle/i, 'legs'], [/feet|foot/i, 'feet'], [/eye|sight|vision/i, 'see']]
const picture = (text: string, other: string) => PICTURE.find(([r]) => r.test(text))?.[1] ?? other

/** Who the papers are about, from the top of the newest that says it: "Age: 52 Sex: F", and also "Age/Sex : 61 Y / M". */
export function who(docs: Doc[]): { age: string; sex: Sex; number: string } {
  const top = docs.filter(d => d.personal).toSorted((a, b) => b.date.localeCompare(a.date)).map(d => d.lines.slice(0, 10).map(l => l.text).join('\n'))
  const find = (...any: RegExp[]) => { for (const t of top) for (const r of any) { const m = t.match(r); if (m) return m[1] } return '' }
  const sex = find(/\b(?:Sex|Gender)\s*:?\s*(Female|Male|F|M)\b/i, /\bAge\s*\/\s*(?:Sex|Gender)\s*:?\s*\d{1,3}\s*(?:years?|yrs?|y)?\s*\/?\s*(Female|Male|F|M)\b/i)
  return { age: find(/\bAge:?\s*(\d{1,3})\b/i, /\bAge\s*\/\s*(?:Sex|Gender)\s*:?\s*(\d{1,3})\s*(?:years?|yrs?|y)?\b/i), sex: !sex ? '' : /^f/i.test(sex) ? 'Female' : 'Male', number: find(/\bPatient (?:no|number|id)\.?:?\s*(\S+)/i) }
}

/** Tests that speak for one organ. Shown only when out of the paper's range, like the thyroid and the liver. */
const TESTS: [Spot['id'], string[]][] = [['blood', ['hb', 'ferritin', 'platelets']], ['bones', ['vitd', 'calcium']], ['joints', ['uric']], ['nerves', ['b12']], ['prostate', ['psa']], ['liver', ['bilirubin', 'ast']]]
/** An illness a doctor wrote as a diagnosis, and where it sits. */
const ILLNESS: [Spot['id'], string, RegExp][] = [
  ['brain', 'Brain', /\bstroke|\btia\b|migraine|epilep|seizure|parkinson|dementia|alzheimer/i],
  ['ears', 'Ears', /\bear infection|otitis|hearing loss|tinnitus|vertigo/i],
  ['teeth', 'Teeth', /\bdental|\btooth|\bteeth|gingivitis|periodont/i],
  ['eyes', 'Eyes', /cataract|glaucoma|retinopathy|conjunctivitis/i],
  ['thyroid', 'Thyroid', /thyroid/i],
  ['heart', 'Heart', /heart (failure|attack|disease)|coronary|angina|myocardial|atrial fib/i],
  ['lungs', 'Lungs', /asthma|copd|bronchi|pneumonia|tubercul|chest infection/i],
  ['stomach', 'Stomach', /\bgastritis|(peptic|gastric|duodenal|stomach) ulcer|acid reflux|\bgerd\b|dyspepsia|h\.? ?pylori/i],
  ['gut', 'Bowel', /colitis|crohn|irritable bowel|\bibs\b|constipation|gastroenteritis|diarrh|diverticul|appendic|ha?emorrhoid|typhoid|c(o)?eliac/i],
  ['liver', 'Liver', /fatty liver|hepatitis|cirrhosis|jaundice/i],
  ['gall', 'Gallbladder', /gall ?(stone|bladder)|cholelith|cholecyst/i],
  ['spleen', 'Spleen', /splenomegaly|spleen/i],
  ['kidneys', 'Kidneys', /kidney|nephr|renal/i],
  ['bladder', 'Bladder', /urinary (tract )?infection|\buti\b|cystitis|incontinence|overactive bladder/i],
  ['prostate', 'Prostate', /prostat|\bbph\b/i],
  ['womb', 'Womb', /fibroid|endometri|\bpcos\b|polycystic ovar|ovarian|\buter(us|ine)/i],
  ['bones', 'Bones', /osteopor|osteopenia|fracture|rickets|osteomalacia/i],
  ['joints', 'Joints', /arthritis|\bgout|osteoarth|frozen shoulder|spondyl/i],
  ['blood', 'Blood', /an(a)?emia|iron deficiency|thalass|leuka?emia|dengue|malaria/i],
  ['nerves', 'Nerves', /neuropath|sciatica|neuralgia|carpal tunnel/i],
  ['skin', 'Skin', /eczema|psoriasis|dermatitis|cellulitis|scabies|fungal|urticaria/i],
  ['feet', 'Feet', /foot ulcer|diabetic foot/i],
]
/** "No retinopathy" and "risk of stroke" are not illnesses someone has. */
const NOT_SAID = /\b(no|not|non|without|denies|never|negative|normal|exclude[ds]?|ruled out|unlikely|risk|prevent\w*|screen\w*|if|may|might|family|possible|suspected|query)\b|\?/i
const DIAGNOSIS = /^(provisional |final |principal )?(diagnos[ie]s|assessment|impression)$/i

export function summary(o: Overview) {
  const when = (iso: string) => ago(iso, o.today), since = (text: string) => fromToday(text, o.today)
  const papers = o.docs.filter(d => d.personal).toSorted((a, b) => a.date.localeCompare(b.date)), join = (...x: (string | 0 | undefined | false | null)[]) => x.filter(Boolean).join(', ')
  const passages = papers.toReversed().flatMap(d => d.sections.flatMap(s => s.passages.map(p => ({ d, title: s.title, text: p.text, ref: { kind: 'paper', docId: d.id, lines: p.lines, quote: p.text } as Ref }))))
  const from = (d: { data: Record<string, string>; ref?: Ref; id?: number; fromPaper?: Ref | null }, text: string, more?: string): Fact => { const paper = d.ref ?? d.fromPaper; return { text, more, refs: [paper ?? { kind: 'you', entryId: d.id!, quote: text }], own: !paper } }
  const of = (c: Category) => [...o.suggestions.filter(x => x.category === c), ...o.history.filter(x => x.category === c)]

  const { age, sex, number } = who(o.docs)

  const sided = (name: string) => passages.find(p => p.text.toLowerCase().includes(name.toLowerCase()) && /side effect/i.test(p.text))
  const medicines: Drug[] = o.medicines.map(m => {
    const last = m.events.findLast(e => e.action !== 'reported' && e.action !== 'confirmed') ?? m.events.at(-1)!, was = m.oldDoses.at(-1), why = m.status === 'stopped' && sided(m.name)
    return m.status === 'current'
      ? { past: false, name: m.name, dose: m.mg ? `${m.mg} mg` : '', text: `${m.name} ${join(m.mg && `${m.mg} mg`, m.how)}`, more: was ? `${(m.mg ?? 0) > was.mg ? 'raised' : 'lowered'} from ${was.mg} mg ${when(m.since)}` : `started ${when(m.since)}`, refs: [last.ref] }
      : { past: true, name: m.name, dose: m.mg ? `${m.mg} mg` : '', text: `${m.name}${m.mg ? ` ${m.mg} mg` : ''}`, more: `${m.status} ${when(m.since)}${why ? `. "${why.text}"` : ''}`, refs: [last.ref, ...why ? [why.ref] : []] }
  })
  const remedies = of('medicine').map(e => from(e, [e.data.what, e.data.dose].filter(Boolean).join(' '), join(e.data.often, e.data.taking === 'No' && 'not taking it now')))

  // One line for each trouble: what she told, or wrote down, together with the warning and the paper line that raised it.
  const about = (title: string, what: string) => title.toLowerCase().includes(what.toLowerCase()), warned = (what: string) => o.alerts.filter(a => about(a.title, what)), quoted = (what: string) => warned(what).flatMap(a => a.refs).filter(r => r.kind === 'paper')
  const troubles = forDoctor(o.episodes, o.today).map(g => { const refs = quoted(g.what), e = g.episodes[0]; return { icon: picture(g.what, 'heart'), text: g.what, more: `${when(e.at.slice(0, 10))}${g.episodes.length > 1 ? `, ${g.episodes.length} times` : ''}. ${story(e)}`, refs, own: true, urgent: g.urgent } })
  const felt = of('symptom').filter(e => e.data.ongoing !== 'No' && !troubles.some(t => about(e.data.what, t.text))).map(e => { const f = from(e, e.data.what, since(join(e.data.when, e.data.strength?.toLowerCase(), e.data.note))); return { ...f, icon: picture(f.text, 'heart'), refs: [...f.refs, ...quoted(f.text)], urgent: warned(f.text).some(a => a.level === 'urgent') } })
  const attention: (Fact & { urgent: boolean })[] = [
    ...troubles, ...felt,
    ...o.alerts.filter(a => a.level !== 'note' && ![...troubles, ...felt].some(t => about(a.title, t.text))).map(a => ({ icon: 'alert', text: a.title.replace(/\byour\b/g, 'the'), refs: a.refs, urgent: a.level === 'urgent' })),
    ...o.disagreements.filter(d => !d.question?.done).map(d => ({ icon: 'pill', text: d.title, more: `${d.a.text} or ${d.b.text}?`, refs: [d.a.ref, d.b.ref], urgent: false })),
  ].sort((a, b) => Number(b.urgent) - Number(a.urgent))

  const conditions = of('illness').map(e => { const f = from(e, e.data.what, since(join(e.data.when, e.data.note))); return { ...f, icon: picture(f.text, 'doctor') } })
  const spots: Spot[] = [], put = (id: Spot['id'], label: string, keys: string[], always = true) => {
    const all = o.series.filter(x => keys.includes(x.key)), odd = all.find(x => { const m = mark(x); return m && m.is !== 'Inside' }), x = odd ?? all[0]
    if (!x || (!always && !odd)) return
    const a = x.points[0], b = x.points.at(-1)!
    spots.push({ id, label: keys.length > 1 ? `${label}, ${x.label.replace(/ \(.*/, '').replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase())}` : label, value: `${shown(b)} ${x.unit}`, more: `${a !== b && shown(a) !== shown(b) ? `${moved(a, b)} ${shown(a)}, ` : ''}${when(b.date)}`, series: x, refs: [b.ref] })
  }
  const eye = passages.find(p => /eye|retin/i.test(p.d.title) && /^result/i.test(p.title)), foot = passages.find(p => /^Feet\b/.test(p.text) && /:/.test(p.text)), lung = conditions.find(c => /chest infection|pneumonia|lung|asthma|bronch|copd|tubercul/i.test(c.text))
  if (eye) spots.push({ id: 'eyes', label: 'Eyes', value: eye.text.replace(/\.$/, ''), more: when(eye.d.date), refs: [eye.ref] })
  put('thyroid', 'Thyroid', ['tsh'], false)
  if (lung) spots.push({ id: 'lungs', label: 'Lungs', value: lung.text, more: lung.more ?? '', refs: lung.refs })
  put('heart', 'Blood pressure', ['bp']); put('liver', 'Liver', ['alt'], false); put('sugar', 'Blood sugar (HbA1c)', ['hba1c']); if (!spots.some(x => x.id === 'sugar')) put('sugar', 'Blood sugar', ['glucose'])
  put('fats', 'LDL cholesterol', ['ldl']); put('kidneys', 'Kidneys', ['creatinine', 'egfr', 'urine', 'potassium'])
  if (foot) spots.push({ id: 'feet', label: 'Feet', value: foot.text.match(/:\s*([^;]+)/)![1].trim().replace(/\.$/, ''), more: when(foot.d.date), refs: [foot.ref] })
  for (const [id, keys] of TESTS) if (!spots.some(x => x.id === id)) {
    const x = keys.map(k => o.series.find(s => s.key === k)).find(s => s && mark(s) && mark(s)!.is !== 'Inside'), b = x?.points.at(-1)
    if (x && b) spots.push({ id, label: `${ILLNESS.find(i => i[0] === id)![1]}, ${x.label.replace(/ \(.*/, '').replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase())}`, value: `${shown(b)} ${x.unit}`.trim(), more: when(b.date), series: x, refs: [b.ref] })
  }
  const said = passages.filter(p => DIAGNOSIS.test(p.title.trim()))
  // Each part of a sentence for itself: "Gastritis. No ulcer."
  for (const [id, label, r] of ILLNESS) if (!spots.some(x => x.id === id)) for (const p of said) {
    const t = p.text.split(/[.;,]\s+|\.$/).find(t => r.test(t) && !NOT_SAID.test(t))?.trim()
    if (t) { spots.push({ id, label, value: t.charAt(0).toUpperCase() + t.slice(1), more: when(p.d.date), refs: [p.ref] }); break }
  }

  const judged = papers.findLast(d => d.sections.some(s => /^(assessment|diagnosis|impression)/i.test(s.title)))
  const home = ['Blood pressure', 'Blood sugar', 'Weight'].flatMap(kind => { const e = o.history.filter(x => x.category === 'reading' && x.data.kind === kind).toSorted((a, b) => (a.data.when || a.createdAt).localeCompare(b.data.when || b.createdAt)).at(-1); return e ? [from(e, `${kind} ${e.data.value}`, join(when((e.data.when || e.createdAt).slice(0, 10)), e.data.note))] : [] })
  const smoking = passages.find(p => /\b(smok|tobacco)/i.test(p.text))
  return {
    about: [age && `${age} years`, sex, number && `Patient no. ${number}`].filter(Boolean) as string[],
    contacts: o.contacts.filter(c => c.phone).map(c => `${c.name}${c.relation ? ` (${c.relation.toLowerCase()})` : ''} ${c.phone}`),
    papers: papers.length ? `${papers.length} ${papers.length === 1 ? 'paper' : 'papers'}, ${human(papers[0].date)}${papers.length > 1 ? ` to ${human(papers.at(-1)!.date)}` : ''}` : '',
    allergies: of('allergy').map(e => from(e, `${e.data.what}${e.data.reaction ? ` (${e.data.reaction.toLowerCase()})` : ''}`)),
    attention,
    conditions, spots, sex,
    medicines, remedies,
    /** The four that matter most, then any other test outside its range. */
    numbers: [...MAIN.flatMap(k => o.series.filter(s => s.key === k)), ...o.series.filter(s => !MAIN.includes(s.key) && !['Inside', null].includes(against(s)))],
    fine: o.series.filter(s => !MAIN.includes(s.key) && against(s) === 'Inside'),
    home,
    assessment: judged ? { by: join(judged.author || judged.org, when(judged.date)), facts: passages.filter(p => p.d === judged && /^(assessment|diagnosis|impression)/i.test(p.title)).map((p): Fact => ({ text: humanise(p.text), refs: [p.ref] })) } : null,
    checks: o.upcoming.filter(u => u.id !== 'visit').map((u): Fact => { const last = u.note.match(/\blast\b[^.]*?(\d{1,2} [A-Z][a-z]+ \d{4})/i)?.[1], never = /not been given/i.test(u.note); return { icon: /eye/i.test(u.title) ? 'see' : /vaccin/i.test(u.title) ? 'needle' : 'calendar', text: u.title, more: `${last ? `${since(last)}, next ` : never ? 'not given yet, ask ' : ''}${when(u.date)}`, refs: [u.ref] } }),
    visit: o.upcoming.find(u => u.id === 'visit' && u.date >= o.today) ?? null,
    family: of('family').map(e => from(e, `${e.data.who || 'Family'}: ${e.data.what}`, e.data.note)),
    habits: [...smoking ? [{ text: smoking.text, refs: [smoking.ref] } as Fact] : [], ...of('habit').map(e => from(e, e.data.what, e.data.note))],
    /** The doctor's words, and how each stands. */
    advice: o.advice.map((a): Fact & { job?: string; done?: boolean; /** Not needed on the printed page: the checks say it already, or it is only for her. */ hers?: boolean } => ({ icon: a.done ? 'check' : a.icon, text: a.text.replace(/\.$/, ''), more: a.more, refs: a.refs, own: a.own, job: a.kind === 'job' && (!a.done || a.own) ? a.id : undefined, done: a.done, hers: (a.done && !a.own) || a.kind === 'visit' || (a.kind === 'habit' && !a.own) || (a.kind === 'report' && !a.more) })),
    questions: o.questions.filter(q => !q.done),
  }
}

/** An update names its tests only in words. */
const TEST: [string, RegExp][] = [['bp', /blood pressure/i], ['hba1c', /hba1c/i], ['glucose', /glucose/i], ['ldl', /\bldl\b/i], ['creatinine', /creatinine/i], ['alt', /\balt\b/i], ['tsh', /\btsh\b/i], ['potassium', /potassium/i], ['weight', /weight/i]]
/** The same page for someone who shares theirs with her, worked out from their update alone. No line leads to a paper: the papers stayed with them. */
export function theirs(u: Update) {
  const none: never[] = [], ref = undefined as unknown as Ref, plain = <F extends { refs: Ref[] }>(all: F[]) => all.map(f => ({ ...f, refs: none })), about = u.about
  const series = u.results.filter(r => r.points.length).map((r): Series => ({ key: TEST.find(([, re]) => re.test(r.label))?.[0] ?? r.label, label: r.label, unit: r.unit, range: r.range, points: r.points.map((p): Point => ({ ...p, value2: p.value2 ?? undefined, where: '', ref })), doctorSays: r.doctorSays ? { ...r.doctorSays, ref } : undefined }))
  const s = summary({ today: u.at.slice(0, 10), docs: none, medicines: none, disagreements: none, series, upcoming: none, history: u.history.map(h => ({ ...h, id: 0, createdAt: u.at })), alerts: none, suggestions: none, questions: none, advice: none, episodes: none, contacts: none } as Pick<Overview, 'today'> as Overview)
  const organs = about?.organs.map((o): Spot => ({ id: o.id as Spot['id'], label: o.label, value: o.value, more: o.more, mark: o.number ? o.mark && { is: o.mark, critical: o.critical } : undefined, refs: none }))
  return {
    sex: (['Female', 'Male'].includes(about?.sex ?? '') ? about!.sex : '') as Sex, spots: organs ?? plain(s.spots),
    conditions: about ? about.conditions.map((c): Fact => ({ icon: picture(c.text, 'doctor'), text: c.text, more: c.more, refs: none })) : plain(s.conditions),
    allergies: [...u.allergies.map((text): Fact => ({ text, refs: none })), ...plain(s.allergies)], remedies: plain(s.remedies), family: plain(s.family), habits: plain(s.habits), home: plain(s.home), numbers: [...s.numbers, ...s.fine],
    /** What they wrote about how they feel, without what an episode tells already. */ felt: plain(s.attention.filter(f => !u.episodes?.some(e => e.what === f.text))),
  }
}
