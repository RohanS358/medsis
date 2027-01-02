/**
 * How a message becomes an answer. The model picks a tool; rules do everything else.
 * A small model that worded answers itself told Maya she could eat before a fasting test, so now:
 *   1. Danger signs and the penicillin family are matched first, by rules. No AI, no waiting.
 *   2. What rules understand for certain (companion.ts) is done at once: greetings, tablets taken, symptoms, numbers, messages to family.
 *   3. For the rest, the model sorts the message: it picks one tool from a fixed list (src/main/tools.ts).
 *      Small talk, everyday things and general health it may answer itself (src/main/free.ts). Of anything in her record, nothing it types reaches her.
 *   4. The tool looks up settled lines with their sources, or offers to store or change something and waits for her yes.
 */
import type { Advice, Doc, Entry, Message, Passage, Statement } from '../shared/types.ts'
import { humanise } from '../shared/dates.ts'
import { chooseLines, type Ai, type AiMessage } from './ai.ts'
import type { Core } from './core.ts'
import type { Fact } from './facts.ts'
import { freely } from './free.ts'
import { danger, isQuestion, understand, type Me, type Plan } from './companion.ts'
import { findMedicine, penicillinIn } from './history.ts'
import { plainRange, ref, type Record } from './record.ts'
import { oddDose, SOMEONE_ELSE } from './tablets.ts'
import { notSaid, pickTool, quickTool, runTool, suspect, toBeSure } from './tools.ts'

export interface World { docs: Doc[]; record: Record; facts: Fact[]; entries: Entry[]; core: Core; today: string; now: string; me: Me; advice: Advice[] }
export type Reply = Plan

const DECISION = /^(?!how|which|what|when|where)(.*\b)?(should i|can i|could i|may i|is it (ok|okay|safe|fine)( for me)? to|do i (need|have) to)\b.*\b(stop|skip|take|taking|change|double|increase|reduce|start|miss|halve|cut|use|mix|quit)\b/i

export const doctor = (docs: Doc[]) => docs.filter(d => d.personal && d.author && /visit|prescription|letter|consult|opd/i.test(d.title)).at(-1)?.author || 'your doctor'

export const SYSTEM = `You help someone find answers in their medical papers. You get their question and a numbered list of lines.
Choose the lines that directly answer the question: usually 1 to 3, best first. Do not choose lines that are only about a similar subject.
If no line answers the question, choose 0.`

export const EXAMPLES: AiMessage[] = [
  { role: 'user', content: 'Lines:\n1. Your vitamin D now is 800 units once daily.\n2. Before that, your vitamin D was 400 units.\n3. Knee X-ray: "No broken bone seen."\n4. Your next dentist visit is on 3 May 2025.\n\nQuestion: how much vitamin d do i take' },
  { role: 'assistant', content: '{"lines":[1]}' },
  { role: 'user', content: 'Lines:\n1. Your vitamin D now is 800 units once daily.\n2. Knee X-ray: "No broken bone seen."\n\nQuestion: how tall am I' },
  { role: 'assistant', content: '{"lines":[0]}' },
]

/** "What was it before?" leans on the question before it. "How do I cut onions?" does not, and must not inherit its subject. */
export const leansOnLast = (q: string) => /\b(it|that|this|they|them|those|that one)\b/i.test(q) || (q.trim().split(/\s+/).length < 5 && /^(and|but|what about|how about|why|since when|how long|how often|when|how much)\b/i.test(q.trim()))

export interface Candidate { fact: Fact; line: Statement }

