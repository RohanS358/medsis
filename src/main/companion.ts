/**
 * What Medsis understands without the AI: greetings, how she feels, tablets taken, numbers she measured, messages to family, opening pages.
 * Rules answer at once and work when the AI does not. What they don't recognise goes on to the AI, which picks a tool (tools.ts).
 */
import type { Contact, Disagreement, DoseSlot, Episode, Message, ReminderSettings, Undo } from '../shared/types.ts'
import { addDays, clock12, daysBetween, human } from '../shared/dates.ts'
import { placeIn } from '../shared/places.ts'
import { FEELINGS } from './care.ts'
import { dark } from './harm.ts'
import { readingAlert, symptomsIn } from './history.ts'
import { minutes, slots, SLOT_TITLE } from './reminders.ts'
import { amount, LONG_AGO, oddDose, SOMEONE_ELSE, tookUsual, whichDoses } from './tablets.ts'
import type { World } from './answer.ts'

export interface Me { name: string; mood: string; settings: ReminderSettings; taken: string[]; contacts: Contact[]; episodes: Episode[]; own: { text: string; date: string; time: string }[] }
export interface Felt { what: string; urgent: boolean; said: string; since: string }
/** Things the backend does straight away. Each can be undone from the conversation. */
export type Act =
  | { do: 'tick'; slot: DoseSlot['id']; taken: boolean } | { do: 'reading'; kind: string; value: string; note?: string } | { do: 'mood'; mood: 'good' | 'okay' | 'bad'; quiet?: boolean }
  | { do: 'tablets'; on: boolean } | { do: 'look'; size?: 'up' | 'down'; theme?: 'light' | 'dark' } | { do: 'over'; id: number }
export type Plan = Omit<Message, 'id' | 'role' | 'care' | 'done'> & { feel?: Felt[]; acts?: Act[]; open?: Message['page']; /** The AI may say this in its own words. What it has to do is in here; the text stands if it can't. */ free?: string }
export type { Undo }

const rule = (text: string, more: Partial<Plan> = {}): Plan => ({ kind: 'rule', text, ...more })
export const isQuestion = (q: string) => /\?\s*$/.test(q) || /^(what|when|why|who|which|where|how|is|are|am|do|does|did|can|could|should|will|was|were|have i|has)\b/i.test(q.trim())
const GONE = /\b(gone|went away|stopped|better now|is better|no more|over now|passed|finished)\b/i
const TABLETS = 'tablets?|pills?|capsules?|medicines?|medications?|meds|doses?'

/** "since Monday", "two days ago", "yesterday": in her own words, or nothing. */
export function sinceIn(q: string): string {
  const m = q.match(/\b(just now|right now|this (?:morning|afternoon|evening)|last night|last week|yesterday|today)\b/i) ?? q.match(/\b((?:\d+|one|two|three|four|five|six|a few|some|a couple of|an?) (?:minutes?|hours?|days?|weeks?) ago)\b/i)
  if (m) return m[1].toLowerCase().replace('right now', 'just now')
  return q.match(/\bsince ((?:last |this |early )?\w+(?: (?:morning|night|evening|week))?)/i)?.[1] ?? q.match(/\bfor ((?:\d+|one|two|three|four|five|six|a few|some|a couple of|an?) (?:minutes?|hours?|days?|weeks?))\b/i)?.[1]?.replace(/$/, ' ago') ?? ''
}
const ASK = 'They greet you. Greet them back, and end by asking how they feel today.', GREET = 'They greet you again today. Greet them back in a few words, and do not ask how they are.'
const feelingTiles = () => FEELINGS.map(f => ({ label: f.label, icon: f.icon, ask: f.ask }))
const FACES = [{ label: 'Good', icon: 'good', ask: 'I feel good' }, { label: 'So-so', icon: 'okay', ask: 'I feel so-so' }, { label: 'Not well', icon: 'bad', ask: "I don't feel well" }]
const passagesOf = (w: World) => w.docs.flatMap(d => d.sections.flatMap(s => s.passages))
const paper = (x: { watch?: { text: string; ref: any } }) => x.watch ? [{ text: `"${x.watch.text}"`, refs: [x.watch.ref], quote: true }] : []

