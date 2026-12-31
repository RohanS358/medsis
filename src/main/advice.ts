/** What a doctor asked her to do, sorted by rules: a job to finish once, something to report, something for the visit, or a daily habit. The words stay the doctor's. */
import type { Advice, Doc, Passage, Ref, Upcoming } from '../shared/types.ts'
import { clock12, daysBetween, human } from '../shared/dates.ts'
import { ref, type Record } from './record.ts'

const SECTION = /^(advice|recommend|instructions?|plan\b|lifestyle|what to do)/i
/** Tells her something, but asks for nothing: "Metformin can upset the stomach in the first weeks." */
const ONLY_TELLS = /^(?!(?:you|she|he|patient|please)\b)(?:[\w-]+ ){1,3}(can|may|might|often|usually|sometimes|is|are|was|should (ease|settle|improve|go|get better|clear))\b/i
/** Visits and danger signs have rules of their own (record.ts). */
const ELSEWHERE = /^(next (visit|appointment|review)|follow[- ]?up|review|return in|come back|seek help|get medical help|(seen|signed|written|given|reported|discharged|prescribed) by)\b/i
const JOB = /^(please )?(return .*\b(strips?|medicines?|tablets?)\b|(book|arrange|schedule|collect)\b|(get|have|ask .* about) .*\b(screening|check|test|scan|x-?ray|vaccine|appointment)\b)/i
const REPORT = /^(?:report|tell (?:the clinic|your doctor|us) about|tell (?:the clinic|your doctor|us) if you have) (?:any )?(.+?)(?: that .*| which .*)?\.?$/i
/** `ask` is what she is asked on a day; the paper's own words always stand beside it. */
const HABITS: { id: string; icon: string; re: RegExp; ask: string; /** As a goal for the day. */ title: string }[] = [
  { id: 'walk', icon: 'feet', re: /\bwalk(?!.*barefoot)|\bexercis/i, ask: 'Did you walk a little today?', title: 'Walk' },
  { id: 'sugar', icon: 'leaf', re: /\bsugar|\bsweet/i, ask: 'Did you go easy on sugar today?', title: 'Easy on sugar' },
  { id: 'salt', icon: 'meal2', re: /\bsalt/i, ask: 'Did you go easy on salt today?', title: 'Easy on salt' },
  { id: 'feet', icon: 'see', re: /\b(check|look at|inspect)\b.*\bfeet\b/i, ask: 'Did you look at your feet today?', title: 'Look at both feet' },
  { id: 'greens', icon: 'meal1', re: /\bvegetables?\b/i, ask: 'Did you eat vegetables today?', title: 'Eat vegetables' },
  { id: 'smoke', icon: 'wind', re: /\bsmok|tobacco/i, ask: 'Was today without smoking?', title: 'No smoking' },
  { id: 'drink', icon: 'water', re: /\balcohol/i, ask: 'Was today without alcohol?', title: 'No alcohol' },
]
const SMALL = /^(please|book|arrange|schedule|collect|get|have|ask|return|the|a|an|your|any|all|and|or|of|for|to|about|once|when|fully|recovered|clinic|yearly|annual|next|in|at|with|repeat)$/

const words = (t: string) => t.toLowerCase().split(/[^a-z]+/).filter(w => w && !SMALL.test(w))
/** Only the half of the sentence that is about this: "Walks about 30 minutes most days". */
const part = (t: string, about: RegExp) => { const half = t.replace(/\.$/, '').split(/ and (?=now |walks |takes |has )/).filter(x => about.test(x)); return half.length === 1 ? half[0] : t }
const paper = (p: Passage): Ref => ref(p)

