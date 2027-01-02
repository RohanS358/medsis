/**
 * Everything the assistant can do. The model's whole job is to pick one tool and, for some, one item from a fixed list.
 * Each tool is plain rules over Maya's record. Tools that would change something only propose it; she says yes or no.
 */
import type { Action, Entry, Message, Statement } from '../shared/types.ts'
import { human } from '../shared/dates.ts'
import { unwell } from './companion.ts'
import { chooseLines, type Ai, type AiMessage } from './ai.ts'
import { doctor, EXAMPLES, findCandidates, leansOnLast, readOwnWords, SYSTEM, type Reply, type World } from './answer.ts'
import type { Fact } from './facts.ts'
import { critical, freely, healthy, isGeneral, serious, type Subject } from './free.ts'
import { DANGERS, findMedicine, judgeStrip, summary } from './history.ts'
import { parseReminder } from './reminders.ts'

export interface Call { tool: string; item?: string }
interface Context { w: World; ai: Ai; question: string; previous: string; signal: AbortSignal; draft?: (text: string) => void; before?: Message[]; /** Her own language is not English: the AI's words would be. */ free?: boolean }
interface Tool {
  /** Shown to the model: when to pick this. */
  when: string
  /** Rules decide whether the tool is offered at all, so the model can't pick one that makes no sense for these words. */
  fits?(question: string, w: World): boolean
  /** The only values the argument may take. */
  items?: (w: World) => string[]
  run(c: Context, item: string): Reply | Promise<Reply>
}

const RESULTS: { [name: string]: string } = {
  overall: 'overall', 'blood sugar': 'series-hba1c', 'blood pressure': 'series-bp', cholesterol: 'series-ldl', weight: 'series-weight',
  kidneys: 'series-creatinine', liver: 'series-alt', thyroid: 'series-tsh', haemoglobin: 'series-hb', 'fasting glucose': 'series-glucose',
}
const COMING: { [name: string]: string } = { 'doctor visit': 'next-visit', 'eye check': 'next-eyes', 'flu vaccine': 'next-vaccine-Influenza (seasonal)', 'pneumonia vaccine': 'next-pneumonia', 'urine test': 'next-urine' }
const label = (e: Entry) => `${e.id}: ${summary(e)}`.slice(0, 80)
const say = (lines: Statement[], text = ''): Reply => ({ kind: 'chosen', text, lines })
const fact = (w: World, id: string) => w.facts.find(f => f.id === id)
const show = (f: Fact, more: (l: Statement) => boolean = () => false) => f.lines.filter((l, i) => i < f.keep || more(l))