export function findCandidates(w: World, question: string, previous = ''): { list: Candidate[]; coverage: number; sure: Fact | null; meaning: boolean } {
  // "What was it before?" only makes sense with the question that came first.
  const vague = previous && leansOnLast(question)
  const pool = w.facts.map(f => ({ id: f.id, text: `${f.topic}. ${f.lines.map(l => l.text).join(' ')}`, boost: f.boost }))
  const query = vague ? `${previous} ${question}` : question
  const meaning = /\bmeans?\b|^what (is|are) (?!my|your)(an? |the )?[\w ]{2,20}\??$/i.test(question.trim())
  const named = findMedicine(w.core, query, w.record.medicines)?.med
  const hits = w.core.search(pool, query, 14).map(h => {
    const f = w.facts.find(x => x.id === h.id)!
    // "What does HbA1c mean?" wants the leaflet's explanation, and a named medicine wants its own entry, before anything else.
    const lift = (meaning && /\. What is /.test(f.topic)) || (named && f.id === 'med-' + named.name) ? 4 : named && f.id === 'meds-now' ? 0.5 : 1
    return { ...h, score: h.score * lift * (/\b(next|due|when)\b/i.test(question) && f.id.startsWith('next-') ? 1.6 : 1) }
  }).sort((a, b) => b.score - a.score)
  const list: Candidate[] = [], seen = new Set<string>()
  for (const h of hits.filter(h => h.score > hits[0].score * 0.25)) {
    const fact = w.facts.find(f => f.id === h.id)!
    for (const line of fact.lines) if (!seen.has(line.text) && list.length < 12) { seen.add(line.text); list.push({ fact, line }) }
  }
  // Search is right about the first hit far more often than the small model, so a clear winner is always shown.
  const best = w.facts.find(f => f.id === hits[0]?.id), sure = best && hits[0].score > 1.2 * (hits[1]?.score ?? 0) ? best : null
  return { list, coverage: hits[0]?.coverage ?? 0, sure, meaning: meaning && !!best && /\. What is /.test(best.topic) }
}

export async function answer(w: World, ai: Ai, question: string, before: Message[], signal: AbortSignal, /** False when she does not write English: the AI's words would be. */ free = true): Promise<Reply> {

  // 1. Danger signs, and the penicillin family.
  const now = danger(w, question)
  if (now) return now
  const family = penicillinIn(question), allergy = w.record.allergies.find(a => /penicillin/i.test(a.name))
  if (family && allergy && !/^penicillin/i.test(family)) return {
    kind: 'rule', text: `Please don't take ${family.toLowerCase()} before speaking to a doctor or pharmacist. It is in the penicillin family.`,
    lines: [{ text: `You are allergic to penicillin${allergy.reaction && ` (${allergy.reaction})`}.`, refs: [allergy.ref] }],
    ask: `Is ${family.toLowerCase()} safe for me with my penicillin allergy?`,
  }

  /** A greeting is known by rule, and the AI answers it in its own words. */
  const spoken = async ({ free: hint, ...plan }: Plan): Promise<Reply> => { const text = hint && free ? await freely(w, ai, question, before, 'life', signal, hint, !!plan.quick) : null; return text ? { ...plan, kind: 'free', text } : plan }

  // 2. What rules are sure of, one thing at a time: "I took my tablets but my head hurts" is two. Whatever is left over still reaches the AI.
  const clean = question.replace(/^(hi+|hello|hey+|namaste)[ ,!.]+(?!there|medsis|again|friend|how are)(?=\w)/i, ''), parts = isQuestion(clean) || clean.includes('?') ? [clean] : pieces(clean)
  // What she took is judged from everything she said, and then nothing in it is ticked piece by piece.
  const odd = parts.length > 1 ? oddDose(w, clean) : null
  if (odd) return merge([odd, ...parts.map(p => oddDose(w, p) ? null : understand(w, p)).filter(p => p !== null && !p.acts?.some(a => a.do === 'tick')) as Plan[]])
  const plans = parts.map(p => understand(w, p)), whole = understand(w, clean)
  if (parts.length < 2 || !plans.some(Boolean)) { if (whole) return spoken(whole) }
  else {
    const rest = parts.filter((_, i) => !plans[i]).join('. ')
    return merge([...plans.filter(p => p !== null), ...(rest ? [await think(w, ai, rest, before, signal, free)] : [])])
  }
  return think(w, ai, clean, before, signal, free)
}

/** Several things said at once become one reply. Only one may ask her something. */
function merge(all: Plan[]): Plan {
  const { free: _, ...first } = all[0], one = <K extends keyof Plan>(k: K) => all.find(p => p[k] !== undefined)?.[k]
  return { ...first, kind: all.find(p => p.action)?.kind ?? first.kind, text: [...new Set(all.map(p => p.text).filter(Boolean))].join(' '), lines: all.flatMap(p => p.lines ?? []), feel: all.flatMap(p => p.feel ?? []), acts: all.flatMap(p => p.acts ?? []), action: one('action'), quick: one('quick'), call: one('call'), page: one('page'), ask: one('ask'), open: undefined }
}