export const DARK_WORDS = 'I am so sorry it hurts this much. You don\'t have to be alone with it. Please call one of these people now, and stay near someone you trust. I have not written this down or told anyone.'
const TOO_MANY = 'Took too many tablets'
const tooManyNow = (w: World, q: string) => amount(w, q) === 'more'
/** Danger first, for the whole message, before anything else is looked at. */
export function danger(w: World, q: string): Plan | null {
  const many = tooManyNow(w, q)
  // Both at once: help for the body comes first, and it still stays between them.
  if (dark(q) && many) return { kind: 'urgent', call: 'ambulance', text: 'Please call the ambulance now, and stay near someone you trust. You don\'t have to be alone with this. I have not written this down or told anyone.' }
  if (dark(q)) return {
    kind: 'urgent', call: 'talk', text: DARK_WORDS,
    quick: w.me.contacts.slice(0, 1).map(c => ({ label: `Ask ${c.name} to call me`, icon: 'people', ask: `Ask ${c.name} to call me` })),
  }
  if (/^(please )?(help me|i need help|i need an? (ambulance|doctor) now|emergency|call (an |the )?ambulance|sos|(help,? )?(i think )?i('?m| am) dying)( now| please)?[!. ]*$/i.test(q.trim())) return { kind: 'urgent', call: 'ambulance', text: w.me.contacts.some(c => c.shares.warnings) ? 'Please call now. I am letting your people know.' : 'Please call now. I have nobody else to tell yet.', feel: [{ what: 'Asked for help', urgent: true, said: q, since: 'just now' }] }
  if (/^(did|was|were|why (did|was)|when (did|was)|what (did|was|happened)|have i ever)\b/i.test(q.trim()) || LONG_AGO.test(q)) return null
  if (/\b(kill|hurt|harm|hang) ?(himself|herself|themselves)\b|\b(he|she) (wants|is going) to die\b/i.test(q)) return { kind: 'urgent', call: 'ambulance', text: 'If this is happening now, please call. Don\'t wait for an answer from me. This can be serious. That is general safety advice, not from your papers.' }
  const signs = symptomsIn(q, w.record.watches, passagesOf(w)).filter(x => x.name !== TOO_MANY), found = many ? [{ name: TOO_MANY, urgent: true }, ...signs] : signs, urgent = found.filter(x => x.urgent)
  if (!urgent.length) return null
  // "The chest pain is gone" closes what is open. If nothing is open it is still a danger sign: "my sight is gone".
  const open = GONE.test(q) && urgent[0].name !== 'Loss of sight' && !/heart (has |is |just )?stop/i.test(q) && w.me.episodes.find(e => !e.over && e.what === urgent[0].name)
  if (open) return rule('I am glad it has stopped. Please still tell a doctor today. It is all on your doctor\'s page.', { acts: [{ do: 'over', id: open.id }] })
  const lines = urgent.flatMap(paper), hers = !isQuestion(q) && !SOMEONE_ELSE.test(q)
  const why = lines.length ? 'This is a warning sign in your papers.' : 'This can be serious. That is general safety advice, not from your papers.'
  return hers ? { kind: 'urgent', call: 'ambulance', text: `Please call now${many ? ', and don\'t take any more tablets' : ''}. ${why} I am doing the rest.`, lines, acts: measured(w, q), feel: found.map(x => ({ what: x.name, urgent: x.urgent, said: q, since: sinceIn(q) })) }
    : { kind: 'urgent', call: 'ambulance', text: `If this is happening now, please call. Don't wait for an answer from me. ${why}`, lines, quick: SOMEONE_ELSE.test(q) ? undefined : [{ label: 'Yes, I feel it now', icon: 'alert', ask: `I have it now: ${urgent[0].name.toLowerCase()}` }] }
}

const PAGES: [RegExp, NonNullable<Message['page']>, string][] = [
  [/summary|for (the|my) doctor to (see|read)/i, 'summary', 'Summary'], [/setting|password|profile|account/i, 'settings', 'Settings'], [/reminder/i, 'reminders', 'Reminders'], [/strip/i, 'strips', 'Old strips'], [/tablet|medicine|pill|\bmeds\b/i, 'medicines', 'My meds'], [/paper|document|report|photo/i, 'papers', 'Papers'],
  [/number|result|chart/i, 'results', 'Numbers'], [/question/i, 'questions', 'My questions'], [/visit|calendar|appointment/i, 'visit', 'Calendar'], [/doctor/i, 'summary', 'Summary'], [/family|people|contact/i, 'family', 'Family'], [/history|about me/i, 'history', 'About me'],
]
export const RELATIONS = 'daughter|son|husband|wife|sister|brother|mother|father|niece|nephew|friend|neighbou?r|chhori|chhora|didi|dai|bahini|bhai|carer|nurse'

const TABLET = new RegExp(`^(${TABLETS}|meds|doses)$`)
/** A question made only of these words is about her own tablets and nothing else. Any other word ("stop", "milk", "mother") leaves it to the AI. */
const PLAIN = /^(what|whats|which|when|whens|time|list|show|tell|give|me|my|mine|are|is|am|i|the|a|all|any|do|have|has|ive|did|need|to|should|supposed|take|taking|taken|took|eat|eating|eaten|had|on|be|for|in|at|of|it|now|today|tonight|currently|daily|regular|every|each|day|next|due|how|many|morning|afternoon|evening|night|already|yet|please)$/
/** "When is my next medicine?", "what tablets do I have to eat?", "have I taken them?": from the doses in her papers, her times and today's ticks. */
function aboutTablets(w: World, q: string): Plan | null {
  const T = `(?:${TABLETS}|meds)`, listOf = w.facts.find(f => f.id === 'meds-now')
  // "What medicine did I stop?" is about the past. "What should I stop?" is not, and goes no further here.
  if (new RegExp(`^(what|which) ${T} (did i stop|(have i|have been|has been|was|were|are|is|i) stopped)( taking)?[?. ]*$`, 'i').test(q)) return listOf?.lines[1] ? { kind: 'chosen', text: '', lines: [listOf.lines[1]] } : rule('Your papers don\'t show a medicine that was stopped.')
  const use = q.match(new RegExp(`^(?:what|which) (?:of my )?${T} (?:is|are|do i (?:take|eat|have)|i (?:take|eat)|should i (?:take|eat)) for (?:my |the )?(?:high )?(blood pressure|pressure|bp|(?:blood )?sugar|diabetes|cholesterol)[?. ]*$`, 'i'))?.[1].toLowerCase()
  if (use) {
    const re = /pressure|bp/.test(use) ? /pressure/i : /sugar|diabetes/.test(use) ? /sugar|diabetes/i : /cholesterol/i, fit = w.record.medicines.filter(m => m.status === 'current' && re.test(m.purpose))
    if (fit.length) return rule('What it is usually for is general knowledge. The dose is from your papers.', { lines: fit.flatMap(m => w.facts.find(f => f.id === 'med-' + m.name)?.lines.slice(0, 1) ?? []) })
    return { kind: 'unknown', ask: q, text: 'I can\'t tell from your papers which one is for that, so I won\'t guess. Your doctor or pharmacist can tell you.' }
  }
  const words = q.toLowerCase().replace(/['’]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean), has = (re: RegExp) => words.some(x => re.test(x))
  const current = w.record.medicines.filter(m => m.status === 'current'), named = current.find(m => words.includes(m.name.toLowerCase()))
  if (!(named || has(TABLET)) || !words.every(x => TABLET.test(x) || PLAIN.test(x) || x === named?.name.toLowerCase())) return null
  if (/^(do i (have|need) to|should i)\b/i.test(q)) return null // whether to take them at all is not for a rule
  const past = /\b(have i|did i)\b/i.test(q) || has(/^(taken|took|eaten|had|ive)$/), ticks = past && (/^(have i|did i)\b/i.test(q) || (/\b(have i|did i)\b/i.test(q) && has(/^(today|already|yet)$/))), next = has(/^next$/), times = has(/^(when|whens|time)$/)
  const part = (['morning', 'afternoon', 'evening', 'night'] as const).filter(p => has(new RegExp(`^${p}$`)) || (has(/^tonight$/) && (p === 'evening' || p === 'night')))
  const whole = has(/^(what|whats|which|list|show|tell|give|how)$/) || /\bdo i have\b/i.test(q) || words.every(x => TABLET.test(x) || /^(my|the|all)$/.test(x))
  if (past && !ticks) return null // "I've taken my tablets", or something from long ago
  if (named ? !(ticks || next) : !(ticks || next || times || whole)) return null
  if (!current.length) return { kind: 'unknown', text: 'None of your papers lists a medicine yet.' }

  const { slots: all, unclear } = slots(w.record, w.me.settings), clock = w.now.slice(11), listed = w.facts.find(f => f.id === 'meds-now')!
  const mine = all.map(s => ({ ...s, medicines: s.medicines.filter(x => !named || x.startsWith(named.name + ' ')) })).filter(s => s.medicines.length)
  const line = (s: DoseSlot, more = '') => ({ text: `${clock12(s.time)}: ${s.medicines.join(' and ')}${more}`, refs: s.medicines.flatMap(x => w.facts.find(f => f.id === 'med-' + current.find(m => x.startsWith(m.name + ' '))?.name)?.lines[0].refs ?? []) })
  // A dose her papers give no clear time for is said, not left out.
  const rest = unclear.filter(x => !named || x.startsWith(named.name + ' ')).map(x => ({ text: `No clear time in your papers: ${x}`, refs: listed.lines[0].refs }))
  const list = (): Plan => ({ kind: 'chosen', text: '', lines: listed.lines.slice(0, listed.keep) })
  if (!mine.length) return ticks || next || times || part.length ? rule('Your papers give no clear time for this, so I can\'t say when. Here is what they say.', { lines: list().lines }) : list()

  if (ticks) {
    const shown = part.length ? mine.filter(s => part.includes(s.part)) : mine
    if (has(/^(every|each)$/) || !shown.length) return null
    return rule('This is what is ticked today. If you are not sure about one, don\'t take it again: ask your pharmacist first.', { lines: [...shown.map(s => line(s, w.me.taken.includes(s.id) ? ', ticked' : s.time > clock ? ', not ticked, still to come' : ', not ticked')), ...rest], page: 'reminders' })
  }
  if (next) {
    // One from more than an hour ago is not "next": taking it late could mean a double dose.
    const left = open(w).filter(s => mine.some(x => x.id === s.id)), from = left.length ? left : mine, first = mine.filter(s => s.time === from[0].time)
    const when = !left.length ? 'Your next one is tomorrow.' : first[0].time <= clock ? 'It is time for this one now.' : minutes(first[0].time) - minutes(clock) <= 60 ? 'Your next one is soon.' : 'Your next one is later today.'
    return rule(when, { lines: [...first.map(s => line(s)), ...rest], page: 'reminders' })
  }
  if (part.length) {
    const then = mine.filter(s => part.includes(s.part)), said = has(/^tonight$/) ? 'tonight' : part.map(p => p === 'night' ? 'at night' : `in the ${p}`).join(' or ')
    return rule(then.length ? `These are for ${said.replace(/^at /, 'the ').replace(/^in /, '')}.` : `You have no tablets ${said}.`, { lines: [...then.map(s => line(s)), ...rest], page: 'reminders' })
  }
  return times ? rule('These are your times. You can change them.', { lines: [...mine.map(s => line(s)), ...rest], page: 'reminders' }) : list()
}

type Reading = { kind: string; value: string; note?: string }
function numbersIn(q: string): Reading[] {
  const out: Reading[] = [], bp = q.match(/\b(\d{2,3})\s*(?:\/|over|by)\s*(\d{2,3})\b/i), end = '(?![\\d.]*\\d)', not = '(?! ?(times|days|spoons?|cups?|teaspoons?|grams?|g\\b|kg|%|percent|rupees?|years?|hours?))'
  if (bp && Number(bp[1]) >= 50 && Number(bp[1]) <= 280 && Number(bp[2]) >= 25 && Number(bp[2]) < Number(bp[1]) && (/pressure|\bbp\b|measured|machine|\bit (was|is|says|said)\b/i.test(q) || /^\d+\s*\S+\s*\d+\W*$/.test(q))) out.push({ kind: 'Blood pressure', value: `${bp[1]}/${bp[2]}` })
  const rest = bp ? q.replace(bp[0], '') : q, unit = /mmol/i.test(q) ? 'mmol/L' : /\bmg/i.test(q) ? 'mg/dL' : ''
  const sugar = rest.match(new RegExp(`\\b(?:sugar|glucose)\\b[^\\d]{0,30}(\\d{1,3}(?:\\.\\d+)?)${end}${not}`, 'i')), weight = rest.match(/\b(?:weigh|weight)\b[^\d]{0,20}(\d{2,3}(?:\.\d+)?)\b/i)
  if (sugar && !/tea|coffee|spoon|drink|eat|price|rupee|\brs\b/i.test(q)) out.push({ kind: 'Blood sugar', value: sugar[1], ...(unit ? { note: unit } : {}) })
  if (weight) out.push({ kind: 'Weight', value: weight[1] })
  return out
}
/** What she measured now, to be kept. "My sugar is 45, what should I do?" is a number too; "126, is that ok?" is left for an answer. */
function measured(w: World, q: string): (Extract<Act, { do: 'reading' }>)[] {
  if (SOMEONE_ELSE.test(q) || LONG_AGO.test(q) || /\b(should be|target|goal)\b/i.test(q) || (isQuestion(q) && !/^(my|i|today|this morning|just)\b/i.test(q))) return []
  return numbersIn(q).filter(n => !isQuestion(q) || readingAlert({ ...n }, w.record, w.docs)).map(n => ({ do: 'reading', ...n }))
}

const missed = (day: string): Plan => rule('That\'s all right. Don\'t take double. The pharmacist can tell you what to do now.', { call: 'family', ask: `I missed a dose on ${human(day)}. What should I do when that happens?` })

const PAPER = /\b(hospital|discharge|papers?|lists?|records?|documents?|reports?|letters?|summary)\b/i, DIFFER = /\b(differ\w*|disagree\w*|contradict\w*|conflict\w*|(don'?t|not|doesn'?t) (match|agree)|which (one|paper|dose|is right|should)|trust|believe|right (one|paper|dose)|(is|are) .*\b(right|wrong|correct)|or (the )?(clinic|hospital))\b/i
/** Why one paper says something else about a medicine, and which to go by: worked out already, so the answer is never left to the AI. */
function aboutClash(w: World, q: string): Plan | null {
  const mgs = (d: Disagreement) => [d.a.text, d.b.text].map(t => t.match(/[\d.]+(?= mg)/)?.[0]).filter(x => !!x).map(x => new RegExp(`\\b${x}\\b`).test(q)), words = q.split(/[^A-Za-z]+/).filter(x => x.length > 4)
  const all = w.record.disagreements, about = all.filter(d => words.some(x => x.toLowerCase() === d.medicine.toLowerCase() || w.core.closest(x, w.record.medicines.map(m => m.name)) === d.medicine)), other = w.record.medicines.some(m => new RegExp(`\\b${m.name}\\b`, 'i').test(q))
  const fit = about.length ? about.filter(d => PAPER.test(q) || DIFFER.test(q) || mgs(d).filter(Boolean).length > 1) : other ? [] : all.filter(d => PAPER.test(q) && (DIFFER.test(q) || mgs(d).some(Boolean)))
  return fit.length ? { kind: 'chosen', text: '', lines: fit.flatMap(d => [...w.facts.find(f => f.id === 'med-' + d.medicine)?.lines.slice(0, 1) ?? [], ...w.facts.find(f => f.id === 'conflict-' + d.id)?.lines ?? []]), page: 'clash' } : null
}

/** One thing she said. Null when no rule is sure, so the AI gets its turn. */
export function understand(w: World, said: string): Plan | null {
  const q = said.trim(), me = w.me, asks = isQuestion(q), hour = Number(w.now.slice(11, 13)), day = w.now.slice(0, 10)
  const hello = hour < 5 ? 'Hello' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'

  // ---- being a friend
  if (/^(hi+|hello|hey+|hiya|namaste|namaskar|good (morning|afternoon|evening))( (there|medsis|again|friend))?[!., ]*$/i.test(q)) return me.mood ? rule(`${hello}, ${me.name}. ${ahead(w)}`, { free: GREET }) : rule(`${hello}, ${me.name}. How are you feeling today?`, { quick: FACES, free: ASK })
  if (/^((hi|hello|hey|and)[, ]+)?how are you( doing| today)*[?!. ]*$/i.test(q)) return rule(`I am here and well, thank you. How are you, ${me.name}?`, { quick: FACES, free: ASK })
  if (/^(ok(ay)?[, ]+)?(thanks?( you)?|dhanyabad|dhanyabaad)( (so|very) much| a lot| medsis)*[!. ]*$/i.test(q)) return rule('Always. I am here if you need me.', { free: 'They thank you. Answer warmly.' })
  if (/^(bye|good ?bye|good ?night|see you)( medsis)?[!. ]*$/i.test(q)) return rule(`Rest well, ${me.name}. ${ahead(w)}`, { free: 'They say goodbye. Say goodbye warmly, and ask nothing.' })
  if (/^(ok(ay)?|yes|no|fine|alright|sure)[!. ]*$/i.test(q)) return rule('All right. Tell me anything, whenever you like.')
  if (/^(help|who are you|what (can|do) you do|what can i (say|ask|do)( here)?|how does this work)[?!. ]*$/i.test(q)) return rule('Just talk to me. For example:', { quick: [{ label: 'I feel dizzy', icon: 'dizzy', ask: 'I feel dizzy' }, { label: 'I took my tablets', icon: 'pill', ask: 'I took my tablets' }, { label: 'What is next today?', icon: 'calendar', ask: 'What is next today?' }, { label: 'Is my sugar better?', icon: 'chart', ask: 'Is my sugar getting better?' }] })

  // ---- how she is
  if (/^(today )?(i'?m |i am |i feel |i'?m feeling |i am feeling |feeling )(not |un)(so |very |too |feeling )*(good|well|great|ok|okay)\b.{0,12}$|^i (don'?t|do not) feel (so |very |too )?(good|well|great|ok|okay)\b.{0,12}$|^(i'?m |i am |i feel |i'?m feeling )(very |really |so )?(bad|sick|ill|terrible|awful)( today| now)?[!. ]*$/i.test(q)) return rule('I am sorry. What is wrong?', { acts: [{ do: 'mood', mood: 'bad', quiet: true }], quick: feelingTiles() })
  if (/^(today )?(i'?m |i am |i feel |i'?m feeling |i am feeling |feeling )(so-?so|okay|ok|all ?right)( today| now)?[!. ]*$/i.test(q)) return rule('Thank you for telling me. Is something bothering you? You can just say it.', { acts: [{ do: 'mood', mood: 'okay' }] })
  if (/^(today )?(i'?m |i am |i feel |i'?m feeling |i am feeling |feeling )(very |really |so |much |quite )?(good|well|great|fine|better|happy|wonderful)( today| now)?[!. ]*$/i.test(q)) return rule(`That makes me happy. ${ahead(w)}`, { acts: [{ do: 'mood', mood: 'good' }] })
  if (!asks && /\b(i'?m|i am|i feel|feeling)\b.{0,16}\b(lonely|alone|sad|worried|scared|afraid|anxious|depressed|stressed|upset|unhappy)\b(?!.*\b(about|that|because)\b.*\b(tablet|sugar|pressure|medicine|test|result))/i.test(q)) {
    const c = me.contacts[0]
    return rule(`I am sorry today feels heavy.${c ? ' Would a familiar voice help?' : ' I am here, and you can tell me more.'}`, { acts: [{ do: 'mood', mood: 'bad', quiet: true }], ...(c ? { call: 'family', quick: [{ label: `Ask ${c.name} to call me`, icon: 'people', ask: `Ask ${c.name} to call me` }] } : {}) })
  }

  // ---- questions about her tablets
  const about = aboutTablets(w, q)
  if (about) return about
  if (asks && /\b(what if|what (should|do|can) i do|what happens)\b/i.test(q) && /\b(miss|missed|forget|forgot|skipped)\b/i.test(q) && new RegExp(`\\b(${TABLETS})\\b`, 'i').test(q)) return missed(day)

  // ---- what her doctors asked of her
  if (/\b(doctors?|clinic|dr)\b/i.test(q) && /\b(ask(ed)?|tell|told|say|said|want(s|ed)?|recommend(ed|s)?|advi[sc]ed?|suggest(ed|s)?)\b.{0,12}\bme\b.{0,8}\b(to )?do\b|\b(advice|recommendations?|instructions?)\b/i.test(q) && !/\b(diet|food|eat|walk|sugar|salt)\b/i.test(q) && w.advice.length) {
    const open = w.advice.filter(a => !a.done)
    return { kind: 'chosen', text: open.length ? 'This is what your doctors asked, in their own words.' : 'Everything your doctors asked for is done.', lines: open.map(a => ({ text: `"${a.text}"`, quote: true, refs: a.refs.slice(0, 1) })), page: 'summary' }
  }

  // ---- her day
  if (/\bwhat('?s| is| should i do| do i have( to do)?| do i do)\b.{0,12}\b(next|today|now)\b(?!.*(visit|appointment|tablet|medicine|pill|eye|check|test))|^my day[?. ]*$/i.test(q)) return today(w)

  // ---- tablets
  const med = w.record.medicines.map(m => m.name).join('|'), tablets = new RegExp(`\\b(${TABLETS}${med && '|' + med})\\b`, 'i')
  const odd = oddDose(w, q)
  if (odd) return odd
  const clash = aboutClash(w, q)
  if (clash) return clash
  if (!asks && tablets.test(q) && !/\b(yesterday|last night|last week)\b/i.test(q)) {
    if (/\b(forgot|missed|didn'?t take|did not take|haven'?t taken|have not taken|skipped|should have taken|took (none|no)|(don'?t|do not|can'?t|cannot) (remember|recall|know)|not sure)\b/i.test(q)) return missed(day)
    if (tookUsual(w, q)) {
      const which = whichDoses(w, q)
      return which.length ? rule('Well done.', { acts: which.map(slot => ({ do: 'tick', slot, taken: true })) }) : rule('I have nothing waiting to be ticked right now. You can look at the times here.', { page: 'reminders' })
    }
    if (/\b(running (out|low)|ran out|run out|almost (finished|gone|out)|nearly (finished|gone|out)|(no|few|only \w+) (\w+ )?(tablets?|pills?|\w+) left)\b/i.test(q)) {
      const name = w.record.medicines.find(m => m.status === 'current' && new RegExp(`\\b${m.name}\\b`, 'i').test(q))?.name.toLowerCase() ?? 'tablets', r = { text: `Get more ${name}`, date: addDays(day, 1), time: '10:00' }
      return { kind: 'action', text: 'Shall I remind you to get more?', action: { do: 'reminder', reminder: r, state: 'waiting', entries: [], before: '', after: [`${r.text}, tomorrow at ${clock12(r.time)}`] } }
    }
    const off = /\b(stop|don'?t|turn off|no more)\b.{0,20}\bremind|\bremind\w*\b.{0,30}\boff\b/i.test(q)
    if (off || (/\bremind|\balarm|\balert/i.test(q) && !/\b(ask|tell|buy|get|call|collect|pharmac)/i.test(q))) return rule(off ? 'All right, I will stay quiet about tablets.' : `I will. ${slots(w.record, me.settings).slots.map(s => clock12(s.time)).join(', ')}. You can change the times.`, { acts: [{ do: 'tablets', on: !off }], page: 'reminders' })
  }

  // ---- numbers she measured
  const numbers = measured(w, q)
  if (numbers.length) return rule(numbers[0].kind === 'Weight' ? 'Thank you.' : 'Thank you for measuring.', { acts: numbers })
  // "Is 45 too low for sugar?" is answered, but not kept as hers.
  if (asks) for (const n of numbersIn(q)) { const a = readingAlert({ ...n }, w.record, w.docs); if (a?.level === 'urgent') return { kind: 'urgent', call: 'ambulance', text: a.body, lines: a.refs.length ? [{ text: 'I compared it with these papers.', refs: a.refs }] : [] } }

  // ---- her people
  const who = (t: string) => me.contacts.find(c => new RegExp(`\\b${c.name.replace(/[^\p{L}\p{N} ]/gu, '')}\\b`, 'iu').test(t) || (c.relation && new RegExp(`\\b${c.relation.replace(/[^\p{L}\p{N} ]/gu, '')}\\b`, 'iu').test(t)))
  const tell = q.match(new RegExp(`^(?:please |can you |could you |will you )*(tell|let|ask|message|inform|text)\\s+(?:my )?(${[...me.contacts.map(c => c.name.replace(/[^\p{L}\p{N} ]/gu, '')), 'family', RELATIONS].join('|')})\\b\\s*(.*)$`, 'iu'))
  if (tell) {
    const c = who(tell[2]) ?? (/family/i.test(tell[2]) ? me.contacts[0] : undefined), rest = tell[3].replace(/^(know )?(that )?/i, '').replace(/[?. ]+$/, '')
    if (!c) return rule('I don\'t know how to reach them yet. Tell me, for example: "My daughter Asha\'s number is 9800000000".', { page: 'family' })
    const text = /^ask$/i.test(tell[1]) ? `Please ${rest.replace(/^(to|if)\s+/i, '')}` : rest
    if (!rest) return rule(`What shall I tell ${c.name}?`)
    const words = text.charAt(0).toUpperCase() + text.slice(1)
    return { kind: 'action', text: `Shall I send this to ${c.name}?`, action: { do: 'note', note: { to: c.id, text: words }, state: 'waiting', entries: [], before: '', after: [`"${words}"`] } }
  }
  const phone = q.match(/\+?\d[\d -]{6,16}\d/)?.[0], relation = q.match(new RegExp(`\\b(${RELATIONS})\\b`, 'i'))?.[1]
  if (phone && !asks && (relation || /number|phone/i.test(q)) && !/pressure|sugar/i.test(q)) {
    const name = q.replace(phone, '').match(/\b(?!My\b|Her\b|His\b|The\b|I\b|Number\b|Phone\b|Please\b|Add\b|Save\b|Is\b|Call\b)([A-Z]\p{L}+)(?:'s)?/u)?.[1]?.replace(/'s$/, '') ?? (relation ? relation.charAt(0).toUpperCase() + relation.slice(1) : '')
    if (name) return { kind: 'action', text: 'Shall I add them to your people?', action: { do: 'contact', contact: { name, relation: relation ? relation.charAt(0).toUpperCase() + relation.slice(1).toLowerCase() : '', phone: phone.trim() }, state: 'waiting', entries: [], before: '', after: [`${name}${relation ? `, your ${relation.toLowerCase()}` : ''}: ${phone.trim()}`] } }
  }
  if (/^(please |i want to |can you |can i )*(call|phone|ring|talk to|speak to)\b/i.test(q) && (who(q) || new RegExp(`\\b(family|${RELATIONS})\\b`, 'i').test(q))) return rule(me.contacts.length ? 'Here is the number.' : 'I don\'t have a number yet.', { call: 'family' })

  // ---- the app itself
  if (/\b(bigger|larger|too small|increase)\b.{0,20}\b(letters?|text|words?|font|writing)\b|\b(letters?|text|words?|font|writing)\b.{0,20}\b(bigger|larger|too small)\b/i.test(q)) return rule('Is this better?', { acts: [{ do: 'look', size: 'up' }] })
  if (/\bsmaller\b.{0,20}\b(letters?|text|font|writing)\b|\b(letters?|text|font|writing)\b.{0,20}\b(smaller|too big)\b/i.test(q)) return rule('Is this better?', { acts: [{ do: 'look', size: 'down' }] })
  if (/\b(dark|night) mode\b|\btoo bright\b/i.test(q)) return rule('Softer now.', { acts: [{ do: 'look', theme: 'dark' }] })
  if (/\blight mode\b|\btoo dark to read\b/i.test(q)) return rule('Brighter now.', { acts: [{ do: 'look', theme: 'light' }] })
  if (/^(please |can you )*(open|go to|take me to|show me the page|change my|add a (photo|paper))\b/i.test(q)) { const p = PAGES.find(([re]) => re.test(q)); if (p) return rule(`Here is ${p[2]}.`, { page: p[1], open: p[1] }) }

  // ---- something hurts
  if (asks || SOMEONE_ELSE.test(q) || LONG_AGO.test(q) || /\b(remind|ask|tell) /i.test(q) || (/\b(take|drink|use|took|bought)\b/i.test(q) && /syrup|tablet|tea\b|medicine|juice|balm|oil/i.test(q))) return null
  const found = symptomsIn(q, w.record.watches, passagesOf(w))
  if (!found.length) return null
  if (GONE.test(q)) { const e = me.episodes.find(e => !e.over && e.what === found[0].name); return e ? rule('So glad to hear it.', { acts: [{ do: 'over', id: e.id }] }) : null }
  const plan = unwell(q, found[0].name, found.flatMap(paper), found.map(x => x.name)), also = alsoAsk(q)
  return also ? { ...plan, text: `${plan.text} ${also.text} That is general safety advice, not from your papers.`, quick: also.quick } : plan
}

const now = (label: string, icon: string, what: string) => ({ label, icon, ask: `I have it now: ${what}` })
/** Some places can be part of something serious elsewhere. Medsis asks for the sign itself; it never says what the pain is. */
function alsoAsk(q: string): { text: string; quick: NonNullable<Plan['quick']> } | null {
  const p = placeIn(q)
  if (!p) return null
  if (p.how === 'numbness' && /arm|hand|leg|face|foot|thigh/.test(p.part)) return { text: 'If it came suddenly, or one side of your face or body is weak, tap here now.', quick: [now('One side is weak', 'alert', 'weakness on one side or slurred speech')] }
  if (p.how === 'pain' && (/jaw|upper back|upper belly/.test(p.part) || (p.side === 'left' && /arm|shoulder/.test(p.part)))) return { text: 'If your chest also hurts, or it is hard to breathe, tap here now.', quick: [now('My chest too', 'heart', 'chest pain'), now('Hard to breathe', 'wind', 'trouble breathing')] }
  return null
}

/** Not a danger sign, but never waved away: written down, shown to the doctor, and asked about again. */
export const unwell = (said: string, what: string, lines: Plan['lines'] = [], all = [what]): Plan => rule(lines.length ? 'I am sorry. I can\'t tell you why, but your papers mention it.' : 'I am sorry. I can\'t tell you why, but I will make sure your doctor hears about it.', { lines, feel: all.map(x => ({ what: x, urgent: false, said, since: sinceIn(said) })) })

function open(w: World) { const now = minutes(w.now.slice(11)); return slots(w.record, w.me.settings).slots.filter(s => !w.me.taken.includes(s.id) && now - minutes(s.time) <= 60) }
/** The one next thing, in a sentence. */
function ahead(w: World): string {
  const next = open(w)[0]
  if (next) return `Next: ${SLOT_TITLE[next.id].replace(/^./, c => c.toLowerCase())} at ${clock12(next.time)}.`
  return w.record.medicines.some(m => m.status === 'current') ? 'Nothing more to do today.' : 'Nothing to do right now.'
}
function today(w: World): Plan {
  const day = w.now.slice(0, 10), visit = w.record.upcoming.find(u => u.id === 'visit'), left = visit ? daysBetween(day, visit.date) : -1
  const lines = [
    ...open(w).map(s => ({ text: `${clock12(s.time)}: ${s.medicines.join(' and ')}`, refs: [] })),
    ...w.me.own.filter(o => (o.date === 'daily' || o.date === day) && o.time > w.now.slice(11)).map(o => ({ text: `${clock12(o.time)}: ${o.text}`, refs: [] })),
    ...(visit && left >= 0 && left <= 60 ? [{ text: left === 0 ? `Your visit is today. ${visit.note}` : `Your visit is in ${left} day${left === 1 ? '' : 's'}, on ${human(visit.date)}.`, refs: [visit.ref] }] : []),
  ]
  return rule(lines.length ? 'Here is what is coming.' : 'Nothing at all. The day is yours.', lines.length ? { lines } : {})
}