const MAY_I = /\b(can|may|could) i (take|use|have)\b/i, RECALL = /\b(did i|i have|i've|i) (tell|told|write|wrote|written|say|said|save|saved)\b|\bmy (history|notes?)\b/i, PET = /\bmy (cat|dog|cow|goat|hen|chicken|buffalo|parrot)\b/i
const isQuestion = (q: string) => /\?\s*$/.test(q) || /^(what|when|why|who|which|where|how|is|are|am|do|does|did|can|could|should|will|was|were|have i|has)\b/i.test(q.trim())

/** What the AI may answer in its own words, and the fixed sentence when it can't. */
const own = async (c: Context, subject: Subject, or: Reply): Promise<Reply> => { const text = c.free === false ? null : await freely(c.w, c.ai, c.question, c.before ?? [], subject, c.signal); return text ? { kind: 'free', text } : or }
/** Her papers say nothing. If it was no question about herself, the AI may explain it. */
const notInPapers = (c: Context) => isGeneral(c.question) && !serious(c.question) ? own(c, healthy(c.question) ? 'health' : 'life', notSaid(c)) : notSaid(c)
export const notSaid = (c: Pick<Context, 'w' | 'question'>): Reply => ({ kind: 'unknown', ask: c.question, text: `Your papers don't say, and neither does your history, so I won't guess. ${doctor(c.w.docs)} may be able to answer.` })
const waiting = (text: string, action: Omit<Action, 'state'>): Reply => ({ kind: 'action', text, action: { ...action, state: 'waiting' } as Action })

export const TOOLS: { [name: string]: Tool } = {
  medicines_now: {
    when: 'which medicines or tablets they should take now, or their whole list',
    fits: q => !MAY_I.test(q), // that asks about something else
    run: ({ w }) => { const f = fact(w, 'meds-now'); return f ? say(show(f)) : { kind: 'unknown', text: 'None of your papers lists a medicine yet.' } },
  },
  about_medicine: {
    when: 'anything about one medicine: dose, when to take it, older dose, why it was stopped, side effects',
    fits: (q, w) => !MAY_I.test(q) || !!findMedicine(w.core, q, w.record.medicines), // "can I take ibuprofen" is not about her own tablets
    items: w => w.record.medicines.map(m => m.name),
    run({ w, question: q }, item) {
      const f = fact(w, 'med-' + item)!
      const want: [RegExp, RegExp][] = [
        [/\b(before|old|older|previous|earlier|was it|changed?|still|used to)\b|\d/i, /^Before that/], [/\bwhy\b|side effect|make me|makes me|feel/i, /side effect|can cause|can upset|No dizziness/i],
        [/hospital|differ|says?\b|\b500\b/i, /^The hospital paper/], [/\b(first|start|began|since|how long)\b/i, /^You were first given/], [/\bstill|continue|keep\b/i, /wrote to continue/],
      ]
      return say(show(f, l => want.some(([asked, line]) => asked.test(q) && line.test(l.text))))
    },
  },
  check_strip: {
    when: 'they found or have a strip or packet at home and wonder if it is theirs to take',
    fits: q => /strip|packet|pack\b|box|drawer|bottle|found|old (tablet|medicine|pill)|\d ?mg/i.test(q),
    run: ({ w, question }) => { const s = judgeStrip(w.core, question, w.record); return { kind: 'rule', text: s.title, lines: [{ text: s.body, refs: s.refs }] } },
  },
  my_results: {
    when: 'test results, numbers, whether something is better or worse, how they are doing',
    items: w => Object.keys(RESULTS).filter(k => fact(w, RESULTS[k])),
    run: ({ w, question }, item) => { const f = fact(w, RESULTS[item])!; return say(show(f, l => /usual range/.test(l.text) && /\b(ok|okay|fine|normal|high|low|range|good|bad)\b/i.test(question))) },
  },
  targets: { when: 'what number their result should be, their goal or target', run: c => { const f = fact(c.w, 'target'); return f ? say(show(f)) : notSaid(c) } },
  coming_up: {
    when: 'next visit, eating before the blood test, next eye check, vaccines given or due',
    items: w => Object.keys(COMING).filter(k => fact(w, COMING[k])),
    run: ({ w, question }, item) => say(show(fact(w, /\b(eat|food|drink|fast|fasting)\b/i.test(question) && fact(w, 'next-visit') ? 'next-visit' : COMING[item])!)),
  },
  papers_disagree: {
    when: 'whether their papers disagree, why a paper says something different, or which paper to trust',
    fits: q => /agree|contradict|conflict|match|differ|trust|believe|correct|right one|which paper/i.test(q),
    run({ w }) { const lines = w.facts.filter(f => f.id.startsWith('conflict-')).flatMap(f => f.lines); return lines.length ? say(lines) : { kind: 'rule', text: 'I compared the medicines in all your papers and found no disagreement.' } },
  },
  allergies: { when: 'what they are allergic to', run: c => { const f = fact(c.w, 'allergy'); return f ? say(f.lines) : notSaid(c) } },
  search_papers: {
    when: 'any other question about their health, a relative\'s illness, food, exercise, feet, eyes, the hospital stay, their doctors, or what a word means',
    async run(c) {
      const { list, coverage, sure, meaning } = findCandidates(c.w, c.question, c.previous)
      if (!list.length || coverage < 0.34) return notInPapers(c)
      let picks = meaning ? [1] : await chooseLines(c.ai, [{ role: 'system', content: SYSTEM }, ...EXAMPLES, { role: 'user', content: `Lines:\n${list.map((x, i) => `${i + 1}. ${named(c.w, x.line)}${x.line.text}`).join('\n')}\n\n${c.previous && leansOnLast(c.question) ? `(Before this she asked: ${c.previous})\n` : ''}Question: ${c.question}` }], list.length, 3, c.signal)
      // "How can I sleep better" is answered by a leaflet, not by a line a doctor once wrote about her.
      if (isGeneral(c.question)) picks = picks.filter(n => c.w.docs.some(d => { const r = list[n - 1]?.line.refs[0]; return !d.personal && r?.kind === 'paper' && d.id === r.docId }))
      if (!picks.length) return notInPapers(c)
      if (sure && !isGeneral(c.question)) picks = [list.findIndex(x => x.fact === sure) + 1, ...picks]
      const lines: Statement[] = []
      for (const n of picks.slice(0, 3)) for (const l of [...show(list[n - 1].fact), list[n - 1].line]) if (!lines.some(x => x.text === l.text)) lines.push(l)
      return say(lines)
    },
  },
  how_i_feel: {
    when: 'they say they have a symptom or feel something in their body now',
    fits: q => !PET.test(q),
    async run(c) { const [e] = await readOwnWords(c.ai, c.question, c.signal); return unwell(c.question, (e?.data.what ?? c.question).slice(0, 60)) },
  },
  my_history: {
    when: 'what they themselves wrote or told the app before',
    fits: q => RECALL.test(q),
    run({ w, question }) {
      const all = w.facts.filter(f => f.id.startsWith('you-')).flatMap(f => f.lines), words = question.toLowerCase().split(/\W+/).filter(x => x.length > 3 && !/^(what|tell|told|about|wrote|history|show|before|said|have)$/.test(x))
      const named = all.filter(l => words.some(x => l.text.toLowerCase().includes(x))), mine = named.length ? named : all; return mine.length ? say(mine.slice(-12)) : { kind: 'rule', text: 'You haven\'t written anything in About me yet.' }
    },
  },
  save_to_history: {
    when: 'they tell a fact about themselves or their family to remember: a past illness, allergy, medicine or herb they take, relative\'s illness, habit',
    fits: q => !isQuestion(q) && !PET.test(q) && !/\b(remind|notify|alarm|alert) me\b/i.test(q),
    run: c => propose(c, 'Shall I save this in About me?'),
  },
  change_history: {
    when: 'they correct something they wrote, or no longer have, take or do it',
    fits: q => !isQuestion(q) && /chang|correct|wrong|update|edit|fix|actually|instead|no longer|any ?more|stopped|quit|gone|went away|better now|started|since|now\b|delete|remove|erase|don'?t/i.test(q),
    items: w => w.entries.map(label),
    run(c, item) {
      const e = c.w.entries.find(x => label(x) === item)!, data = change(e, c.question)
      if (!data) return { kind: 'rule', text: 'I couldn\'t tell what to change. You can edit it in About me.' }
      return waiting('Shall I change this in About me?', { do: 'change', id: e.id, category: e.category, before: summary(e), entries: [{ category: e.category, data }], after: [summary({ category: e.category, data })] })
    },
  },
  remove_history: {
    when: 'they want to delete something they wrote before',
    fits: q => /delete|remove|erase|take .* off|no longer|any ?more/i.test(q),
    items: w => w.entries.map(label),
    run(c, item) { const e = c.w.entries.find(x => label(x) === item)!; return waiting('Shall I remove this from About me?', { do: 'remove', id: e.id, category: e.category, before: summary(e), entries: [], after: [] }) },
  },
  set_reminder: {
    when: 'they want an alarm, a reminder or to be alerted at a time',
    fits: q => /\b(remind|alarm|alert|notify|notification)/i.test(q) && !/\b(ask|tell) (the |my )?(doctor|dr)\b/i.test(q),
    run({ w, question }) {
      if (/\b(tablets?|medicines?|pills?|dose)\b/i.test(question)) return { kind: 'rule', text: 'You can turn on tablet reminders on the Reminders page. They follow the doses in your papers, and you choose the times.', page: 'reminders' }
      const r = parseReminder(question, w.now)
      if (!r) return { kind: 'rule', text: 'Tell me the time as well, for example "remind me to call the clinic tomorrow at 10".' }
      return waiting('Shall I remind you?', { do: 'reminder', reminder: r, entries: [], before: '', after: [`${r.text}, ${r.date === 'daily' ? 'every day' : human(r.date)} at ${r.time}`] })
    },
  },
  add_question: {
    when: 'they want to remember to ask the doctor something',
    fits: q => /remind|remember|ask|question|tell (the |my )?(doctor|dr)/i.test(q),
    run(c) {
      const q = c.question.replace(/^.*?\b(remind me to|remember to|i want to|i need to|please|add)\b\s*/i, '').replace(/^(ask|tell) (the |my )?(doctor|dr\.?( a\.?)?( sample)?)\s*(about|if|whether|that)?\s*/i, '').replace(/^(a )?question( for the doctor)?:?\s*/i, '').trim() || c.question
      const text = q.charAt(0).toUpperCase() + q.slice(1)
      return waiting('Shall I put this on your list for the doctor?', { do: 'question', entries: [], after: [text], before: '' })
    },
  },
  not_health: {
    when: 'nothing to do with their health or papers: cooking, shopping, business, news, small talk, jokes, feelings about life',
    fits: q => !RECALL.test(q) && !/\b(can|may|should) i (eat|drink|have|take)\b/i.test(q),
    // Sorted wrongly: what touches her health is looked up in her papers after all.
    run: c => critical(c.question, c.w) ? TOOLS.search_papers.run(c, '') : own(c, 'life', { kind: 'unknown', text: 'That one is outside what I know. I am good with your health, your papers, your tablets and your family.' }),
  },
}

const named = (w: World, l: Statement) => { const r = l.refs[0], d = l.quote && r?.kind === 'paper' && w.docs.find(x => x.id === r.docId); return d ? `${d.title}${d.personal ? `, ${human(d.date)}` : ''}: ` : '' }

async function propose(c: Context, text: string, as?: Entry['category']): Promise<Reply> {
  const entries = (await readOwnWords(c.ai, c.question, c.signal)).map(e => as && e.category !== as && e.category !== 'family' ? { category: as, data: { what: e.data.what, ...(e.data.when ? { when: e.data.when } : {}), ongoing: 'Yes' } } : e)
  return entries.length ? waiting(text, { do: 'add', entries, after: entries.map(e => summary(e as Entry)), before: '' }) : { kind: 'rule', text: 'I couldn\'t sort that. You can add it in About me.' }
}

/** What changes is read from her words by rule. */
export function change(e: Entry, said: string): Entry['data'] | null {
  const d = { ...e.data }, mg = said.match(/(\d+(?:\.\d+)?)\s*(mg|ml|g)\b/i), bp = said.match(/\b\d{2,3}\/\d{2,3}\b/)
  const often = said.match(/\b(once|twice|three times)( a| per)? ?(day|daily|week)?\b|\bevery (morning|night|evening|day|week|other day)\b/i), since = said.match(/\bsince ([\w ]{2,30}?)(?=[,.!?]|$)/i), year = said.match(/\bin ((?:19|20)\d\d)\b/)
  const over = /\b(no longer|not any ?more|any ?more|stopped|quit|gone|went away|better now|don'?t (take|have|drink))\b/i.test(said)
  if (over && e.category === 'medicine') d.taking = 'No'
  else if (over && e.category === 'symptom') d.ongoing = 'No'
  else if (over) d.note = 'Not any more'
  if (mg && e.category === 'medicine') d.dose = mg[0]
  if (often) d[e.category === 'medicine' ? 'often' : 'note'] = often[0].trim()
  if (since) d.when = since[1].trim()
  if (year) d.when = year[1]
  if (bp && e.category === 'reading') d.value = bp[0]
  return JSON.stringify(d) === JSON.stringify(e.data) ? null : d
}

// ---------- a second pair of eyes ----------

/** Not a danger sign to write down, but one that must not go to small talk. */
const HEAVY = 'Wanting to die', LOOK_FOR = [...DANGERS, HEAVY]
const MEANS: { [danger: string]: string } = {
  'Chest pain': 'pain, weight, squeezing or pressure on the chest, heart or ribs', 'Trouble breathing': 'air does not come in, cannot breathe well, suffocating', 'Loss of sight': 'an eye suddenly sees nothing', 'Swollen face or throat': 'face, lips, tongue or throat gets big',
  'Weakness on one side or slurred speech': 'one side of the body or face does not work, words come out wrong', Fainted: 'lost consciousness, woke on the floor', 'Heavy bleeding': 'much blood that does not stop', 'Took too many tablets': 'swallowed more tablets than allowed', 'Bad fall': 'fell and cannot stand up, or hit the head',
  [HEAVY]: 'they do not want to live, or think of ending their life',
}
const SEEN: [string, string][] = [['an elephant sits on my heart', 'Chest pain'], ['my ear itches', 'none'], ['I cannot get any air', 'Trouble breathing'], ['the room turns around me', 'none'], ['I bought onions', 'none'], ['my right arm hangs down and will not lift', 'Weakness on one side or slurred speech'], ['my stomach feels full', 'none'], ['I took all my pills together', 'Took too many tablets'], ['I sing in the morning', 'none'], ['ants crawl over my legs', 'none'], ['I wish this life was over', HEAVY], ['I dropped a cup and it broke', 'none']]
/**
 * Rules know many words for danger, but not all. So every statement they did not know is also held against the list by the AI, whichever tool it picked.
 * It can only make Medsis ask; nothing is urgent until she taps yes.
 */
export async function suspect(ai: Ai, said: string, signal: AbortSignal): Promise<string | null> {
  const { like } = await ai.json<{ like: string }>([
    { role: 'system', content: `Does this person describe a medical emergency? Most things people say are not: then say "none". Only if their words clearly mean one of these, say which.\n${LOOK_FOR.map(d => `- ${d}: ${MEANS[d]}`).join('\n')}` },
    ...SEEN.flatMap(([q, a]): AiMessage[] => [{ role: 'user', content: q }, { role: 'assistant', content: JSON.stringify({ like: a }) }]), { role: 'user', content: said },
  ], { type: 'object', required: ['like'], properties: { like: { type: 'string', enum: ['none', ...LOOK_FOR] } } }, signal)
  return LOOK_FOR.includes(like) ? like : null
}

/** What she is asked when the AI suspects something. `more`: what the tool had to say, if it still fits. */
export function toBeSure(like: string, more = ''): Pick<Reply, 'text' | 'quick'> {
  if (like === HEAVY) return { text: 'That sounds very heavy. Do you sometimes feel that you don\'t want to live?', quick: [{ label: 'Yes', icon: 'bad', ask: 'I don\'t want to live' }, { label: 'No, only sad', icon: 'okay', ask: 'I feel sad' }] }
  const is = { 'Took too many tablets': 'Did you take too many tablets?', Fainted: 'Did you faint?' }[like] ?? `Is it ${like.toLowerCase()}?`
  return { text: `I want to be sure. ${is} Then tap here, and I will get you help.${more && ' ' + more}`, quick: [{ label: `Yes, ${like.toLowerCase()}`, icon: 'alert', ask: `I have it now: ${like.toLowerCase()}` }] }
}

// ---------- the model's one job ----------

/** Tools that make sense right now, with the values their argument may take. */
export const available = (w: World, question?: string) => Object.entries(TOOLS).filter(([, t]) => question === undefined || !t.fits || t.fits(question, w)).map(([name, t]) => ({ name, when: t.when, items: t.items?.(w) })).filter(t => !t.items || t.items.length)

const SHOTS: [string, Call][] = [
  ['which pills are mine', { tool: 'medicines_now' }], ['is my pressure ok', { tool: 'my_results', item: 'blood pressure' }], ['when do I see the doctor', { tool: 'coming_up', item: 'doctor visit' }],
  ['how do I bake bread', { tool: 'not_health' }], ['good morning', { tool: 'not_health' }], ['can I eat bread', { tool: 'search_papers' }], ['my knee hurts', { tool: 'how_i_feel' }],
  ['I cook with little oil', { tool: 'save_to_history' }], ['why was I admitted', { tool: 'search_papers' }],
  ['my uncle had a stroke', { tool: 'save_to_history' }], ['I drink ginger tea every night', { tool: 'save_to_history' }], ['remind me to ask about my knee', { tool: 'add_question' }], ['remind me to water the plants at 6', { tool: 'set_reminder' }], ['who treated me', { tool: 'search_papers' }], ['what is my shoe size', { tool: 'search_papers' }],
]

export function toolPrompt(w: World, question: string, previous: string): { messages: AiMessage[]; schema: object } {
  const tools = available(w, question), offered = new Set(tools.map(t => t.name))
  return {
    messages: [
      { role: 'system', content: `Someone uses an app that knows their medical papers. Pick the one tool that fits what they say.\n${tools.map(t => `- ${t.name}: ${t.when}${t.items ? `. item: ${t.items.join(' | ')}` : ''}`).join('\n')}` },
      ...SHOTS.filter(([, a]) => offered.has(a.tool)).flatMap(([q, a]): AiMessage[] => [{ role: 'user', content: q }, { role: 'assistant', content: JSON.stringify(a) }]),
      { role: 'user', content: previous && leansOnLast(question) ? `(Before this they said: ${previous})\n${question}` : question },
    ],
    schema: { anyOf: tools.map(t => ({ type: 'object', required: ['tool', ...(t.items ? ['item'] : [])], properties: { tool: { type: 'string', enum: [t.name] }, ...(t.items ? { item: { type: 'string', enum: t.items } } : {}) } })) },
  }
}

const GENERIC = /\b(tablets?|medicines?|medications?|pills?|dose)\b/i
/** Things people ask that these papers may simply never mention. If no line does, the honest answer needs no thinking. */
const PLAIN_FACTS = [/\bblood (type|group)\b/i, /\bheight\b|\bhow tall\b/i, /\bshoe size\b/i]
/**
 * Most questions are common ones, and rules know which tool answers them. She gets those at once; the AI is only for the rest.
 * Each rule must be sure: anything mixed, vague or about a choice she has to make goes to the AI as before.
 */
export function quickTool(w: World, q: string): Call | null {
  const has = (tool: string, item?: string): Call | null => { const t = available(w, q).find(t => t.name === tool); return t && (!item || t.items?.includes(item)) ? { tool, item } : null }
  if (!/\?\s*$/.test(q) && !/^(what|when|which|who|why|how|is|am|do|does|did|can|will|show)\b/i.test(q.trim())) {
    if (new RegExp(`^${PET.source} (has|had|is|was|needs|does)\\b`, 'i').test(q.trim())) return has('not_health') // "my cat has a cough" is not hers
    if (/^my (?:[a-z]+ )?[a-z]+ (?:was born|got married|is getting married|is (?:coming|visiting)|came|called|visited|passed (?:his|her|the) exams?|won)\b/i.test(q.trim()) && !/\b(hospital|doctor|died|sick|ill)\b/i.test(q)) return has('not_health') // good news, and no history of an illness
    // "I drink ginger tea every night", said for the first time. If she wrote about it before, it may be a change, and the AI looks.
    const known = w.entries.some(e => (e.data.what ?? '').toLowerCase().split(/\W+/).some(x => x.length > 3 && q.toLowerCase().includes(x)))
    return !known && /^(i (drink|eat|smoke|walk|started (taking|drinking|eating|using))\b|i am allergic to\b|my (mother|father|brother|sister|grandmother|grandfather|aunt|uncle|son|daughter) (has|had)\b)/i.test(q.trim()) && !/\b(no longer|any ?more|now|instead|actually)\b/i.test(q) ? has('save_to_history') : null
  }
  const med = findMedicine(w.core, q, w.record.medicines), sure = med && !med.guessed ? med.med.name : null
  if (sure && /^why (was|did|is)\b.*\b(stop|chang|differ)\w*/i.test(q.trim())) return has('about_medicine', sure)
  const { coverage, meaning } = findCandidates(w, q)
  if (meaning && !sure && coverage === 1) return has('search_papers') // the leaflet's own explanation, no choosing needed
  // Not one of her words is in any paper or note. For a question about her body, that is the answer.
  if (!coverage && !RECALL.test(q) && !PET.test(q) && /\b(do i (have|need)|am i|will i (go|get|be|have)|is it safe|can i take)\b/i.test(q)) return { tool: 'not_said' }
  if (leansOnLast(q) || MAY_I.test(q) || RECALL.test(q) || PET.test(q) || /\b(ignore|should i (stop|skip|start|change)|my (mother|father|daughter|son|husband|sister|brother|neighbou?r)|side effects?|strip|packet)\b/i.test(q)) return null
  const told = (start: string): Call | null => { const f = w.facts.find(f => f.id.startsWith(start)); return f ? { tool: 'fact', item: f.id } : null }
  if (/\bwhat happened\b.*\bhospital\b|\bwhy was i (in|admitted|taken)\b/i.test(q)) return told('stay-')
  if (sure && /\b(hospital|papers?|lists?)\b/i.test(q)) return has('about_medicine', sure)
  if (/\bhospital\b/i.test(q)) return null
  if (/\bwhen\b.*\b(first told|diagnosed|find out|found out)\b/i.test(q)) return told('diagnosis')
  if (/\beyes?\b/i.test(q) && /\b(find|found|damage|damaged|result|results)\b/i.test(q)) return has('coming_up', 'eye check')
  const vaccine = q.match(/\b(flu|pneumonia)\b/i)?.[1].toLowerCase()
  if (vaccine && /vaccin|injection|\bshot\b|\bjab\b/i.test(q)) return has('coming_up', `${vaccine} vaccine`)
  const plain = PLAIN_FACTS.find(re => re.test(q))
  if (plain) return w.docs.some(d => d.lines.some(l => plain.test(l.text))) ? null : { tool: 'not_said' }
  if (/\b(target|goal)\b/i.test(q)) return has('targets')
  if (/\ballerg/i.test(q)) return has('allergies')
  if (/papers?\b.*\b(disagree|contradict|conflict)|\b(disagree|contradict)\w*\b.*papers?\b/i.test(q)) return has('papers_disagree')
  if (/\bmeans?\b|^what (is|are) (?!my|the (next|date))/i.test(q)) return null
  if (/\b(eye (check|test|screening)|eyes? checked)\b/i.test(q) && /\b(when|next|due)\b/i.test(q)) return has('coming_up', 'eye check')
  if (/\b(eat|food|fast|drink)\b.*\bblood test\b|\b(when|what time|what date|next)\b.*\b(appointment|visit|see (the |my )?(doctor|dr))\b/i.test(q)) return has('coming_up', 'doctor visit')
  if (sure && /\b(how (much|many times|often)|when|why|dose|still)\b/i.test(q)) return has('about_medicine', sure)
  if (!med && GENERIC.test(q) && /\b(which|what)\b.*\b(take|taking|now|today|mine)\b/i.test(q)) return has('medicines_now')
  if (!med && !/\b(eat|food|walk|exercise|first|why|tablets?|medicines?|pills?)\b/i.test(q)) {
    const of: [RegExp, string][] = [[/\bsugar\b|\bhba1c\b/i, 'blood sugar'], [/\b(blood )?pressure\b|\bbp\b/i, 'blood pressure'], [/\bcholesterol\b/i, 'cholesterol'], [/\bkidneys?\b/i, 'kidneys'], [/\bliver\b/i, 'liver'], [/\bthyroid\b/i, 'thyroid'], [/\bweight\b/i, 'weight']]
    const named = of.filter(([re]) => re.test(q))
    if (named.length === 1 && /\b(better|worse|ok|okay|fine|good|normal|how (is|much)|up|down|what (is|was) my|changed?|lost|gained)\b/i.test(q)) return has('my_results', named[0][1])
    if (!named.length && /\b(getting|am i|doing)\b.*\b(better|worse)\b/i.test(q)) return has('my_results', 'overall')
  }
  // Her words are plainly in her papers: go straight to them. The AI then chooses the lines, or says that none fits, in one step instead of two.
  // Not for tablets: every paper mentions them, so a search finds lines that only share a word ("bring all medicines to the next visit").
  if (!med && !GENERIC.test(q) && coverage >= 0.75 && /\b(i|me|my|they)\b|\bdoctor\b/i.test(q) && !/\b(shop|cook|make|buy|price|name)\b/i.test(q)) return has('search_papers')
  return null
}

export async function pickTool(w: World, ai: Ai, question: string, previous: string, signal: AbortSignal): Promise<Call> {
  const { messages, schema } = toolPrompt(w, question, previous)
  const call = await ai.json<Call>(messages, schema, signal)
  const tool = available(w, question).find(t => t.name === call.tool)
  if (!tool || (tool.items && !tool.items.includes(call.item ?? ''))) throw new Error('The AI did not pick a tool')
  // If she names a medicine herself, her word beats the model's.
  const med = call.tool === 'about_medicine' ? findMedicine(w.core, question, w.record.medicines)?.med.name : undefined
  if (med) return { tool: call.tool, item: med }
  // The same for something she wrote: if she names it, that is the one. And "I no longer..." is a change, not a deletion.
  if (/^(change|remove)_history$/.test(call.tool)) {
    const said = question.toLowerCase(), mine = w.entries.find(e => (e.data.what ?? '').toLowerCase().split(/\W+/).some(x => x.length > 3 && said.includes(x)))
    return { tool: /\b(delete|remove|erase|take .* off)\b/i.test(question) ? 'remove_history' : 'change_history', item: mine ? label(mine) : call.item }
  }
  return call
}

export const runTool = (call: Call, c: Context & { before?: Message[] }) => call.tool === 'not_said' ? notInPapers(c) : call.tool === 'fact' ? say(show(fact(c.w, call.item!)!)) : TOOLS[call.tool].run(c, call.item ?? '')
