/**
 * A person's record, worked out from their papers by rules and never by the AI.
 *
 * The one judgement it encodes: a prescriber's decision outranks a list copied from memory.
 * For example, in the sample papers July's hospital paper lists metformin 500 mg "as told by the patient, not checked against
 * records". The clinic had set 1000 mg in May and confirmed it in November, so 1000 mg stands.
 */
import type { Disagreement, Doc, MedEvent, Medicine, Passage, Point, Ref, Section, Series, Upcoming, Watch } from '../shared/types.ts'
import { addDays, addMonths, datesIn, human, humanise, monthNumber } from '../shared/dates.ts'

export interface Record { medicines: Medicine[]; disagreements: Disagreement[]; series: Series[]; upcoming: Upcoming[]; watches: Watch[]; allergies: { name: string; reaction: string; ref: Ref }[]; /** Only ever on a list of what someone took, never prescribed in these papers. */ listed: { name: string; text: string; date: string; ref: Ref }[] }

export const ref = (p: Passage): Ref => ({ kind: 'paper', docId: p.docId, lines: p.lines, quote: p.text })
const capital = (s: string) => (s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()).replace(/\b[a-z]\d+\b/g, x => x.toUpperCase())
/** One plain strength. 150/75 mg and 250 mg/5 ml say more than one number can, and stay in words. */
const MG = /(?<![\d./])([\d.]+)\s*mg\b(?!\s*\/)/
const mgOf = (s: string) => { const m = s.match(MG); return m ? Number(m[1]) : null }
const lower = (s: string) => s.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase())

/** What each medicine is generally for. General knowledge, shown with a label saying so. */
export const PURPOSE: { [name: string]: string } = {
  Metformin: 'for blood sugar', Losartan: 'for blood pressure', Amlodipine: 'for blood pressure',
  Atorvastatin: 'for cholesterol', Azithromycin: 'an antibiotic',
  Rosuvastatin: 'for cholesterol', Simvastatin: 'for cholesterol', Telmisartan: 'for blood pressure', Olmesartan: 'for blood pressure', Valsartan: 'for blood pressure', Enalapril: 'for blood pressure', Ramipril: 'for blood pressure', Lisinopril: 'for blood pressure', Hydrochlorothiazide: 'for blood pressure',
  Glimepiride: 'for blood sugar', Gliclazide: 'for blood sugar', Sitagliptin: 'for blood sugar', Vildagliptin: 'for blood sugar', Empagliflozin: 'for blood sugar', Dapagliflozin: 'for blood sugar',
  Levothyroxine: 'for the thyroid', Thyroxine: 'for the thyroid', Omeprazole: 'for stomach acid', Pantoprazole: 'for stomach acid', Rabeprazole: 'for stomach acid', Esomeprazole: 'for stomach acid', Paracetamol: 'for pain or fever',
  Amoxicillin: 'an antibiotic', Ciprofloxacin: 'an antibiotic', Cefixime: 'an antibiotic', Doxycycline: 'an antibiotic', Metronidazole: 'an antibiotic',
}