/** 3. The model picks a tool; the tool's rules do the rest. */
async function think(w: World, ai: Ai, question: string, before: Message[], signal: AbortSignal, free: boolean): Promise<Reply> {
  const dr = doctor(w.docs)
  const previous = before.filter(m => m.role === 'you').at(-1)?.text ?? '', decision = DECISION.test(question.trim())
  let reply: Reply
  try {
    const call = quickTool(w, question) ?? await pickTool(w, ai, question, previous, signal)
    reply = await runTool(call, { w, ai, question, previous, signal, before, free })
    if (!isQuestion(question) && !SOMEONE_ELSE.test(question) && !/^(please )?(remind|add|delete|remove|change|ask|tell)\b/i.test(question)) {
      const like = (await suspect(ai, question, signal).catch(e => { if (signal.aborted) throw e; return null }))
      if (like) { const beside = reply.kind === 'unknown' || reply.kind === 'free' || reply.kind === 'chosen'; return { ...reply, kind: beside ? 'rule' : reply.kind, lines: beside ? undefined : reply.lines, ask: undefined, ...toBeSure(like, beside ? '' : reply.text) } }
    }
  } catch (e) {
    if (signal.aborted) throw e
    console.error('ai:', e)
    const { list, coverage } = findCandidates(w, question, previous) // no AI: show the closest match and say so
    reply = list.length && coverage >= 0.34 ? { kind: 'matched', text: '', lines: list[0].fact.lines.slice(0, list[0].fact.keep) } : notSaid({ w, question })
  }
  if (!decision || reply.kind === 'action' || (reply.kind === 'unknown' && !reply.ask)) return reply
  return { ...reply, ask: question, text: reply.lines ? `That is a decision for ${dr}, not for me. Here is what your papers say.${reply.text ? ` ${reply.text}.` : ''}` : `That is a decision for ${dr}, not for me, and your papers don't say anything about it.` }
}

// ---------- one paper in plain words ----------

/** A reworded summary from a small model said her cholesterol had "gone up" when it fell. So this chooses lines too. */
export async function explainPaper(ai: Ai, doc: Doc, signal: AbortSignal): Promise<{ [part in 'why' | 'found' | 'asks' | 'says']: Statement[] } & { chosen: boolean }> {
  let chosen = true
  const all = doc.sections.flatMap(s => s.passages).filter(p => !/^(H|L) = |^Results should be|^This leaflet gives|^(Dose|Where given|Batch number);/.test(p.text)).slice(0, 60)
  const line = (p: Passage): Statement => ({ text: plain(p, doc), refs: [ref(p)] })
  /** `must` lines are guaranteed by rule: she can't miss a stopped medicine because a small model overlooked it. The AI fills the rest. */
  const choose = async (question: string, from: Passage[], must: (p: Passage) => boolean, extra: number) => {
    const sure = from.filter(must), rest = from.filter(p => !must(p))
    let picked = rest
    if (rest.length > extra) {
      const picks = await chooseLines(ai, [
        { role: 'system', content: `You help someone understand a medical paper. Choose the ${extra} most important lines for the question, most important first. Prefer full sentences that explain something.` },
        { role: 'user', content: `Paper: ${doc.title}\nLines:\n${rest.map((p, i) => `${i + 1}. (${p.section}) ${plain(p, doc)}`).join('\n')}\n\nQuestion: ${question}` },
      ], rest.length, extra, signal).catch(e => { if (signal.aborted) throw e; chosen = false; return rest.map((_, i) => i + 1) }) // no AI: the first lines
      picked = rest.filter((_, i) => picks.slice(0, extra).includes(i + 1))
    }
    return from.filter(p => sure.includes(p) || picked.includes(p)).map(line) // in the paper's own order
  }
  const isWhy = (p: Passage) => /reason|^why|diagnos|complaint/i.test(p.section)
  const isAsk = (p: Passage) => /advice|plan|recommend|^rx$|medication|follow-up|next|medicine|short course|^continue$|come back|food|activity|foot|after the eye|when you are ill/i.test(p.section) && !/as told by/i.test(p.section) || /^Get medical help/.test(p.text)
  const isLab = (p: Passage) => /; Result: /.test(p.text), flagged = (p: Passage) => p.text.split('; ').slice(1).some(c => FLAG.test(c)), inside = (p: Passage) => { const lab = labIn(p, doc); return !!lab && against(lab.value, lab.range) === 'Inside' }
  const skip = /history|^allergies$|as told by|what was done|about this paper|^supply$/i
  const found = all.filter(p => !isWhy(p) && !isAsk(p) && !skip.test(p.section))
  const fine = found.filter(p => isLab(p) && inside(p))
  const parts = {
    why: await choose('Why was this paper written?', all.filter(isWhy), () => false, 2),
    found: [
      ...await choose(doc.personal ? 'What did it find out about their health?' : 'What are the main things it teaches?', found.filter(p => !fine.includes(p)), p => isLab(p) || flagged(p) || /^(Result|Assessment|Results reviewed|Vaccine given)$/.test(p.section), found.some(isLab) ? 0 : 4),
      ...(fine.length ? [{ text: `Inside the laboratory's usual range: ${fine.map(p => p.text.split(';')[0]).join(', ')}.`, refs: fine.map(ref) }] : []),
    ],
    asks: await choose('What does it ask them to do?', all.filter(isAsk), p => /medicine|short course|follow-up|next|come back/i.test(p.section), 3),
  }
  // A letter or a message has no headings, so nothing above knows what its lines are for. They are shown as they stand, all of them and in their order: a line may only be true together with the one before it.
  return { ...parts, says: parts.why.length + parts.found.length + parts.asks.length ? [] : asWritten(doc, line), chosen }
}

