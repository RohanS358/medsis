/** What she says she took, held against her papers before anything is ticked: her usual tablets, more than that, or one that is no longer hers. Rules only. */
import type { DoseSlot, Medicine } from '../shared/types.ts'
import { daysBetween } from '../shared/dates.ts'
import type { World } from './answer.ts'
import type { Plan } from './companion.ts'
import { CARRIED, plain, tooMany } from './harm.ts'
import { dose, PURPOSE } from './record.ts'
import { minutes, slots } from './reminders.ts'

const TABLETS = '(?:tablets?|pills?|capsules?|medicines?|medications?|meds|doses?)'
/** Someone else's trouble must never be written down as hers. */
export const SOMEONE_ELSE = /\bmy (mother|father|mum|mom|dad|brother|sister|son|daughter|husband|wife|grand\w+|aunt|uncle|cousin|friend|neighbou?r|aama|ama|buwa|baba|dai|didi|bhai|bahini|cat|dog|cow|goat|hen|chicken|buffalo|parrot)('?s)?\b(?! (is|are) (not )?(home|here|away))/i
export const LONG_AGO = /\b(in|last|since) (january|february|march|april|may|june|july|august|september|october|november|december|year|month)\b|\b(months?|years?) ago\b|\bin (19|20)\d\d\b/i
/** What she always does, which is not a dose taken now. "Like every day" and "my daily tablets" are. */
const DAILY = /\b(?:times|once|twice) daily\b|\b(?:a|per|each) (?:day|week)\b|(?<!\b(?:as|like) )\b(?:every (?:day|week|morning|evening|night)|always|usually|normally)\b/i
const I_TOOK = /\bi(?:'ve| have)?(?: (?:just|already|also|only|accidentally|now))* (?:took|taken|swallowed|had|ate|eaten)\b/i
/** She swallowed something. "I should have taken it" and "I was taken ill" are not that. */
const TAKEN = new RegExp(`(?<!\\b(?:should|could|would|must|might|may|to|was|were|been|being|be)(?: have| has| get)? )\\b(?:took|taken|swallowed|popped|gulped|downed|consumed)\\b(?! (?:ill|sick|no|none|out|off|care|place|away|from)\\b)|\\b(?:had|ate|eaten)(?: [\\w'-]+){0,4} (?:${TABLETS}|${Object.keys(PURPOSE).join('|')})\\b(?! (?:left|delivered|to)\\b)`, 'i')
/** Common tablets that are in nobody's record until she says so. */
const OTHER = new RegExp(`\\b(${Object.keys(PURPOSE).join('|')}|paracetamol|cetamol|ibuprofen|brufen|aspirin|panadol|vitamins?|iron|calcium|zinc|herbal|ayurvedic|homeopathic|sleeping|pain|painkillers?|antibiotics?|cough|cold|allergy|worm|gas|antacid)\\b`, 'gi')

/** Her sentence with misspelt medicine names put right, and the ones it names. */
function namedIn(w: World, q: string): { q: string; meds: Medicine[] } {
  const all = w.record.medicines, names = all.map(m => m.name), said = q.replace(/[A-Za-z]{5,}/g, x => names.find(n => n.toLowerCase() === x.toLowerCase()) ?? w.core.closest(x, names) ?? x)
  const meds = all.filter(m => new RegExp(`\\b${m.name}\\b`, 'i').test(said)), use = said.match(new RegExp(`\\b(pressure|bp|sugar|diabetes|cholesterol) ${TABLETS}`, 'i'))?.[1].toLowerCase()
  if (!meds.length && use) meds.push(...all.filter(m => m.status === 'current' && new RegExp(use === 'bp' ? 'pressure' : use === 'diabetes' ? 'sugar' : use, 'i').test(m.purpose)))
  return { q: said, meds }
}
const has = (s: DoseSlot, meds: Medicine[]) => !meds.length || s.medicines.some(x => meds.some(m => x.startsWith(m.name + ' ')))

const PARTS: [DoseSlot['part'], RegExp][] = [['morning', /\b(morning|breakfast)/i], ['afternoon', /\b(afternoon|midday|noon|lunch)/i], ['evening', /\b(evening|dinner|supper)/i], ['night', /\b(night|bed)/i]]
/** Which of today's doses she means. `again`: also those that are ticked already. */
export function whichDoses(w: World, said: string, again = false): DoseSlot['id'][] {
  const { q, meds } = namedIn(w, said), now = minutes(w.now.slice(11)), pool = slots(w.record, w.me.settings).slots.filter(s => has(s, meds.filter(m => m.status === 'current')))
  const parts = PARTS.filter(([, r]) => r.test(q)).map(([p]) => p), due = pool.filter(s => minutes(s.time) <= now + 60)
  const then = pool.filter(s => parts.includes(s.part)), one = parts.length === 1 && !/\b(tablets|pills|medicines|meds|all|both|two)\b/i.test(q) && then.find(s => s.id === parts[0])
  if (one) return [one.id]
  if (then.length) return then.map(s => s.id)
  if (/\b(all|both|twice)\b/i.test(q)) return due.map(s => s.id)
  // The one whose time came last, and is not ticked. "Tablets" at half past eight can mean both the morning ones and the ones with breakfast, so all from the last hour count.
  const open = due.filter(s => again || !w.me.taken.includes(s.id)), last = open.at(-1)
  return last ? open.filter(s => minutes(last.time) - minutes(s.time) <= 60).map(s => s.id) : []
}

const COUNT: { [word: string]: number } = { a: 1, one: 1, both: 2, two: 2, 'a couple of': 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twice: 2, second: 2, thrice: 3, third: 3, 'two times': 2, 'three times': 3, 'one and a half': 1.5 }
const count = (s: string) => COUNT[s.toLowerCase()] ?? Number.parseFloat(s)
/** How much she took: more than she should for certain, the usual, or it can't be told from the words. */
export function amount(w: World, said: string): 'more' | 'ask' | 'mistake' | 'usual' {
  const { q: q0, meds } = namedIn(w, said), q = plain(q0), sure = tooMany(said) || tooMany(q0), day = slots(w.record, w.me.settings).slots, now = minutes(w.now.slice(11))
  if ((SOMEONE_ELSE.test(q) && !I_TOOK.test(q)) || !TAKEN.test(q) || (!meds.length && !new RegExp(`\\b${TABLETS}\\b`, 'i').test(q))) return sure ? 'more' : 'usual'
  const mine = day.filter(s => has(s, meds)), due = mine.filter(s => minutes(s.time) <= now + 60), tablets = (x: DoseSlot[]) => x.reduce((n, s) => n + s.medicines.filter(m => !meds.length || meds.some(y => m.startsWith(y.name + ' '))).length, 0)
  // The wrong time, the wrong strip, or not the whole of it.
  const early = new RegExp(`\\b(evening|night|bedtime|afternoon)('s)? ${TABLETS}\\b.*\\b(this morning|in the morning)\\b|\\bmorning('s)? ${TABLETS}\\b.*\\b(tonight|this evening|in the evening|at night)\\b`, 'i')
  if (meds.length && mine.length > 1 && /\bmorning\b.*\b(evening|night)\b/i.test(q) && !/\b(mistake|twice|two|2|double)\b/i.test(q)) return due.length > 1 ? 'usual' : 'ask' // one in the morning and another in the evening
  if (/\b(mistake\w*|accident\w*|wrong|instead|half|(someone|somebody) else)\b/i.test(q) || new RegExp(`\\b(old|expired|left ?over) ${TABLETS}\\b`, 'i').test(q) || early.test(q) || /\btoo (early|soon)\b/i.test(q)) return sure ? 'more' : 'mistake'
  // "Metformin twice", when her papers say twice a day, is right in the evening and too early in the morning.
  const own = "\\b(?:took|taken|swallowed|had|ate|eaten)\\b(?: (?!(?:and|but|then|so|because)\\b)[\\w'-]+){0,8}? " // in the same breath: "and drank tea twice" is not a dose
  const often = q.match(new RegExp(`${own}(twice|thrice|(?:two|three|[2-9]) times)\\b|\\b(twice|thrice) (?:took|taken|had)\\b`, 'i'))?.slice(1).filter(Boolean) ?? q.match(new RegExp(`${own}(second|third)\\b (?=(?:[\\w']+ ){0,2}(?:one\\b|${TABLETS}|${meds.map(m => m.name).join('|') || 'none'}))`, 'i'))?.slice(1)
  if (often) {
    if (DAILY.test(q)) return 'usual'
    if (tooMany(q.replace(often[0], ' '))) return 'more'
    const n = count(often[0]), both = /\bmorning\b.*\b(evening|night)\b/i.test(q)
    if (meds.length || /second|third/i.test(often[0])) return n <= due.length ? 'usual' : meds.length && n > mine.length ? 'more' : 'ask'
    return both && due.length > 1 ? 'usual' : /\btoday\b/i.test(q) && due.length > 1 ? 'ask' : 'more'
  }
  if (sure) return 'more'
  if (/\b(?:took|taken|swallowed|had)\b(?: (?!(?:and|but|then|so)\b)[\w'’-]+){0,8} (?:again|another|one more|once more|repeated)\b/i.test(q)) return whichDoses(w, q, true).some(id => w.me.taken.includes(id)) ? 'more' : 'ask'
  const mg = Number(q.match(/(\d+(?:\.\d+)?) ?mg\b/i)?.[1] ?? 0), number = q.replace(/\d+(?:\.\d+)? ?mg\b/gi, '').match(new RegExp(`\\b(both|two|three|four|five|six|seven|eight|nine|ten|a couple of|one and a half|\\d+(?:\\.\\d+)?)\\b(?! ?(?:am|pm|o'clock|hours?|minutes?|days?|weeks?|times|%|/))(?: [\\w'’-]+){0,3} (?:${[TABLETS, ...meds.map(m => m.name)].join('|')})\\b`, 'i')), n = number ? count(number[1]) : 1
  if (n > 1) {
    if (/\bdoses\b/i.test(number![0])) return 'ask'
    if (meds.length === 1) return mg && n * mg === meds[0].mg ? 'usual' : 'ask'
    if (meds.length) return n <= meds.length ? 'usual' : 'ask'
    return n <= tablets(due) || (/\b(my|all|both)\b/i.test(q) && n <= tablets(day)) ? 'usual' : n > 4 && n > tablets(day) && day.length ? 'more' : 'ask'
  }
  if (/\b(many|several|a few|lots?)\b(?: \w+){0,2} (tablets|pills|capsules)\b/i.test(q) || /\ball\b.*\b(at once|together|in one go|at the same time|at one time|in one sitting)\b/i.test(q) || /\b(swallowed|gulped|downed|consumed)( down)?( them)? all\b|\b(all|whole|rest|entire)\b.*\b(strip|packet|pack|blister|box|bottle|sheet)\b/i.test(q)) return 'ask'
  return 'usual'
}

const TAKING = '(?:took|taken|taking|take|swallowed|had|ate|eaten|on|started|using|used|use)', LEFT = '(?:but|then|because|instead|not|since|after|before|stopped|threw|thrown|returned|gave|put|found|bought|left|without|about|until|remind\\w*|off)'
/** Whether she says she takes this one, and not that she stopped, found or returned it. */
const takes = (q: string, name: string) => new RegExp(`\\b${TAKING}(?:[ ,]+(?!${LEFT}\\b)[\\w'’.-]+){0,8}?[ ,]+${name}\\b|\\b${name}\\b[^.;!?]{0,20}\\bi(?:'ve| have)? (?:just |already |still )?(?:took|taken|take|swallowed|had|ate)\\b|\\b${name}\\b[^.;!?]{0,24}\\b(?:and|then|so)\\b[^.;!?]{0,10}\\b(?:took|swallowed|had|ate) (?:it|one|some|two|them)\\b`, 'i').test(q)
  && !new RegExp(`\\b(?:stopped|stop|quit|no longer|used to|was|were|any ?more|until)\\b[^.;!?]{0,30}\\b${name}\\b|\\b${name}\\b[^.;!?]*\\b(?:any ?more|until|before it was)\\b`, 'i').test(q)
const saidMg = (q: string, name: string) => { const m = q.match(new RegExp(`\\b${name},? (?:tablets? )?(?:of )?(\\d+(?:\\.\\d+)?) ?(?:mg|milligrams?|(?=$|[ ,.!?](?!times|tablets?|pills?|am|pm|days?|hours?)))|(\\d+(?:\\.\\d+)?) ?(?:mg|milligrams?) (?:tablets? )?(?:of )?(?:my )?${name}\\b|\\b(?:the|my|old) (\\d{2,4}) ${name}\\b`, 'i')); const n = Number(m?.[1] ?? m?.[2] ?? m?.[3] ?? 0); return n >= 5 || /\d ?m/i.test(m?.[0] ?? '') ? n : 0 }
/** A course that is still running is hers to take. */
const running = (m: Medicine, day: string) => { const d = m.how.match(/(\d+) (day|week)/i); return !!d && daysBetween(m.since, day) <= Number(d[1]) * (/week/i.test(d[2]) ? 7 : 1) }

/**
 * She took something that is not on her list any more, another strength, or perhaps too much. Null when it is simply her usual tablets, or nothing was taken.
 * Nothing in here is ever ticked, except what she took beside it and what is right.
 */
export function oddDose(w: World, said: string): Plan | null {
  const { q: whole, meds } = namedIn(w, said.trim()), q = plain(whole), day = w.now.slice(0, 10)
  if ((/^(what|when|why|who|which|where|how|is|are|am|do|does|did|can|could|should|will|was|were|have i|has)\b/i.test(q) && !(/^(is|was|what|can|should|will|could)\b/i.test(q) && I_TOOK.test(q))) || CARRIED.test(q) || LONG_AGO.test(q)) return null
  if (SOMEONE_ELSE.test(q) && !I_TOOK.test(q)) return null
  const swallowed = TAKEN.test(q), lineOf = (m: Medicine) => w.facts.find(f => f.id === 'med-' + m.name)?.lines ?? []
  const gone = meds.filter(m => m.status !== 'current' && takes(q, m.name) && !running(m, day))
  // Two of 500 mg make her 1000 mg.
  const other = meds.filter(m => { const mg = saidMg(q, m.name); return m.status === 'current' && !!m.mg && !!mg && mg !== m.mg && !(/\b(two|2)\b/i.test(q) && mg * 2 === m.mg) && takes(q, m.name) })
  const fine = meds.filter(m => m.status === 'current' && !other.includes(m)), acts = swallowed && fine.length && amount(w, q) === 'usual' ? whichDoses(w, fine.map(m => m.name).join(' ')).map(slot => ({ do: 'tick' as const, slot, taken: true })) : []
  if (gone.length) {
    const m = gone[0], name = m.name.toLowerCase(), stopped = m.status === 'stopped'
    return { kind: 'rule', text: `Please don't take any more ${name}. ${stopped ? 'It was stopped.' : 'It was only for a short time, and that is over.'} Call your pharmacist or the clinic today, and tell them you took it.`, lines: gone.flatMap(g => lineOf(g).slice(0, 1)), ask: `I took ${name} after it was ${stopped ? 'stopped' : 'finished'}. Does that matter?`, acts }
  }
  if (other.length) {
    const m = other[0], name = m.name.toLowerCase(), mg = saidMg(q, m.name)
    // It is still her medicine: whether to pause it is for a doctor, and one low dose is no reason to.
    const next = mg < m.mg! ? 'Don\'t take an extra one to make up for it. Ask your pharmacist today what to do about this dose.' : 'That is more than your papers say. Call your pharmacist or the clinic today, before you take the next one.'
    return { kind: 'rule', text: `Your ${name} dose is ${m.mg} mg, and you said ${mg} mg. ${next}`, lines: other.flatMap(o => lineOf(o).filter((l, i) => !i || l.text.includes(` ${saidMg(q, o.name)} mg`))), ask: `I took ${name} ${mg} mg, but my papers say ${dose(m)}. Does that matter?`, acts }
  }
  // "I took them all at once", with no word for what they were.
  if (!meds.length && /\b(took|taken|swallowed) (all of |all )?(them|these|those)\b/i.test(q) && /\b(again|at once|together|in one go)\b/i.test(q) || /\b(finished|emptied|used up)\b[^.;!?]*\b(all|whole|rest|entire|full)\b[^.;!?]*\b(strip|packet|blister|bottle|box)\b/i.test(q) && !/\b(running|remind|buy|more|new)\b/i.test(q)) return perhaps('tablets')
  if (!swallowed || (!meds.length && !new RegExp(`\\b${TABLETS}\\b`, 'i').test(q))) return null
  const how = amount(w, q), usual = meds.length === 1 ? meds[0].name.toLowerCase() : 'tablets'
  if (/\b(my|his|her|the) (husband|wife|mother|father|sister|brother|son|daughter|friend|neighbou?r|mum|mom|dad)'?s\b/i.test(q) || how === 'mistake') return { kind: 'rule', text: 'Thank you for telling me. Don\'t take an extra one to put it right. Call your pharmacist or the clinic today, before your next tablet, and tell them what you took and when. That is general safety advice, not from your papers.', quick: [{ label: 'It was too much', icon: 'alert', ask: 'I took too many tablets' }, { label: 'I feel unwell', icon: 'bad', ask: 'I don\'t feel well' }] }
  if (how === 'ask') return perhaps(usual)
  // One of the two that are due now.
  const due = w.record.medicines.filter(m => m.status === 'current' && whichDoses(w, 'tablets').some(id => slots(w.record, w.me.settings).slots.some(s => s.id === id && has(s, [m]))))
  if (!meds.length && due.length > 1 && /\b(a|one|1|only one|just one|a single) (tablet|pill|capsule)\b/i.test(q)) return { kind: 'rule', text: 'Which one was it?', quick: due.map(m => ({ label: m.name, icon: 'pill', ask: `I took my ${m.name.toLowerCase()}` })) }
  return null
}
const perhaps = (usual: string): Plan => ({ kind: 'rule', text: 'I want to be sure, so I have not ticked anything. Was that more than you usually take at one time?', quick: [{ label: 'Yes, more', icon: 'alert', ask: 'I took too many tablets' }, { label: 'No, my usual', icon: 'check', ask: `I took my ${usual}` }] })
/** Her usual tablets, to be ticked. Not "I should have taken them", not someone else's, and not a painkiller from the shop. */
export function tookUsual(w: World, said: string): boolean {
  const { q: whole, meds } = namedIn(w, said), q = plain(whole)
  if (!TAKEN.test(q) || CARRIED.test(q) || LONG_AGO.test(q) || DAILY.test(q) || /\b(might|may|should|could|would|must) have\b/i.test(q) || (SOMEONE_ELSE.test(q) && !I_TOOK.test(q)) || (!meds.length && !new RegExp(`\\b${TABLETS}\\b`, 'i').test(q))) return false
  return meds.some(m => m.status === 'current') || !(q.match(OTHER) ?? []).length
}