// ---------- the many ways clinics write the same thing ----------
const MED_COLUMN = /^(medicines?|medications?|drugs?( name)?|(name of )?(the )?(drug|medicine|medication)s?( name)?|generic name|prescription|rx)$/i
const FORM = /^(?:tab(?:let)?s?|cap(?:sule)?s?|inj(?:ection)?|syp|syr(?:up)?|t|c)\b\.?\s*/i
const STRENGTH = /\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?\s*(?:mg|mcg|µg|g|ml|iu|units?)\b/i
/** "Tab. Telmisartan 40 mg OD" -> its name, and the rest. null when there is no name and strength to be sure of. */
function medLine(text: string): { name: string; rest: string } | null {
  const t = text.replace(/^\(?\d{1,2}[.)]\s+/, '').replace(FORM, ''), at = t.search(STRENGTH), name = t.slice(0, at).replace(/[\s,:(–-]+$/, '')
  return at > 0 && /^[A-Za-z][A-Za-z+/ -]{2,40}$/.test(name) && name.split(' ').length <= 3 && !/\b(take|your|the|give|may|with|for|of)\b/i.test(name) ? { name: capital(name), rest: t.slice(at) } : null
}
const DOSES = ['', 'morning', 'midday', 'night']
/** Doctors' shorthand in words. Capital letters only, and never for the eyes, where OD means the right eye. */
export function inWords(s: string): string {
  if (/\beye|\bdrops?\b/i.test(s)) return s
  const often: [RegExp, string][] = [[/\bO\.?D\.?(?![a-z])/g, 'once daily'], [/\bB\.?I?\.?D\.?(?![a-z])/g, 'twice daily'], [/\bT\.?[DI]\.?[SD]\.?(?![a-z])/g, 'three times daily'], [/\bQ\.?I\.?D\.?(?![a-z])/g, 'four times daily'], [/\bH\.?S\.?(?![a-z])/g, 'at night'], [/\b(SOS|PRN)\b/g, 'only when needed'], [/\bAC\b/g, 'before meals'], [/\bPC\b/g, 'after meals']]
  s = s.replace(/\b([01])\s*[-–+]\s*([01])\s*[-–+]\s*([01])\b/g, (_, ...n) => { const at = [1, 2, 3].filter(i => n[i - 1] === '1').map(i => DOSES[i]); return at.length ? `${['', 'once', 'twice', 'three times'][at.length]} daily, ${at.join(' and ')}` : _ })
  for (const [from, to] of often) s = s.replace(from, to)
  return s
}
/** Two weeks or less is a course. "30 days" is only how much was handed out. */
const isCourse = (s: string) => { const m = s.match(/\b(\d+)\s*(day|week)s?\b/i); return !!m && Number(m[1]) * (/week/i.test(m[2]) ? 7 : 1) <= 14 }
const isListed = (title: string) => /as told by|not checked|on admission|previous|past|prior|history/i.test(title)

/** "Stop it if you vomit" is advice for later, not a stop. */
const LATER = /\b(if|when|before|unless)\b/i, IF = /\bif\b/i
const stops = (text: string, name = '[A-Za-z]+') => {
  const now = text.match(new RegExp(`^(?:please )?(?:stop|discontinue)(?: taking)? (${name})\\b(.*)`, 'i')), done = text.match(new RegExp(`^(?:stopped|discontinued) (${name})\\b(.*)|^(${name})(?: (?:was|is|has been))? (?:stopped|discontinued)\\b(.*)`, 'i'))
  return now ? (LATER.test(now[2]) ? '' : now[1]) : done && !IF.test(done[2] ?? done[4]) ? done[1] ?? done[3] : ''
}
/** Given by a nurse, once. Nothing to take at home. */
const inHospital = (title: string) => /\bgiven\b.*\b(hospital|ward|emergency|icu|drip)\b|\bduring (the |this )?(stay|admission)\b/i.test(title)
const TB = /rifampicin|isoniazid|pyrazinamide|ethambutol/i
/** The last day of "until end of July 2026", or '' */
const lastDay = (how: string) => { const m = how.match(/\buntil (?:the )?(?:end of )?(?:(\d{1,2}) )?([A-Z][a-z]+) (\d{4})/), n = m ? monthNumber(m[2]) : 0; if (!m || !n) return ''; const first = `${m[3]}-${String(n).padStart(2, '0')}-01`; return m[1] ? first.slice(0, 8) + m[1].padStart(2, '0') : addDays(addMonths(first, 1), -1) }

/** `today` decides which tablets are over and which visit is next. Without it, the day of the newest paper. */
export function buildRecord(all: Doc[], today = all.reduce((a, d) => d.personal && d.date > a ? d.date : a, '')): Record {
  const docs = all.filter(d => d.personal && d.date).sort((a, b) => a.date.localeCompare(b.date))
  const passages = all.flatMap(d => d.sections.flatMap(s => s.passages))
  const listed: Record['listed'] = [], medicines = readMedicines(docs, listed, today)
  return {
    medicines, listed: listed.filter(x => !medicines.some(m => m.name === x.name)), disagreements: findDisagreements(docs, medicines), series: readSeries(docs),
    upcoming: readUpcoming(all, docs, today), watches: readWatches(passages), allergies: readAllergies(docs),
  }
}

// ---------- medicines ----------

const how = (s: string) => lower(inWords(s).replace(MG, '').replace(/^[\s,;]+|[\s,;.]+$/g, ''))

function readMedicines(docs: Doc[], listed: Record['listed'], today: string): Medicine[] {
  const meds = new Map<string, Medicine>()
  const record = (name: string, e: MedEvent) => {
    let m = meds.get(name)
    if (!m) {
      if (e.action === 'reported') listed.push({ name, text: dose(e), date: e.date, ref: e.ref })
      if (['confirmed', 'reported', 'stopped'].includes(e.action)) return // nothing here says it was ever decided
      m = { name, status: 'current', mg: null, how: '', purpose: PURPOSE[name] ?? '', since: e.date, events: [], oldDoses: [] }
      meds.set(name, m)
    }
    m.events.push(e)
    if (e.action === 'reported' || e.action === 'confirmed') return // evidence, not a decision
    if (e.action === 'course') { Object.assign(m, { status: 'finished', mg: e.mg, how: e.how, since: e.date }); return }
    if (e.action === 'stopped') { m.status = 'stopped'; m.since = e.date; return }
    if (m.mg !== null && e.mg !== null && m.mg !== e.mg) m.oldDoses.push({ mg: m.mg, until: e.date, ref: m.events.find(x => x.mg === m!.mg && ['started', 'changed'].includes(x.action))!.ref })
    if (m.mg !== e.mg || m.status !== 'current') m.since = e.date
    Object.assign(m, { status: 'current', mg: e.mg ?? m.mg, how: e.how || m.how })
  }

  for (const d of docs) for (const s of d.sections) {
    const event = (action: MedEvent['action'], text: string, p: Passage): MedEvent =>
      ({ date: d.date, action, mg: mgOf(text), how: how(text), ref: ref(p), by: d.author || d.org || 'a doctor' })
    const rowPassage = (lines: number[]) => s.passages.find(p => p.lines.join() === lines.join())!

    for (const t of s.tables) {
      const nameAt = t.header.findIndex(h => MED_COLUMN.test(h.trim()))
      if (nameAt < 0) continue
      const change = t.header.indexOf('Change')
      for (const r of t.rows) {
        const whole = medLine(r.cells[nameAt]), name = whole?.name ?? capital(r.cells[nameAt].replace(FORM, '').trim()), p = rowPassage(r.lines)
        if (!/^[A-Za-z][A-Za-z0-9+/ -]{2,80}$/.test(name) || inHospital(s.title)) continue
        if (change > 0) {
          const said = r.cells[change].toLowerCase(), text = r.cells[change + 1] ?? ''
          record(name, event(/stop/.test(said) ? 'stopped' : /start/.test(said) ? 'started' : /no change/.test(said) ? 'confirmed' : 'changed', text, p))
        } else {
          // The cholesterol note is a reason, not an instruction.
          const text = [whole?.rest ?? '', ...r.cells.map((c, i) => i <= nameAt || !c ? '' : /^(until|till|end date|stop date)$/i.test(t.header[i]) ? `until ${c.replace(/^(The )?End\b/, 'end')}` : c)].filter(Boolean).map(c => lower(inWords(c))).join(', ').replace(/, for [a-z ]+$/, '')
          const course = /short course/i.test(s.title) || /then stop/i.test(text) || isCourse(text)
          record(name, event(isListed(s.title) ? 'reported' : course ? 'course' : 'started', text, p))
        }
      }
    }
    // A medicine already known, stopped in a plan or in advice, is stopped.
    if (/^(plan|advice|assessment|recommendations?|follow)/i.test(s.title)) for (const p of s.passages) for (const med of [...meds.values()]) {
      if (med.status === 'current' && stops(p.text, med.name.replace(/[+]/g, '\\+'))) record(med.name, event('stopped', '', p))
    }
    // "All TB medicines were stopped": each of them, unless the same sentence gives them back.
    if (!isListed(s.title)) for (const p of s.passages) {
      const m = p.text.match(/^all (?:(?:his|her|your|the|regular|other) )*(?:(\w+) )?(?:medicines?|medications?|tablets|drugs) (?:were|are|have been) stopped\b(?!.*\b(?:restart|resum|again|if)\w*)/i)
      if (m && (!m[1] || /^tb$/i.test(m[1]))) for (const med of [...meds.values()]) if (med.status === 'current' && (!m[1] || TB.test(med.name))) record(med.name, event('stopped', '', p))
    }
    if (!/medicine|medication|drug|continue|^rx$|℞|prescription|^treatment/i.test(s.title) || /allerg/i.test(s.title) || inHospital(s.title)) continue
    const reported = isListed(s.title)
    for (const p of s.passages) {
      if (s.tables.some(t => t.rows.some(r => r.lines.join() === p.lines.join()))) continue
      if (reported) {
        for (const m of p.text.matchAll(/([A-Za-z]+) ([\d.]+ mg[^,.]*)/g)) record(capital(m[1]), event('reported', m[2], p))
        continue
      }
      const m = p.text.match(/^([A-Z][a-z]+) (?:was )?(increased|reduced|decreased|changed|raised|lowered) to (.+?)\.?$/)
      if (m) { record(m[1], event('changed', m[3], p)); continue }
      const stop = stops(p.text)
      if (stop) { record(capital(stop), event('stopped', '', p)); continue }
      const line = !/^continue$/i.test(s.title) && medLine(p.text)
      if (line) { record(line.name, event(isCourse(line.rest) ? 'course' : 'started', line.rest, p)); continue }
      for (const med of meds.values()) {
        if (med.status !== 'current') continue
        const others = /^Continue all other/i.test(p.text) && !s.passages.some(q => q !== p && q.text.includes(med.name))
        if (others || (/continue/i.test(s.title) && p.text.toLowerCase().includes(med.name.toLowerCase()))) {
          record(med.name, { ...event('confirmed', '', p), mg: med.mg, how: med.how })
        }
      }
    }
  }
  for (const m of meds.values()) { const end = lastDay(m.how); if (m.status === 'current' && end && end < today) m.status = 'finished' }
  const order = { current: 0, stopped: 1, finished: 2 }
  return [...meds.values()].sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name))
}