export function readAdvice(r: Record, docs: Doc[], today: string, answers: Map<string, { answer: string; at: string }>): Advice[] {
  const mine = docs.filter(d => d.personal).toSorted((a, b) => a.date.localeCompare(b.date)), of = (d: Doc) => d.sections.flatMap(s => s.passages)
  const after = (d: Doc) => mine.filter(x => x.date > d.date), changed = r.medicines.flatMap(m => m.events.filter(e => ['started', 'changed', 'stopped'].includes(e.action)).map(e => e.date)).sort().at(-1) ?? ''
  const out: Advice[] = [], put = (a: Advice, same: (b: Advice) => boolean) => { const i = out.findIndex(b => b.kind === a.kind && same(b)); if (i >= 0) out.splice(i, 1); out.push(a) } // the newest paper on the same matter counts
  for (const d of mine) {
    const later = after(d), illness = d.sections.find(s => s.title === 'Diagnosis')?.passages[0]?.text.replace(/\.$/, '').toLowerCase()
    const recovered = !!illness && later.some(x => of(x).some(p => /recovered from/i.test(p.text) && p.text.toLowerCase().includes(illness)))
    for (const s of d.sections.filter(s => SECTION.test(s.title))) for (const [i, p] of s.passages.entries()) {
      const t = p.text, base = { id: `${d.id}-${p.lines[0]}-${i}`, text: t.replace(/^please /i, ''), by: d.author || d.org, date: d.date, refs: [paper(p)] }
      if (/; [^;:]+: /.test(t) || ELSEWHERE.test(t) || ONLY_TELLS.test(t) || /\d\s*(mg|mcg|ml)\b/i.test(t)) continue
      if (JOB.test(t)) {
        const need = words(t.replace(/\bonce fully recovered\b/i, '')), has = (x: string) => need.every(w => new RegExp(`\\b${w}`, 'i').test(x)), strips = /^(please )?return/i.test(t)
        // Finished when a later paper shows it: a report with that name, or a line that says it was given. "Recommended" is not "done".
        const proof = strips ? undefined : later.map(x => has(x.title) ? x.sections.find(q => /^result/i.test(q.title))?.passages[0] ?? of(x)[0] : of(x).find(q => has(q.text) && /\b(given|done|completed)\b/i.test(q.text) && !/\bnot\b|recommend/i.test(q.text))).find(Boolean)
        const ticked = answers.get(`q:job:${base.id}`), byHer = ticked?.answer === 'done'
        const on = proof && mine.find(x => x.id === proof.docId)!.date
        put({ ...base, kind: 'job', icon: strips ? 'pill' : /eye/i.test(t) ? 'see' : /vaccin/i.test(t) ? 'needle' : 'calendar', strips, done: !!proof || byHer, more: proof ? `Done. Paper of ${human(on!)}` : byHer ? `Done, ${human(ticked!.at.slice(0, 10), false)}` : 'Not done yet', own: byHer && !proof, refs: proof ? [...base.refs, paper(proof)] : base.refs }, b => words(b.text).join() === need.join())
        continue
      }
      if (recovered) continue // advice for an illness that is over
      const what = t.match(REPORT)?.[1]
      if (what) {
        const said = [...answers].filter(([k, a]) => k.startsWith(`q:report:${what.toLowerCase()}:`) && ['no', 'yes'].includes(a.answer) && a.at.slice(0, 10) >= d.date).sort((a, b) => a[1].at.localeCompare(b[1].at)).at(-1)?.[1]
        put({ ...base, kind: 'report', icon: 'talk', what, more: said ? `${said.answer === 'no' ? 'None' : 'Yes'}, on ${human(said.at.slice(0, 10), false)}` : '', own: !!said }, b => b.what?.toLowerCase() === what.toLowerCase())
        continue
      }
      if (/^(contact|see|call|phone) the clinic\b/i.test(t)) {
        // "Contact the clinic if it does not" is about the sentence before it, and over once a later paper says that is gone.
        const before = /\bif it (does not|lasts)/i.test(t) ? s.passages[i - 1] : undefined, about = before ? words(before.text).filter(w => w.length > 4) : []
        if (before && later.some(x => of(x).some(q => /^no\b/i.test(q.text) && about.some(w => q.text.toLowerCase().includes(w))))) continue
        put({ ...base, text: before ? `${before.text} ${t}` : t, kind: 'other', icon: 'phone', more: '', refs: before ? [{ ...base.refs[0], lines: [...before.lines, ...p.lines], quote: `${before.text} ${t}` } as Ref] : base.refs }, b => b.text === t)
        continue
      }
      if (/^bring\b/i.test(t)) { put({ ...base, kind: 'visit', icon: 'pill', more: '' }, () => /medicine|strip|tablet/i.test(t)); continue }
      if (/^(keep|continue|go on)\b.*\b(medicines?|tablets?)\b/i.test(t) && d.date < changed) continue // her tablets have changed since; the list of them says what to take
      if (/\b(at first|first (few )?(days|weeks)|for (a few|the next few) (days|weeks))\b/i.test(t) && daysBetween(d.date, today) > 60) continue
      const named = r.medicines.filter(m => t.toLowerCase().includes(m.name.toLowerCase()))
      if (named.length && named.every(m => m.status !== 'current')) continue
      const habit = HABITS.find(h => h.re.test(t))
      if (habit) {
        const now = later.toReversed().flatMap(x => x.sections.filter(q => /^(social )?history$/i.test(q.title)).flatMap(q => q.passages.filter(y => habit.re.test(y.text) && /\b(walks?|takes?|cut|stopped|now|no longer|drinks?|eats?)\b/i.test(y.text)).map(y => ({ y, x })))).at(0)
        const kept = now && `${human(now.x.date.slice(0, 7))}: "${part(now.y.text, habit.re)}"`, told = said(habit.id, answers, today)
        put({ ...base, kind: 'habit', habit: habit.id, kept, icon: habit.icon, more: told || kept || '', own: !!told, refs: now ? [...base.refs, paper(now.y)] : base.refs }, b => b.habit === habit.id)
      } else put({ ...base, kind: 'other', icon: 'doctor', more: '' }, b => b.text === t)
    }
  }
  const order = (a: Advice) => a.done ? 9 : ['job', 'report', 'visit', 'other', 'habit'].indexOf(a.kind)
  return out.sort((a, b) => order(a) - order(b) || b.date.localeCompare(a.date))
}