/** What a paper without headings says, without the names, dates and greetings around it. */
function asWritten(doc: Doc, line: (p: Passage) => Statement): Statement[] {
  const out: Statement[] = [], head = doc.sections.filter(s => s.title === 'About this paper'), done = new Set<number>()
  const nobody = (t: string, i: number) => {
    const rest = t.replace(/\b\d{1,2} [A-Z][a-z]+\.? \d{4}\b|\b[A-Z][a-z]+\.? \d{1,2}, \d{4}\b|\b\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}\b/, '').replace(/[\s,]+$/, '')
    return !rest || /^((child|patient)('s)? ?)?(name|date|date of birth|dob|sex|age|to|from|sent|patient|(visit|report) date)\s*:/i.test(t) || /^(dear|hi|hello|namaste)\b/i.test(t) || /, (MD|MBBS|MS|RN)\b/.test(t) || (i < 4 && /^\p{Lu}\p{Ll}+( \p{Lu}\p{Ll}+){1,2}$/u.test(rest))
  }
  for (const s of head) for (const [i, p] of s.passages.entries()) {
    if (p.lines.some(l => done.has(l))) continue
    // "Rifampicin resistance ....... NOT DETECTED": dots that lead to a result are no end of a sentence, so the printed line is kept whole.
    const dotted = p.lines.filter(l => /\.{3,}|…/.test(doc.lines[l].text))
    if (dotted.length) { for (const l of p.lines) { done.add(l); const text = doc.lines[l].text.replace(/\s*(\.{3,}|…+)\s*/g, ': '); out.push({ text, refs: [{ kind: 'paper', docId: doc.id, lines: [l], quote: doc.lines[l].text }] }) } continue }
    // Nepali letters often come out of a PDF broken. Better none than wrong ones.
    if (!nobody(p.text, i) && !/[\u0900-\u097F]/.test(p.text)) out.push(line(p))
  }
  return out.slice(0, 40)
}

const FLAG = /\((H|L)\)|\s(H|L)$/ // not the L of U/L
/** Against the laboratory's own mark or range. Without either, nothing is said: calling 246 usual because nobody marked it would be the worst mistake here. */
function against(value: string, range: string): 'Higher' | 'Lower' | 'Inside' | null {
  const flag = value.match(FLAG), n = Number(value.match(/^\d+(?:\.\d+)?(?![\d/])/)?.[0] ?? NaN), r = plainRange(range)
  if (flag) return (flag[1] ?? flag[2]) === 'H' ? 'Higher' : 'Lower'
  if (!r || Number.isNaN(n)) return null
  const [a, b] = (r.match(/\d+(?:\.\d+)?/g) ?? []).map(Number)
  return r.startsWith('below') ? (n < a ? 'Inside' : 'Higher') : r.startsWith('above') ? (n > a ? 'Inside' : 'Lower') : n < a ? 'Lower' : n > b ? 'Higher' : 'Inside'
}
/** The row of a table of tests this passage was made from. */
function labIn(p: Passage, doc: Doc): { name: string; value: string; unit: string; range: string; before: string } | null {
  for (const t of doc.sections.flatMap(s => s.tables)) {
    const row = t.rows.find(r => r.lines.join() === p.lines.join())?.cells
    if (!row) continue
    const cell = (h: RegExp) => row[t.header.findIndex((x, i) => i > 1 && h.test(x))] ?? ''
    return /^tests?$/i.test(t.header[0]) && /^results?$/i.test(t.header[1] ?? '') ? { name: row[0], value: row[1], unit: cell(/^units?$/i), range: cell(/reference|normal|range/i), before: cell(/^previous/i) } : null
  }
  return null
}

/** A line of a paper as a readable sentence. Tables become sentences by rule; prose is kept, with "she" turned into "you". */
export function plain(p: Passage, doc: Doc): string {
  const t = doc.sections.flatMap(s => s.tables).find(t => t.rows.some(r => r.lines.join() === p.lines.join()))
  const row = t?.rows.find(r => r.lines.join() === p.lines.join())?.cells
  if (t && row) {
    const [name] = row, lab = labIn(p, doc)
    if (lab) {
      const bare = (s: string) => s.replace(FLAG, '').trim(), is = against(lab.value, lab.range), amount = [bare(lab.value), lab.unit].filter(Boolean).join(' ')
      const said = is ? lab.range ? ` ${is === 'Inside' ? 'Inside' : `${is} than`} the laboratory's usual range (${lab.range}).` : ` The laboratory marked it as ${is === 'Higher' ? 'high' : 'low'}.` : /^\d/.test(lab.value) && !lab.range ? ' The paper does not say what is usual.' : ''
      return `${name}: ${amount}.${said}${lab.before ? ` Last time it was ${bare(lab.before)}.` : ''}`
    }
    if (t.header[0] === 'Medicine') return `${name}: ${row.slice(1).filter(Boolean).map((c, i) => i ? c.charAt(0).toLowerCase() + c.slice(1) : c).join(', ')}.`
    const rest = row.slice(1).map((c, i) => ({ head: t.header[i + 1], c })).filter(x => x.c && x.c !== 'Not recorded')
    return humanise(`${name}: ${rest.map(x => x.head === 'Today' || !x.head ? x.c : `${x.head.charAt(0).toLowerCase() === x.head.charAt(0) || / 20\d\d$/.test(x.head) ? x.head : x.head.charAt(0).toLowerCase() + x.head.slice(1)}: ${x.c.replace(/^None seen/, 'none seen')}`).join('; ')}.`)
  }
  const verb: { [v: string]: string } = { was: 'were', has: 'have', is: 'are', gets: 'get', does: 'do' }
  return humanise(p.text.replace(/\bshe\b/gi, m => m === 'She' ? 'You' : 'you').replace(/\bher\b/gi, m => m === 'Her' ? 'Your' : 'your')
    .replace(/\b(you (?:\w+ly |sometimes |still )?)(was|has|is|gets|does)\b/gi, (_, a, v) => a + verb[v])
    .replace(/^Says you sometimes/, 'You said you sometimes').replace(/^You have trouble/, /come back/i.test(p.section) ? 'Come back urgently if you have trouble' : 'You have trouble'))
}

// ---------- her own words into history entries ----------

const SHAPE = {
  type: 'object', required: ['category', 'what', 'detail', 'when'],
  properties: { category: { type: 'string', enum: ['illness', 'allergy', 'medicine', 'family', 'symptom', 'habit'] }, what: { type: 'string' }, detail: { type: 'string' }, when: { type: 'string' } },
}
const RELATIVE = /\b(mother|father|mum|mom|dad|brother|sister|son|daughter|husband|grandmother|grandfather|aunt|uncle|cousin|aama|ama|buwa|baba|dai|didi|bhai|bahini)s?\b/gi
const SORT_EXAMPLES: [string, object][] = [
  ['I had my appendix out in 1998', { category: 'illness', what: 'appendix out', detail: '', when: '1998' }],
  ['my brother has asthma', { category: 'family', what: 'asthma', detail: '', when: '' }],
  ['milk makes me itch', { category: 'allergy', what: 'milk', detail: 'itch', when: '' }],
  ['I take a vitamin tablet every night', { category: 'medicine', what: 'vitamin tablet', detail: 'every night', when: '' }],
  ['my back has been hurting since Monday', { category: 'symptom', what: 'back hurting', detail: '', when: 'Monday' }],
  ['I walk to work every day', { category: 'habit', what: 'walk to work', detail: 'every day', when: '' }],
]

/** One thing at a time: "..., my calves ache" is a new piece, "..., they make me itch" belongs to the last one. */
export const pieces = (text: string) => text.split(/(?:\.(?!\d)|[;!?\n])+|,\s*(?:and\s+|but\s+)?(?=(?:i|my|i'm|i've|i'd)\b)|(?<=\S+\s+\S+\s+\S+\s+)\b(?:and|but)\s+(?=(?:i|my|i'm|i've)\b)/i)
  .map(p => p.trim()).filter(Boolean).reduce<string[]>((all, p) => (/^((they|it|which|that)\b|my \w+( and (my )?\w+)*$)/i.test(p) && all.length ? [...all.slice(0, -1), `${all.at(-1)}, ${p}`] : [...all, p]), []).slice(0, 8)

export async function readOwnWords(ai: Ai, text: string, signal: AbortSignal): Promise<{ category: Entry['category']; data: { [k: string]: string } }[]> {
  const out: { category: Entry['category']; data: { [k: string]: string } }[] = []
  const Cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
  for (const piece of pieces(text)) {
    const e = await ai.json<{ category: Entry['category']; what: string; detail: string; when: string }>([
      { role: 'system', content: `Sort one thing a person wrote about their health. Copy their own words and never add any.
category: illness (a past disease or operation), allergy, medicine (anything they take for health, also herbs and home remedies), family (a relative's illness), symptom (something they feel now), habit (food, drink, exercise, sleep, smoking).
what: the main thing in a few words. detail: reaction, amount or how often. when: since when, or which year. Leave a field "" if they did not say it.` },
      ...SORT_EXAMPLES.flatMap(([q, a]): AiMessage[] => [{ role: 'user', content: q }, { role: 'assistant', content: JSON.stringify(a) }]),
      { role: 'user', content: piece },
    ], SHAPE, signal)
    const said = piece.toLowerCase()
    // Every word must be hers. If the model invents something, her own sentence is kept instead; nothing she wrote is lost.
    const hers = (s: string) => s && s.toLowerCase().split(/[^a-z0-9]+/).filter(x => x.length > 2).every(x => said.includes(x.slice(0, 5))) ? s.trim() : ''
    const what = Cap((hers(e.what).split(' ').length > 1 || !/^(drink|eat|take|walk|feel|have|had)/i.test(e.what) ? hers(e.what) : '') || piece), whole = what === Cap(piece)
    const detail = whole ? '' : hers(e.detail), when = whole ? '' : hers(e.when)
    // The small model once filed "my father had a heart attack" as her own. If a relative is named, it is about them.
    const relatives = [...new Set([...said.matchAll(RELATIVE)].map(m => m[1]))]
    if (relatives.length) { for (const who of relatives) out.push({ category: 'family', data: { who: Cap(who), what: what.toLowerCase(), note: [detail, when].filter(Boolean).join(', ') } }); continue }
    const category = e.category === 'family' ? 'illness' : e.category
    out.push({ category, data:
      category === 'allergy' ? { what, reaction: detail } :
      category === 'medicine' ? { what, dose: /\d\s*(mg|ml|g)\b/i.test(detail) ? detail : '', often: /\d\s*(mg|ml|g)\b/i.test(detail) ? when : detail || when, taking: 'Yes' } :
      category === 'symptom' ? { what, when, note: detail, ongoing: 'Yes' } : { what, when, note: detail } })
  }
  return out.map(e => ({ ...e, data: Object.fromEntries(Object.entries(e.data).filter(([, v]) => v)) }))
}