export const dose = (m: { mg: number | null; how: string }) => [m.mg && `${m.mg} mg`, m.how].filter(Boolean).join(' ')

function findDisagreements(docs: Doc[], meds: Medicine[]): Disagreement[] {
  const out: Disagreement[] = []
  for (const m of meds) for (const said of m.events.filter(e => e.action === 'reported')) {
    // What a prescriber had decided by the day the unchecked list was written.
    const decided = m.events.filter(e => ['started', 'changed', 'stopped', 'confirmed'].includes(e.action) && e.date <= said.date).at(-1)
    if (!decided || (decided.action !== 'stopped' && (decided.mg === null || said.mg === null || decided.mg === said.mg))) continue
    // A newer decision settles it by itself: going by either of the two older papers would then be wrong.
    const is = (e: MedEvent) => e.action === 'stopped' ? 'stopped' : e.mg, newer = m.events.filter(e => ['started', 'changed', 'stopped', 'course'].includes(e.action) && e.date > said.date).at(-1)
    if (newer && (newer.action === 'course' || is(newer) !== is(decided))) continue
    const later = m.events.filter(e => e.action === 'confirmed' && e.date > said.date).at(-1)
    const doc = docs.find(d => said.ref.kind === 'paper' && d.id === said.ref.docId)!
    out.push({
      id: `dose-${m.name}-${said.date}`,
      medicine: m.name,
      title: `Two papers disagree about ${m.name.toLowerCase()}`,
      a: { label: `${doc.title}, ${human(said.date)}`, text: dose(said) || 'Still listed', ref: said.ref },
      b: { label: `${decided.by}, ${human(decided.date)}`, text: decided.action === 'stopped' ? 'Stopped' : dose(decided), ref: decided.ref },
      settled: `${/hospital/i.test(doc.org) ? 'The hospital list' : 'That list'} was written down from what you told them${doc.sections.some(x => /not checked against records/i.test(x.title)) ? ', and the paper says it was "not checked against records"' : ', not decided there'}. ${decided.by} ${decided.action === 'stopped' ? 'stopped it' : `set the ${decided.mg} mg dose`}`
        + (later ? `, and on ${human(later.date)} wrote to continue at that same dose.` : '.'),
      settledBy: later?.ref ?? decided.ref,
      ask: `The ${/hospital/i.test(doc.org) ? 'hospital ' : ''}paper from ${human(said.date).replace(/^\d+ /, '')} ${decided.action === 'stopped' ? `still lists ${m.name.toLowerCase()}, but it was stopped. Can you confirm I should not take it` : `lists my ${m.name.toLowerCase()} as ${said.mg} mg. Can you confirm my dose is ${decided.mg} mg`}, and correct ${/hospital/i.test(doc.org) ? 'the hospital' : 'that'} record?`,
    })
  }
  return out
}