/** What she answered lately, for the doctor. Counted, never judged, and only once there is enough to say something. */
function said(habit: string, answers: Map<string, { answer: string; at: string }>, today: string): string {
  const lately = [...answers].filter(([k, a]) => k.startsWith(`habit:${habit}:`) && ['yes', 'no'].includes(a.answer) && daysBetween(a.at.slice(0, 10), today) < 30)
  return lately.length < 3 ? '' : `Yes on ${lately.filter(([, a]) => a.answer === 'yes').length} of the ${lately.length} days asked`
}

export interface Habit { id: string; icon: string; ask: string; title: string; text: string; by: string; /** From a leaflet, not from her own doctor. */ general: boolean; kept?: string; ref: Ref }
/** Every habit her papers ask for. Her own doctor's words come first; a leaflet only adds what the doctor did not mention. */
export function habitsIn(advice: Advice[], docs: Doc[]): Habit[] {
  const known = (id: string) => HABITS.find(h => h.id === id)!, own = advice.filter(a => a.habit).map((a): Habit => ({ id: a.habit!, icon: a.icon, ask: known(a.habit!).ask, title: known(a.habit!).title, text: a.text, by: a.by, general: false, kept: a.kept, ref: a.kept ? a.refs.at(-1)! : a.refs[0] }))
  const tips = docs.filter(d => !d.personal).toReversed().flatMap(d => d.sections.filter(s => /food|diet|eating|activity|exercise|foot|lifestyle/i.test(s.title)).flatMap(s => s.passages.map(p => ({ p, by: d.org }))))
  const more = HABITS.filter(h => !own.some(o => o.id === h.id)).flatMap((h): Habit[] => { const t = tips.find(x => h.re.test(x.p.text) && !ONLY_TELLS.test(x.p.text)); return t ? [{ id: h.id, icon: h.icon, ask: h.ask, title: h.title, text: t.p.text, by: t.by, general: true, ref: paper(t.p) }] : [] })
  return [...own, ...more]
}
/** The one habit for today: whichever was asked longest ago. */
export function habitFor(advice: Advice[], docs: Doc[], answers: Map<string, { answer: string; at: string }>): Habit | null {
  const last = (h: Habit) => [...answers].filter(([k]) => k.startsWith(`habit:${h.id}:`)).map(([, a]) => a.at).sort().at(-1) ?? ''
  return habitsIn(advice, docs).sort((a, b) => last(a).localeCompare(last(b)))[0] ?? null
}

/** A blood test she must not eat before. `at` is the time she gave, because her papers never say it. */
export function fasting(visit: Upcoming | undefined, at?: string): { hours: number; stop: string | null; line: string } | null {
  const hours = Number(visit?.note.match(/\b(?:not eat|nothing to eat|fast)\b.*?\b(\d{1,2}) hours/i)?.[1])
  if (!hours || hours > 24) return null
  const known = at && /^\d\d:\d\d$/.test(at), from = known ? (Number(at.slice(0, 2)) + 24 - hours) % 24 : 0, stop = known ? `${String(from).padStart(2, '0')}:${at.slice(3)}` : null
  return { hours, stop, line: `${stop ? `Nothing to eat after ${stop === '00:00' ? 'midnight' : clock12(stop)}.` : `Nothing to eat for ${hours} hours before the test.`}${/water is allowed/i.test(visit!.note) ? ' Water is allowed.' : ''}` }
}
