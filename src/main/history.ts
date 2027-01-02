/** Compares what Maya typed with what her papers say. Rules only; the AI has no part in this. */
import { CALL_NOW, lower } from './saying.ts'
import type { Alert, Doc, Entry, Medicine, Passage, Ref, StripResult, Suggestion, Watch } from '../shared/types.ts'
import { human } from '../shared/dates.ts'
import { placeIn, placeName } from '../shared/places.ts'
import type { Core } from './core.ts'
import { tooMany } from './harm.ts'
import { EMERGENCIES } from './emergency.ts'
import { dose, ref, type Record } from './record.ts'

/** Antibiotics in the penicillin family. General knowledge, included because she is allergic. */
const PENICILLINS = /\b(penicillin\w*|amoxicillin|amoxycillin|amoxyclav|co-?amoxiclav|augmentin|ampicillin|cloxacillin|dicloxacillin|flucloxacillin|piperacillin)\b/i
export const penicillinIn = (text: string) => text.match(PENICILLINS)?.[0] ?? null

/**
 * Words for a symptom -> its short name, and the advice in her papers that mentions it.
 * `always`: gets help at once even when her papers say nothing. Shown as general safety advice, never as something from her papers.
 */
export interface Symptom { name: string; said: { test(q: string): boolean }; advice?: RegExp; always?: boolean; /** Known from the picture of the body, so the AI need not look for it. */ tapped?: boolean }
const SYMPTOMS: Symptom[] = [
  ...EMERGENCIES,
  { name: 'Chest pain', always: true, said: /छाती.{0,12}दुख|numbness in my chest|chh?ati.{0,12}dukh|\b(stone|weight|squeez\w*|crush\w*|heavy|pressing) .{0,20}\b(on|in|over|under|behind) my (chest|heart|ribs?|breastbone)|(chest|heart)\b.{0,25}(pain|tight|pressure|hurt|ach|heavy|squeez)|(pain|tight\w*|pressure|ache|aching|squeezing) .{0,15}(chest|heart)\b(?! medicine)/i, advice: /chest pain/i },
  { name: 'Trouble breathing', always: true, said: /सास.{0,12}(गाह्रो|फेर्न)|sas.{0,8}ferna|suffocat|(\bno|not get|can'?t get|cannot get)( any| enough)? air\b|\bair (does not|doesn'?t|won'?t|will not) (come|go) in|(trouble|difficult\w*|hard|struggl\w*|can'?t|cannot|can not|unable|not able)( \w+){0,3} breath|breathless|short(ness)? of breath|out of breath|gasping/i, advice: /Come back.*trouble breathing/i },
  { name: 'Confusion', said: /confus(ed|ion)(?! about)/i, advice: /Come back.*confusion/i },
  { name: 'Fever', said: /\bfever/i, advice: /fever that returns/i },
  { name: 'Loss of sight', always: true, said: /(lost|losing|loss of|sudden\w*|gone|went|can'?t|cannot) .{0,25}(sight|vision|\bsee\b|blind|dark in)|(sight|vision) .{0,15}(gone|went|lost|disappear)|gone blind/i, advice: /loss of vision/i },
  { name: 'Flashes or floaters', said: /floaters?|flash(es|ing)/i, advice: /floaters/i },
  { name: 'Swollen face or throat', always: true, said: /(face|lips?|tongue|throat)\b.{0,20}(swell|swoll|puff)|(swell|swoll|puff)\w* .{0,20}(face|lips?|tongue|throat)\b|rash .{0,15}(all over|everywhere|whole body)|widespread rash/i, advice: /swelling of the face/i },
  { name: 'Shaking or sweating', said: /\bshak(ing|y)|trembl|sweat(ing|y)|sugar (is |feels )?(too |very )?low|low (blood )?sugar/i, advice: /something sugary/i },
  { name: 'Muscle ache', said: /muscle|weak(ness)? in my (legs?|arms?)|(calf|calves|thighs?|legs?|arms?|shoulders?)\b.{0,20}\b(ach|sore|cramp|pain|hurt)|(ach\w*|sore\w*|cramp\w*|pain\w*|weak\w*) .{0,12}\b(calf|calves|thighs?|legs?|arms?|shoulders?)/i, advice: /Report any muscle pain/i },
  { name: 'Swollen legs', said: /(ankles?|legs?|feet|foot).*(swell|swollen)|(swell|swollen).*(ankles?|legs?|feet|foot)/i, advice: /one leg becomes painful/i },
  { name: 'Sore or wound', said: /wound|blister|sore on my foot|cut on my (foot|toe)|not healing/i, advice: /wound that is not healing/i },
  { name: 'Vomiting', said: /vomit|throwing up|can'?t eat|cannot eat/i, advice: /if you are vomiting/i },
  { name: 'Cough', said: /cough/i, advice: /if it lasts longer/i },
  { name: 'Dizziness', said: /dizz|light-?headed|(room|everything|head) (is |was )?(spinning|turning)/i, advice: /losartan can cause dizziness/i },
  { name: 'Upset stomach', said: /upset stomach|stomach (ache|pain|upset)|loose (stool|motion)|diarrh|nausea/i, advice: /Metformin can upset the stomach/i },
  // Not in her papers, so there is no advice to show.
  { name: 'Weakness on one side or slurred speech', always: true, said: /slurr|(can'?t|cannot|unable to) (speak|talk)\b|(one side|half) of my (body|face)|weak\w* .{0,10}one side|(face|mouth)\b.{0,15}(droop|crooked)|\b(arm|leg|side)\b.{0,20}(can'?t move|cannot move|paraly[sz]ed)|(can'?t|cannot) move my (arm|leg)/i },
  { name: 'Sudden strong pain', always: true, tapped: true, said: /sudden\w*,?( and)?( very)? (strong|severe|terrible) pain(?! in my (left |right )?(knee|elbow|hand|foot|hip|thigh|lower leg|calf|heel|arm|forearm|shoulder|ear|tooth|jaw|throat|eye))/i },
  { name: 'Fainted', always: true, said: /\bfainted|passed out|blacked out|lost consciousness|\bi collapsed/i },
  { name: 'Heavy bleeding', always: true, said: /bleed\w*.{0,20}(a lot|heavily|won'?t stop|not stop|can'?t stop)|(heavy|heavily|a lot of) (blood\b|bleed)|(vomit|cough|throw)\w* (up )?blood/i },
  { name: 'Took too many tablets', always: true, said: { test: tooMany } },
  { name: 'Bad fall', always: true, said: /bad fall|\bfell\b.{0,60}(can'?t|cannot|not able to) (get up|stand|move)|(can'?t|cannot) get up (from|off)|\bhit my head/i },
  { name: 'A fall', said: /\ba fall\b|\bi (fell|slipped)\b(?! (asleep|ill|sick|in love|behind))/i },
  { name: 'Headache', said: /head-?ache|migraine|\bhead\b.{0,12}(hurt|ach|pain|pound)/i },
  { name: 'Tiredness', said: /tiredness|no energy|\b(i'?m|i am|i feel|feeling|i get)\b.{0,16}\b(tired|weak|exhausted)\b(?! of)/i },
  { name: 'Poor sleep', said: /poor sleep|(can'?t|cannot|couldn'?t|could not|didn'?t|did not) sleep|sleep\w* (very )?(badly|poorly|bad)/i },
  { name: 'Thirst', said: /thirst\b|\b(very|so|always|really) thirsty/i },
]

// "No fever today" is not a fever.
const felt = (text: string) => text.replace(/\b(no|not|without|never|don'?t have( any)?|haven'?t had( any)?)\s+(\w+\s+){0,2}?(fever|cough|chest pain|pain|rash|swelling|dizz\w+|breathless\w*|headache\w*)\b/gi, '')
const adviceFor = (s: Symptom, watches: Watch[], passages: Passage[]): Watch | undefined => s.advice && (watches.find(x => s.advice!.test(x.text)) ?? passages.filter(p => s.advice!.test(p.text)).map(p => ({ text: p.text, urgent: false, ref: ref(p) }))[0])

/** Every symptom she names, most serious first, each with what her papers say about it, if anything. */
export function symptomsIn(text: string, watches: Watch[], passages: Passage[]): { name: string; urgent: boolean; watch?: Watch }[] {
  const said = felt(text), found = SYMPTOMS.filter(s => s.said.test(said)).map(s => { const watch = adviceFor(s, watches, passages); return { name: s.name, urgent: !!s.always || !!watch?.urgent, watch } })
  const bad = found.some(f => f.name === 'Bad fall'), out = found.filter(f => !(bad && f.name === 'A fall')).sort((a, b) => Number(b.urgent) - Number(a.urgent))
  const place = placeIn(said), exact = place && (place.side || place.kind)
  // One sudden strong pain is one trouble, not also a headache.
  const sudden = !out.some(f => f.name === 'Chest pain') && out.find(f => f.name === 'Sudden strong pain')
  if (sudden) return [sudden, ...out.filter(f => f !== sudden && f.urgent)]
  // She showed exactly where: that is its name, and what her papers say about aching muscles, or about one leg, goes with it.
  if (exact && out.length && out.every(f => f.name === 'Muscle ache')) return [{ name: placeName(place), urgent: false, watch: (place.side && /leg|calf|thigh/.test(place.part) && watches.find(w => /one leg becomes painful/i.test(w.text))) || out[0].watch }]
  if (out.length) return out.filter(f => f.name !== 'Sudden strong pain' || out.length === 1)
  return place ? [{ name: placeName(place), urgent: false }] : []
}
/** The names the AI may choose from when no rule recognised her words. It can only raise a question; she decides. */
export const DANGERS = SYMPTOMS.filter(s => s.always && !s.tapped).map(s => s.name)
export const isDanger = (name: string) => SYMPTOMS.some(s => s.always && s.name === name)

const mgOf = (s = '') => { const m = s.match(/(\d+(?:\.\d+)?)\s*(?:mg|$)/i); return m ? Number(m[1]) : null }
const times = (s = '') => /twice|two times|2 times|2x|morning and (night|evening)/i.test(s) ? 'twice' : /once|one time|1 time|1x/i.test(s) ? 'once' : null

export function findMedicine(core: Core, text: string, meds: Medicine[]): { med: Medicine; guessed: boolean } | null {
  for (const word of text.split(/[^A-Za-z]+/).filter(Boolean)) {
    const exact = meds.find(m => m.name.toLowerCase() === word.toLowerCase())
    if (exact) return { med: exact, guessed: false }
    const near = core.closest(word, meds.map(m => m.name))
    if (near) return { med: meds.find(m => m.name === near)!, guessed: true }
  }
  return null
}

const lastDecision = (m: Medicine) => m.events.filter(e => e.action !== 'reported').at(-1)!.ref
const decidedRef = (m: Medicine) => m.events.filter(e => !['reported', 'confirmed'].includes(e.action)).at(-1)!.ref

export function findAlerts(core: Core, entries: Entry[], r: Record, docs: Doc[]): Alert[] {
  const passages = docs.flatMap(d => d.sections.flatMap(s => s.passages))
  const out: Alert[] = []
  const penicillin = r.allergies.find(a => /penicillin/i.test(a.name))
  for (const e of entries) {
    const mine: Ref = { kind: 'you', entryId: e.id, quote: summary(e) }
    const add = (a: Omit<Alert, 'id' | 'refs'> & { refs?: Ref[] }) => out.push({ ...a, id: `${e.id}-${out.length}`, refs: [mine, ...(a.refs ?? [])] })
    const d = e.data, what = (d.what ?? '').trim()

    if (e.category === 'medicine') {
      const family = penicillinIn(what)
      if (family && penicillin) {
        add({ level: 'urgent', title: `${family} and your penicillin allergy`, body: `You wrote that you take ${family}. It is in the penicillin family, and your papers say you are allergic to penicillin${penicillin.reaction && ` (${penicillin.reaction})`}. Speak to a doctor or pharmacist before you take any more.`, say: [`Please don't take any more ${family} until you have spoken to a doctor or pharmacist.`, `You told me you take it. It belongs to the penicillin family, and your papers say you are allergic to penicillin.${penicillin.reaction && ` What they wrote down is: ${penicillin.reaction}.`}`, 'Call one of them today, and say both things: the name of the medicine, and your allergy.'], refs: [penicillin.ref], ask: `I wrote down ${family}, but I am allergic to penicillin. Is it safe for me?` })
        continue
      }
      const hit = findMedicine(core, what, r.medicines), taking = d.taking !== 'No'
      if (!hit) {
        if (taking) add({ level: 'check', title: `${what} is not in your papers`, body: `Your doctor may not know you take it. Mention it at your next visit, or ask a pharmacist whether it goes with your other medicines. I can't judge that.`, say: [`You told me you take ${what}, and I can't find it in any of your papers.`, 'So your doctor may not know. Some things don\'t go well together, and I can\'t judge that for you.', 'A pharmacist can. Ask them, or bring it up at your next visit.'], ask: `I also take ${what}${d.dose ? ` (${d.dose})` : ''}. Does it go with my other medicines?` })
        continue
      }
      const m = hit.med, name = m.name.toLowerCase()
      if (m.status === 'stopped' && taking) add({ level: 'urgent', title: `You wrote that you take ${name}, but it was stopped`, body: `${m.events.at(-1)!.by} stopped it on ${human(m.since)}. Please call the clinic or a pharmacist today to check.`, say: [`This one is important. You told me you still take ${name}, but it was stopped.`, `${m.events.at(-1)!.by} stopped it on ${human(m.since)}.`, 'Please call the clinic or a pharmacist today, tell them you were still taking it, and ask what to do.'], refs: [decidedRef(m)], ask: `I was still taking ${name} after it was stopped. Does that matter?` })
      else if (m.status === 'finished' && taking) add({ level: 'check', title: `${m.name} was a short course`, body: `Your papers say: ${dose(m)}. That was in ${human(m.since.slice(0, 7))}. Ask the clinic or a pharmacist if you still have some.`, say: [`You told me you take ${m.name.toLowerCase()}. In your papers it was only for a short time, in ${human(m.since.slice(0, 7))}, and that is over.`, `They say: ${dose(m)}.`, 'If you still have some, ask the clinic or a pharmacist about it.'], refs: [decidedRef(m)] })
      else if (m.status === 'current' && !taking) add({ level: 'check', title: `You wrote that you no longer take ${name}`, body: `Your papers say to continue it: ${dose(m)}. Talk to the clinic before leaving it out.`, say: [`You told me you no longer take ${name}, but your papers say to go on with it: ${dose(m)}.`, 'Maybe there is a good reason. The clinic should hear it from you before you leave it out.', 'Please give them a call.'], refs: [lastDecision(m)], ask: `I have not been taking ${name}. What should I do?` })
      else if (m.status === 'current') {
        const mg = mgOf(d.dose), often = times(d.often)
        const wrongDose = mg !== null && mg !== m.mg, wrongTimes = often && times(m.how) && often !== times(m.how)
        if (wrongDose || wrongTimes) add({ level: 'check', title: `Your ${name} doesn't match your papers`, body: `You wrote ${[mg && `${mg} mg`, d.often?.toLowerCase()].filter(Boolean).join(', ')}. Your papers say ${dose(m)}. Check with the clinic or a pharmacist which one is right before changing anything.`, say: [`What you told me about ${name} is not what your papers say.`, `You said ${[mg && `${mg} mg`, d.often?.toLowerCase()].filter(Boolean).join(', ')}. Your papers say ${dose(m)}.`, 'I can\'t tell which is right, so don\'t change anything yet. Ask the clinic or a pharmacist first.'], refs: [decidedRef(m), lastDecision(m)], ask: `I have been taking ${name} ${[d.dose, d.often?.toLowerCase()].filter(Boolean).join(' ')}, but my papers say ${dose(m)}. Which is right?` })
      }
    }

    if (e.category === 'allergy' && what) {
      if (/^(no|none|nothing|nil)\b/i.test(what)) {
        for (const a of r.allergies) add({ level: 'urgent', title: `Your papers list an allergy to ${a.name.toLowerCase()}`, body: `You wrote "${what}", but your papers record ${a.name.toLowerCase()}${a.reaction && ` (${a.reaction})`}. Until a doctor tells you otherwise, keep telling people about it.`, say: [`Please be careful with this one. You told me you have no allergies, but your papers say you are allergic to ${a.name.toLowerCase()}.${a.reaction && ` What they wrote down is: ${a.reaction}.`}`, 'Until a doctor tells you it is no longer true, tell everyone who gives you medicine.'], refs: [a.ref] })
      } else if (!r.allergies.some(a => what.toLowerCase().includes(a.name.toLowerCase())) && !penicillinIn(what)) {
        add({ level: 'check', title: `Your allergy to ${what} is not in your papers`, body: `Every paper that lists allergies names only ${r.allergies.map(a => a.name.toLowerCase()).join(', ') || 'none'}. Ask the clinic to add this one.`, say: [`You told me you are allergic to ${what}, but your papers don't mention it.`, 'Someone who reads only the papers would not know. Please ask the clinic to add it.', 'Until then, say it yourself whenever you are given a medicine.'], refs: r.allergies.map(a => a.ref), ask: `Please add my allergy to ${what}${d.reaction ? ` (${d.reaction})` : ''} to my record.` })
      }
    }

    if (e.category === 'symptom' && d.ongoing !== 'No') {
      const said = `${what}${d.when ? `, since ${d.when.replace(/^since /i, '')}` : ''}`
      const signs = symptomsIn(what + ' ' + (d.note ?? ''), r.watches, passages), watch = signs.find(x => x.watch)?.watch, report = watch && /\b(report|tell the clinic|contact the clinic|see the clinic)\b/i.test(watch.text)
      if (!watch && (isDanger(what) || signs[0]?.urgent)) add({ emergency: true, level: 'urgent', title: `Get help about: ${what}`, body: 'This can be serious. If it is happening now, please get medical help. This is general safety advice, not from your papers.', say: [`You told me about ${lower(what)}.`, ...CALL_NOW, 'It can be serious. This is general safety advice. It does not come from your papers.'], ask: `Something I feel: ${said.charAt(0).toLowerCase() + said.slice(1)}. What could it be?` })
      else if (watch) add({ emergency: watch.urgent, level: watch.urgent ? 'urgent' : 'check', title: watch.urgent ? `Get help about: ${what}` : report ? `${what}: your papers say to report this` : `${what}: your papers mention this`, body: `"${watch.text}"${watch.urgent ? ' If this is happening now, please get medical help. Don\'t wait for your next visit.' : report ? ' Please phone the clinic rather than waiting for your visit.' : ''}`, say: watch.urgent ? [`You told me about ${lower(what)}.`, ...CALL_NOW, `Your papers warn about this. They say: ${watch.text}`] : [`You told me about ${lower(what)}, and your papers have something to say about that.`, `They say: ${watch.text}`, ...(report ? ['So please phone the clinic about it, and don\'t wait for your visit.'] : ['I can\'t tell you what is causing it. Your doctor can, so do mention it.'])], refs: [watch.ref], ask: `Something I feel: ${said.charAt(0).toLowerCase() + said.slice(1)}. What could it be?` })
      else if (what) add({ level: 'note', title: 'New for your doctor', body: `Your papers don't say anything about this, so I can't tell you what it means. I've added it to your questions.`, ask: `Something I feel: ${said.charAt(0).toLowerCase() + said.slice(1)}. What could it be?` })
    }

    if (e.category === 'habit') {
      const said = `${what} ${d.note ?? ''}`
      const say = (p: Passage | undefined, title: string) => p && add({ level: 'note', title, body: `Your papers say: "${p.text}" If things have changed, tell your doctor.`, refs: [ref(p)], ask: `Things have changed since my last visit: ${what}${d.note ? `, ${d.note}` : ''}. Does it matter?` })
      const no = /\b(no|not|don'?t|never|stopped|without|quit)\b/i.test(said)
      if (!no && /smok|cigar|alcohol|drink(ing)? (beer|raksi|wine)|raksi|beer/i.test(said)) say(passages.findLast(p => /smoke|alcohol/i.test(p.text)), 'This is different from your papers')
      if (!no && /sweet tea|sugar in|tea with sugar|sugary/i.test(said)) say(passages.findLast(p => /tea without sugar/i.test(p.text) && docs.find(x => x.id === p.docId)?.personal), 'This is different from your papers')
    }

    if (e.category === 'illness' && what) {
      const known = passages.some(p => /Assessment|Diagnosis|Other conditions/.test(p.section) && overlap(what, p.text))
      const none = passages.find(p => /No previous long-term illness/i.test(p.text))
      if (!known && none) add({ level: 'check', title: `${what} is not in your papers`, body: `February's visit note says "${none.text}" Your doctor may not know about it.`, say: [`You told me you had ${lower(what)}, but I can't find it in your papers.`, 'Your doctor may not know about it, and it could matter for your care. Please mention it at your next visit.'], refs: [ref(none)], ask: `I had ${what}${d.when ? ` (${d.when})` : ''} in the past. Is it on my record?` })
    }

    if (e.category === 'family' && what) {
      const lines = passages.filter(p => /family history/i.test(p.section))
      if (lines.length && !lines.some(p => overlap(what, p.text) && overlap(d.who ?? '', p.text))) add({ level: 'note', title: `${d.who || 'Family'}: ${what} is not in your papers`, body: `Family illnesses can matter to your doctor. I've added it to your questions.`, ask: `Family illness to tell you about: ${d.who ? `my ${d.who.toLowerCase()}, ` : ''}${what.charAt(0).toLowerCase() + what.slice(1)}. Does it matter for me?` })
    }

    if (e.category === 'reading') { const a = readingAlert(d, r, docs); if (a) add(a) }
  }
  const rank = { urgent: 0, check: 1, note: 2 }
  return out.sort((a, b) => rank[a.level] - rank[b.level])
}

/** Her meter may show either unit, and she may not say which. No one measures 34 mmol/L, or less than 34 mg/dL, and can still write it down. */
const inMg = (value: number, unit = '') => /mmol/i.test(unit) || (!/mg/i.test(unit) && value < 34) ? value * 18 : value
/** A number she measured, beside the ones in her papers. Where a common limit is used instead, it says that it is general. */
export function readingAlert(d: Entry['data'], r: Record, docs: Doc[]): Omit<Alert, 'id'> | null {
  const passages = docs.filter(x => x.personal).flatMap(x => x.sections.flatMap(s => s.passages)), silent = 'Your papers don\'t say at what number to call', general = 'That is general safety advice, not from your papers.'
  if (d.kind === 'Blood pressure') {
    const [hi, lo] = (d.value ?? '').split('/').map(Number), top = r.series.find(s => s.key === 'bp')?.points.reduce((a, b) => (b.value > a.value ? b : a)), ask = `I measured ${d.value} at home. At what reading should I call you?`
    if (!hi || !lo) return null
    if (hi >= 180 || lo >= 120) return { emergency: true, level: 'urgent', title: `${d.value} is very high`, body: `Please phone the clinic now. If your chest hurts, your head hurts badly, or it is hard to see or speak, call the ambulance. ${general}${top ? ` The highest in your papers is ${top.value}/${top.value2}, on ${human(top.date)}, and they don't say at what number to call.` : ''}`, say: ['Please phone the clinic now, and tell them this number.', 'If your chest hurts, your head hurts badly, or it is hard to see or speak, call the ambulance instead. That is general safety advice.', `You measured ${d.value}.${top ? ` The highest in your papers was ${top.value}/${top.value2}, on ${human(top.date)}.` : ''}`], refs: top ? [top.ref] : [], ask }
    if (hi < 90 || lo < 60) {
      const all = passages.flatMap(p => /blood pressure|\bbp\b/i.test(p.text) ? [...p.text.matchAll(/\b(\d{2,3})\/(\d{2,3})\b/g)].map(m => ({ hi: Number(m[1]), lo: Number(m[2]), ref: ref(p) })) : []), low = all.toSorted((a, b) => a.hi - b.hi)[0], now = hi < 90 ? 'now' : 'today'
      return { level: hi < 90 ? 'urgent' : 'check', title: `${d.value} is low`, body: `Please sit or lie down, and phone the clinic ${now}. Below 90/60 is often called low. ${general}${low ? ` The lowest in your papers is ${low.hi}/${low.lo}, and they don't say at what number to call.` : ''}`, say: [`First, sit or lie down. Then phone the clinic ${now} and tell them this number.`, `You measured ${d.value}. Below 90/60 is often called low. That is general, and does not come from your papers.`, ...(low ? [`The lowest in your papers was ${low.hi}/${low.lo}.`] : [])], refs: low ? [low.ref] : [], ask }
    }
    if (top && (hi > top.value || lo > (top.value2 ?? 999))) return { level: 'check', title: `${d.value} is higher than any reading in your papers`, body: `The highest there is ${top.value}/${top.value2} on ${human(top.date)}. ${silent}, so please phone the clinic and ask.`, say: [`You measured ${d.value}. That is higher than any blood pressure in your papers. The highest there was ${top.value}/${top.value2}, on ${human(top.date)}.`, 'I don\'t know from which number on you should worry, because your papers don\'t say.', 'So please phone the clinic, tell them this number, and ask.'], refs: [top.ref], ask }
  }
  if (d.kind !== 'Blood sugar' || !Number(d.value)) return null
  const value = Number(d.value), mmol = inMg(value, d.note) !== value, mg = inMg(value, d.note), shown = `${d.value} ${mmol ? 'mmol/L' : 'mg/dL'}`, both = (n: number) => `${n} mg/dL${mmol ? `, about ${(n / 18).toFixed(1)} mmol/L` : ''}`
  const lab = r.series.filter(s => /^glucose\b/.test(s.key)), ranged = lab.find(s => /^\d/.test(s.range)), least = ranged ? inMg(Number(ranged.range.split(' ')[0]), ranged.unit) : 70, ask = `I measured a blood sugar of ${shown} at home. At what number should I call you?`
  if (mg < least) {
    const leaflet = r.watches.find(w => /something sugary/i.test(w.text)), now = mg < 54 ? 'now' : 'today'
    const first = leaflet ? `Your papers say: ${lower(leaflet.text)}` : `Take something sugary now, such as juice or sweets, and get medical help if you do not feel better. ${general}`
    const range = ranged ? `The laboratory's range for fasting sugar is ${ranged.range} ${ranged.unit}.` : 'Below 70 mg/dL is often called low.'
    return { ...(mg < 54 ? { emergency: true } : {}), level: 'urgent', title: `Blood sugar ${shown} is low`, body: `${first} ${range} ${silent}, so phone the clinic ${now}.`, say: [leaflet ? `Your papers say what to do first: ${leaflet.text}` : `First, take something sugary, such as juice or sweets. If you don't feel better, get medical help. ${general}`, ...(mg < 54 ? ['If you feel faint or confused, or no better in a few minutes, call the ambulance. The number is here on the screen.'] : []), `You measured ${shown}, and that is low.`, `Then phone the clinic ${now} and tell them this number, because your papers don't say when to call.`], refs: [...(leaflet ? [leaflet.ref] : []), ...(ranged ? [ranged.points.at(-1)!.ref] : [])], ask }
  }
  const seen = [...lab.flatMap(s => s.points.map(p => ({ mg: inMg(p.value, s.unit), ref: p.ref }))), ...passages.flatMap(p => /blood sugar|glucose/i.test(p.text) ? [...p.text.matchAll(/\b(?:(\d{2,3}) (?:and|to|-) )?(\d{2,3}) ?mg\/dL/gi)].map(m => ({ mg: Number(m[2]), ref: ref(p) })) : [])], top = seen.toSorted((a, b) => b.mg - a.mg)[0]
  const far = mg > (top ? top.mg * 1.5 : 300)
  if (!far && !(top && mg > top.mg)) return null
  if (!top) return { level: 'urgent', title: `Blood sugar ${shown} is very high`, body: `Please phone the clinic now, and tell them this number. ${general}`, say: ['Please phone the clinic now, and tell them this number.', `You measured ${shown}, and that is very high. ${general}`], ask, refs: [] }
  // 25 is very high on one meter and dangerously low on the other.
  const either = mmol && value > 19 && !d.note ? ' I took mmol/L to be the unit. If your meter shows mg/dL, it is far too low instead: take something sugary first.' : ''
  return { level: far ? 'urgent' : 'check', title: `Blood sugar ${shown} is ${far ? 'much ' : ''}higher than any in your papers`, body: `Please phone the clinic ${far ? 'now' : 'today'}, and tell them this number.${either} The highest in your papers is ${both(Math.round(top.mg))}, and they don't say at what number to call.`, say: [`Please phone the clinic ${far ? 'now' : 'today'}, and tell them this number.${either}`, `You measured ${shown}. The highest in your papers was ${both(Math.round(top.mg))}.`, 'I can\'t tell you from which number on you should worry, because your papers don\'t say. The clinic can.'], refs: [top.ref], ask }
}

const overlap = (a: string, b: string) => a.toLowerCase().split(/\W+/).some(w => w.length > 3 && !['type', 'high', 'blood', 'with', 'from'].includes(w) && b.toLowerCase().includes(w.slice(0, 7)))

/** One line for an entry, in Maya's own words. */
export function summary(e: Pick<Entry, 'category' | 'data'>): string {
  const d = e.data, join = (...x: (string | undefined | false)[]) => x.filter(Boolean).join(', ')
  switch (e.category) {
    case 'medicine': return join([d.what, d.dose].filter(Boolean).join(' '), d.often?.toLowerCase(), d.taking === 'No' && 'not taking it now', d.note)
    case 'allergy': return join(d.what, d.reaction)
    case 'family': return join(`${d.who || 'Family'}: ${d.what}`, d.note)
    case 'symptom': return join(d.what, d.when && `since ${d.when}`, d.strength?.toLowerCase(), d.ongoing === 'No' && 'now gone', d.note)
    case 'reading': return join(`${d.kind} ${d.value}`, d.when && human(d.when), d.note)
    default: return join(d.what, d.when, d.note)
  }
}

/** Facts in her papers she can copy into her history with one click. */
export function suggest(entries: Entry[], r: Record, docs: Doc[]): Suggestion[] {
  const out: Suggestion[] = r.allergies.map(a => ({ category: 'allergy', data: { what: a.name, reaction: a.reaction }, ref: a.ref }))
  for (const d of docs) for (const s of d.sections) for (const p of s.passages) {
    const family = p.text.match(/^(Mother|Father|Brother|Sister) had (.+?)\.$/)
    if (family) out.push({ category: 'family', data: { who: family[1], what: family[2] }, ref: ref(p) })
    if (s.title === 'Diagnosis') out.push({ category: 'illness', data: { what: p.text.replace(/\.$/, ''), when: human(d.date.slice(0, 7)) }, ref: ref(p) })
    if (/^Type 2 diabetes, newly/.test(p.text)) out.push({ category: 'illness', data: { what: 'Type 2 diabetes', when: 'found ' + human(d.date.slice(0, 7)) }, ref: ref(p) })
    if (/^High blood pressure\.$/.test(p.text) && s.title === 'Assessment') out.push({ category: 'illness', data: { what: 'High blood pressure', when: 'found ' + human(d.date.slice(0, 7)) }, ref: ref(p) })
  }
  return out.filter(s => !entries.some(e => e.category === s.category && overlapStrict(e.data.what, s.data.what) && (s.category !== 'family' || e.data.who === s.data.who)))
}
const overlapStrict = (a = '', b = '') => a.toLowerCase().includes(b.toLowerCase()) || (a.length > 3 && b.toLowerCase().includes(a.toLowerCase()))

// ---------- the drawer of old strips ----------

export function judgeStrip(core: Core, typed: string, r: Record): Omit<StripResult, 'id'> {
  const penicillin = r.allergies.find(a => /penicillin/i.test(a.name)), family = penicillinIn(typed)
  if (family && penicillin) return { typed, verdict: 'unknown', name: family, guessed: false, title: 'Do not take this one', body: `${family} is in the penicillin family, and your papers say you are allergic to penicillin${penicillin.reaction && ` (${penicillin.reaction})`}. Take the strip to a pharmacist.`, refs: [penicillin.ref] }
  const hit = findMedicine(core, typed, r.medicines)
  if (!hit) return { typed, verdict: 'unknown', name: typed, guessed: false, title: 'I can\'t find this in your papers', body: 'A strip often has a brand name in large letters and the real medicine name in small letters underneath. Try typing the small name. If it still isn\'t here, don\'t take it until a pharmacist has seen it.', refs: [] }
  const m = hit.med, mg = mgOf(typed), base = { typed, name: m.name, guessed: hit.guessed }
  if (m.status === 'stopped') return { ...base, verdict: 'stopped', title: 'Stopped. Don\'t take this one', body: `${m.events.filter(e => e.action === 'stopped').at(-1)!.by} stopped ${m.name.toLowerCase()} on ${human(m.since)}. Set the strip aside and return it to the pharmacy.`, refs: [decidedRef(m)] }
  if (m.status === 'finished') return { ...base, verdict: 'finished', title: 'A short course that is finished', body: `Your papers say: ${dose(m)}. It was given on ${human(m.since)}. Return what is left to the pharmacy.`, refs: [decidedRef(m)] }
  if (mg === null) return { ...base, verdict: 'unknown', title: `You do take ${m.name.toLowerCase()}, but which strength is this?`, body: `Your papers say ${dose(m)}. Look for the number before "mg" on the strip and type it too, for example "${m.name} ${m.mg} mg".`, refs: [decidedRef(m)] }
  if (mg === m.mg) return { ...base, verdict: 'current', title: 'Yes, this is one you take now', body: `${dose(m)}. Check the expiry date printed on the strip.`, refs: [decidedRef(m), lastDecision(m)] }
  const old = m.oldDoses.find(o => o.mg === mg)
  return { ...base, verdict: 'old-dose', title: old ? 'Right medicine, old strength' : 'Right medicine, different strength', body: `This strip says ${mg} mg. ${old ? `That was your dose until ${human(old.until)}. ` : ''}Your dose is now ${dose(m)}. Your papers don't say how many tablets of which size make up that dose, so ask the pharmacist before using this strip.`, refs: old ? [decidedRef(m), old.ref] : [decidedRef(m)] }
}