// ---------- results ----------

const SERIES: { key: string; label: string; match: RegExp; says?: RegExp }[] = [
  { key: 'hba1c', label: 'Blood sugar (HbA1c)', match: /\bhba1c\b|\ba1c\b|glycated|glycosylated/i, says: /blood sugar/i },
  { key: 'bp', label: 'Blood pressure', match: /^(blood pressure|bp)$/i, says: /blood pressure (is|are)|and blood pressure/i },
  { key: 'ldl', label: 'LDL cholesterol', match: /^(?!.*(vldl|ratio)).*\bldl\b/i, says: /LDL|cholesterol/i },
  { key: 'weight', label: 'Weight', match: /^(body )?weight/i },
  { key: 'glucose', label: 'Fasting glucose', match: /^(?=.*(glucose|sugar))(?=.*fasting)|^(fbs|fpg|fbg)$/i },
  { key: 'total', label: 'Total cholesterol', match: /^((serum |s\.? ?)?total cholesterol|cholesterol[ ,(-]*total\)?|(serum )?cholesterol)$/i },
  { key: 'hdl', label: 'HDL cholesterol', match: /^(?!.*ratio).*\bhdl\b/i },
  { key: 'trig', label: 'Triglycerides', match: /triglycerides?/i },
  { key: 'creatinine', label: 'Creatinine (kidneys)', match: /^(serum |s\.? ?)?creatinine(?!.*clear)/i, says: /kidney function (is )?normal/i },
  { key: 'egfr', label: 'eGFR (kidneys)', match: /\begfr\b/i },
  { key: 'potassium', label: 'Potassium', match: /^(serum |s\.? ?)?potassium/i },
  { key: 'urine', label: 'Urine albumin/creatinine (kidneys)', match: /^(urine )?(micro)?albumin.*creatinine|^acr$/i },
  { key: 'hb', label: 'Haemoglobin', match: /^(ha?emoglobin|hb|hgb)\b(?!.*a1c)/i },
  { key: 'alt', label: 'ALT (liver)', match: /^alt\b|sgpt/i },
  { key: 'tsh', label: 'TSH (thyroid)', match: /^tsh\b|thyroid stimulating/i },
  { key: 'ast', label: 'AST (liver)', match: /^ast\b|sgot/i },
  { key: 'bilirubin', label: 'Bilirubin (liver)', match: /^(serum |s\.? ?)?(total bilirubin|bilirubin[ ,(-]*total\)?|bilirubin)$/i },
  { key: 'uric', label: 'Uric acid', match: /^(serum |s\.? ?)?uric acid/i },
  { key: 'vitd', label: 'Vitamin D', match: /\bvit(amin|\.)? ?d3?\b|25[- ]?(oh|hydroxy)/i },
  { key: 'calcium', label: 'Calcium', match: /^(serum |s\.? ?|total )?calcium\b(?!.*(urin|ioni))/i },
  { key: 'ferritin', label: 'Ferritin (iron)', match: /^(serum |s\.? ?)?ferritin/i },
  { key: 'platelets', label: 'Platelets', match: /^platelets?( count)?\b(?!.*(volume|width))/i },
  { key: 'b12', label: 'Vitamin B12', match: /\bb ?-?12\b|cobalamin/i },
  { key: 'psa', label: 'PSA (prostate)', match: /^(total |serum |s\.? ?)?psa\b|prostate[- ]specific/i },
]

/** A laboratory's range in one of three forms: "below 100", "above 60", "70 - 99". Anything else, such as one range for men and one for women, is left out: a wrong tick is worse than none. */
export function plainRange(raw: string): string {
  const s = raw.trim().replace(/^(normal|desirable|optimal|reference)\s*:?\s*/i, ''), n = '(\\d+(?:\\.\\d+)?)', unit = '\\s*[^\\d\\s<>;,]*(?:\\/[^\\s;,]+)?(?: m2)?$'
  const two = s.match(new RegExp(`^${n}\\s*(?:-|–|to)\\s*${n}${unit}`, 'i')), low = s.match(new RegExp(`^(?:<|≤|<=|below|less than|under|up ?to)\\s*${n}${unit}`, 'i')), high = s.match(new RegExp(`^(?:>|≥|>=|above|more than|greater than|over)\\s*${n}${unit}`, 'i'))
  return two && Number(two[1]) < Number(two[2]) ? `${two[1]} - ${two[2]}` : low ? `below ${low[1]}` : high ? `above ${high[1]}` : ''
}

function readSeries(docs: Doc[]): Series[] {
  const out: Series[] = SERIES.map(({ key, label }) => ({ key, label, unit: '', range: '', points: [] }))
  const put = (key: string, raw: string, unit: string, p: Point, range = '') => {
    let s = out.find(x => x.key === key)!
    const same = (a: string, b: string) => a.toLowerCase().replace(/\s/g, '') === b.toLowerCase().replace(/\s/g, '')
    // 8.4 mmol/L and 162 mg/dL can't share a chart. Another unit gets its own.
    if ((unit && s.unit && !same(unit, s.unit)) || far(key, unit, s, p)) { const other = unit || 'no unit written', own = `${key}:${other}`; s = out.find(x => x.key === own) ?? out[out.push({ key: own, label: `${s.label}, ${other}`, unit, range: '', points: [] }) - 1] }
    if (range) s.range = range
    s.unit ||= unit || raw.replace(/\([HL]\)|\s[HL]$/, '').replace(/^[\d./\s]+/, '').replace(/[,(].*$/, '').trim()
    if (!s.points.some(q => q.date === p.date)) s.points.push(p) // laboratory papers are read first
  }
  // Without a unit, a sugar of 96 and one of 5.4 were not measured in the same one.
  const far = (key: string, unit: string, s: Series, p: Point) => { const last = s.points.at(-1), x = last ? p.value / last.value : 1; return (!unit || !s.unit) && /^(glucose|total|ldl|hdl|trig|creatinine|bilirubin|uric|hb)$/.test(key) && (x > 8 || x < 1 / 8) }
  const parse = (raw: string) => {
    const m = raw.match(/^(\d+(?:\.\d+)?)(?:\/(\d+))?/), flag = raw.match(/\((H|L)\)|\s(H|L)$/) // not the L of U/L
    return m && { value: Number(m[1]), ...(m[2] ? { value2: Number(m[2]) } : {}), ...(flag ? { flag: (flag[1] ?? flag[2]) as 'H' | 'L' } : {}) }
  }
  const labsFirst = [...docs].sort((a, b) => a.date.localeCompare(b.date) || Number(/laboratory/i.test(b.title)) - Number(/laboratory/i.test(a.title)))
  for (const d of labsFirst) for (const s of d.sections) {
    for (const t of s.tables) {
      if (!/^(tests?( name)?|name of test|investigations?|parameters?|measurements?|examinations?|analyte)$/i.test(t.header[0].trim()) && t.header.some(Boolean)) continue
      const col = (re: RegExp) => t.header.findIndex((h, i) => i > 0 && re.test(h.trim()))
      const at = col(/^at discharge$/i) > 0 ? col(/^at discharge$/i) : col(/^(results?|values?|observed( value)?|today)$/i) > 0 ? col(/^(results?|values?|observed( value)?|today)$/i) : 1
      const unitAt = col(/^units?$/i), rangeAt = col(/reference|\bref\b|normal|range/i)
      for (const r of t.rows) {
        const def = SERIES.find(x => x.match.test(r.cells[0])), v = def && parse(r.cells[at])
        if (!def || !v) continue
        const p = s.passages.find(q => q.lines.join() === r.lines.join())!
        put(def.key, r.cells[at], unitAt > 0 ? r.cells[unitAt] : '', { date: d.date, where: d.title, ref: ref(p), ...v }, rangeAt > 0 ? plainRange(r.cells[rangeAt] ?? '') : '')
      }
    }
    if (/^(about this paper|vitals?|vital signs|(on |physical )?examination|findings)$/i.test(s.title)) for (const p of s.passages) {
      if (s.tables.some(t => t.rows.some(r => r.lines.join() === p.lines.join()))) continue
      const bp = p.text.match(/\b(?:BP|Blood pressure)\s*[:=-]?\s*(\d{2,3}\/\d{2,3})/i)?.[1], kg = p.text.match(/\bweight\s*[:=-]?\s*(\d{2,3}(?:\.\d+)?) ?kg/i)?.[1]
      if (bp) put('bp', bp + ' mmHg', 'mmHg', { date: d.date, where: d.title, ref: ref(p), ...parse(bp)! }); if (kg) put('weight', kg + ' kg', 'kg', { date: d.date, where: d.title, ref: ref(p), ...parse(kg)! })
    }
    if (/^Checks today$/i.test(s.title)) for (const p of s.passages) {
      const m = p.text.match(/^(Blood pressure|Weight) (.+?)\.?$/), v = m && parse(m[2])
      if (m && v) put(m[1] === 'Weight' ? 'weight' : 'bp', m[2], '', { date: d.date, where: d.title, ref: ref(p), ...v })
    }
  }
  for (const s of out) {
    const says = SERIES.find(x => x.key === s.key)?.says
    if (!says) continue
    for (const d of docs) for (const sec of d.sections) {
      if (!/^(Assessment|Results reviewed)$/.test(sec.title)) continue
      const p = sec.passages.find(q => says.test(q.text) && !/^\w+ .*\d/.test(q.text) && !/^High blood pressure/.test(q.text))
      if (p) s.doctorSays = { text: p.text, date: d.date, ref: ref(p) }
    }
  }
  return out.filter(s => s.points.length)
}

// ---------- what is coming, and what to watch for ----------

function readUpcoming(all: Doc[], docs: Doc[], today: string): Upcoming[] {
  const out: Upcoming[] = [], visits: Upcoming[] = []
  const each = (fn: (d: Doc, s: Section, p: Passage) => void) => { for (const d of docs) for (const s of d.sections) for (const p of s.passages) fn(d, s, p) }
  each((d, s, p) => {
    const coming = p.text.match(/^(?:next (?:visit|appointment|review)|follow[- ]?up|review)(?: on| date)?\s*[:\-]?\s*/i), day = coming && datesIn(p.text.slice(coming[0].length), d.monthFirst).find(x => x.at === 0)?.iso, visit = day ? [day, day] : null
    if (visit) {
      const note = s.passages.filter(q => q !== p && /eat|water/i.test(q.text)).map(q => q.text).join(' ')
      const title = 'Visit to ' + (d.author || d.org), old = visits.findIndex(u => u.title === title)
      if (old >= 0) visits.splice(old, 1)
      visits.push({ id: 'visit', title, when: human(visit[1]), date: visit[1], note: `${/fasting blood test/i.test(p.text) ? 'With a fasting blood test. ' : ''}${note}`, ref: ref(p) })
    }
    const repeat = p.text.match(/^Repeat in (\d+) months/)
    if (repeat) { const at = addMonths(d.date, Number(repeat[1])); out.push({ id: 'eyes', title: 'Eye screening', when: 'Around ' + human(at.slice(0, 7)), date: at, note: `Last one was ${human(d.date)}: ${lower(docs.find(x => x === d)!.sections.find(x => x.title === 'Result')?.passages[0]?.text ?? '')}`, ref: ref(p) }) }
  })
  // Each doctor may expect her. The next one is "the visit"; if none is ahead, the last one that was planned.
  const ahead = visits.filter(v => v.date >= today).sort((a, b) => a.date.localeCompare(b.date))
  for (const [i, v] of (ahead.length ? ahead : visits.slice(-1)).entries()) out.push(i ? { ...v, id: `visit:${v.date}` } : v)
  for (const d of docs) for (const s of d.sections) for (const t of s.tables) {
    const due = t.header.indexOf('Next due')
    if (due < 0) continue
    for (const r of t.rows) {
      const [month, year] = (r.cells[due] ?? '').split(' ')
      if (!monthNumber(month)) continue
      out.push({ id: 'vaccine-' + r.cells[0], title: r.cells[0].replace(/^Influenza.*/, 'Flu vaccine'), when: r.cells[due], date: `${year}-${String(monthNumber(month)).padStart(2, '0')}-01`, note: `Last given ${humanise(r.cells[1])}.`, ref: ref(s.passages.find(p => p.lines.join() === r.lines.join())!) })
    }
  }
  // Mentioned but not given: an open loop that is easy to forget.
  const missed = docs.flatMap(d => d.sections.flatMap(s => s.passages)).find(p => /^(\w+) vaccine was mentioned but not given/.test(p.text))
  const later = docs.flatMap(d => d.sections.flatMap(s => s.passages)).findLast(p => /vaccine to be discussed at that visit/i.test(p.text)), visit = out.find(u => u.id === 'visit')
  if (missed) { const name = missed.text.split(' ')[0]; out.push({ id: 'pneumonia', title: `${name} vaccine`, when: later && visit ? `Ask on ${visit.when}` : 'Not given yet', date: visit?.date ?? '9999', note: `The ${name.toLowerCase()} vaccine has not been given. It was mentioned on ${human(docs.find(d => d.id === missed.docId)!.date)}${later && visit ? `, and is to be discussed at your visit on ${visit.when}` : ''}.`, ref: ref(later ?? missed) }) }
  // The leaflet says kidneys (blood and urine) once a year; only February's report has a urine test.
  const yearly = all.flatMap(d => d.sections.flatMap(s => s.passages)).find(p => /^Kidneys \(blood and urine\);.*Once a year/.test(p.text))
  const urine = docs.filter(d => d.sections.some(s => s.passages.some(p => /^Urine albumin/.test(p.text)))).at(-1)
  if (yearly && urine) out.push({ id: 'urine', title: 'Yearly urine test for kidneys', when: 'Around ' + human(addMonths(urine.date, 12).slice(0, 7)), date: addMonths(urine.date, 12), note: `The leaflet says once a year for most people. The last urine test in your papers is ${human(urine.date)}.`, ref: ref(yearly) })
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

const URGENT = /urgent|at once|seek help sooner|get medical help/i

function readWatches(passages: Passage[]): Watch[] {
  return passages.filter(p =>
    /^Come back urgently/i.test(p.section) || /^(Tell the clinic about|Report any|Seek help|Get medical help|Contact the clinic|See the clinic|Take something sugary)/i.test(p.text) || /contact the clinic early/i.test(p.text),
  ).map(p => {
    // "Contact the clinic if it does not" needs the sentence before it to make sense.
    const before = /if it (does not|lasts)/i.test(p.text) ? passages[passages.indexOf(p) - 1] : undefined
    return before ? { text: `${before.text} ${p.text}`, urgent: false, ref: { ...ref(p), lines: [...before.lines, ...p.lines] } as Ref } : ({ text: /^Come back/i.test(p.section) ? `${p.section} ${lower(p.text)}` : p.text, urgent: URGENT.test(p.section + ' ' + p.text), ref: ref(p) })
  })
}

const SIGNED = /(?:^|\s)(?:Dr\b|(?:Electronically )?[Ss]igned\b|[A-Z][\w.]* (?:[A-Z][\w.]* )?[A-Z][\w.]+, (?:MD|MBBS|MS|RN)\b).*$/
function readAllergies(docs: Doc[]): Record['allergies'] {
  const out = new Map<string, Record['allergies'][number]>()
  for (const d of docs) for (const s of d.sections) for (const p of s.passages) {
    const said = /^(known |drug )*allerg(y|ies)$/i.test(s.title) ? p.text : p.text.match(/^(?:(?:known |drug )*allerg(?:y|ies)|allergic to)\s*[:\-]?\s+(.+)/i)?.[1]
    // The doctor's name at the foot of the paper is no allergy.
    if (said) for (const one of said.replace(SIGNED, '').split(/,(?![^(]*\))|;(?![^(]*\))|\band\b(?![^(]*\))/)) {
    const m = one.trim().match(/^([A-Za-z ]+?)(?: \((.+)\))?\.?$/)
    if (m && !/^(none|nil|no |not |nkda|nka)/i.test(m[1] + ' ') && m[1].split(' ').length <= 4 && (!out.get(m[1])?.reaction || /anaphyla/i.test(m[2] ?? ''))) out.set(m[1], { name: m[1], reaction: m[2] ?? '', ref: ref(p) })
    }
  }
  return [...out.values()]
}
