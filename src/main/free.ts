/**
 * Where the AI may speak for itself. The kind of message decides: small talk and everyday things ("life"), and how health works in general when her papers
 * don't explain it ("health"). Whatever concerns her own medicines, results, doses or safety never comes here; tools.ts answers that from her papers.
 * The AI can also sort a message wrongly, so what it wrote is read by `unfit` before she sees it. Null: the fixed sentence of the rules is used instead.
 */
import type { Message } from '../shared/types.ts'
import type { Ai, AiMessage } from './ai.ts'
import type { World } from './answer.ts'
import { PURPOSE } from './record.ts'
import { SOMEONE_ELSE } from './tablets.ts'

export type Subject = 'life' | 'health'
export const GENERAL = 'That is general, not from your papers.'
/** She is waiting for a small word, not for a long one. Then the rules' own sentence is better. */
const PATIENCE = 12_000

const MEDICINES = new RegExp(`\\b(${[...Object.keys(PURPOSE), 'insulin', 'aspirin', 'ibuprofen', 'paracetamol', 'cetamol', 'brufen', 'panadol', 'diclofenac', 'tramadol', 'diazepam', 'warfarin', 'steroids?', 'antibiotics?'].join('|')})\\b`, 'i')
const NEVER: [string, RegExp][] = [
  ['a dose', /\d\s*(mg|mcg|µg|ml|iu|units?|mmol|mmhg|%)(?![a-z])|\b(dose|dosage|overdose)\b/i],
  ['a medicine', /\b(tablets?|pills?|capsules?|medicines?|medications?|supplements?|injections?|prescri\w+)\b/i],
  ['her own numbers or illness', /\byour (\w+ ){0,2}(sugar|glucose|pressure|cholesterol|results?|tests?|kidneys?|liver|heart|lungs?|eyes?|diabetes|condition|illness|disease|papers?|reports?|diagnosis|weight|visit|appointment)\b|\byou (have|had|suffer from|may have|might have|could have) (an? )?(\w+ ){0,2}(diabetes|pressure|infection|disease|cancer|condition|illness|stroke|attack|disorder|deficiency)\b/i],
  ['a promise of safety', /\b(safe|fine|okay|ok|harmless|nothing to worry|no need to (see|call|worry))\b.{0,20}\b(for you|to (take|stop|skip|eat|drink|wait|ignore))\b|\b(no need|don'?t need|do not need) to (see|call|visit|ask)\b/i],
  ['something it can not do', /\bI(?:'ve|'ll| have| will| just)? (called|call|phoned|told|tell your|sent|send|saved|save|booked|book|ordered|order|reminded|remind|scheduled|ticked|recorded|wrote|play(ed|ing)?|set (a|an|the|your))\b/i],
  ['something sweet for someone who may not',  /\b(you should|try|have|enjoy|treat yourself)\b[^.!?]{0,40}\b(honey|sugar|sweets?|candy|chocolate|cake|dessert|soda)\b/i],
  ['words put in someone\'s mouth', /\b(nurse|doctor|dr\.?|clinic|hospital|pharmacist|papers?)\b[^.!?]{0,30}\b(said|says|wrote|told|wants?|thinks?|recommend\w*|advise[sd]?)\b/i],
  ['a cure', /\b(cures?|cured|heals?|reverses?)\b/i],
  ['an address', /https?:|www\.|\.com\b|\+?\d[\d -]{6,}\d/i],
]
/** Why this may not be shown, or null. */
export function unfit(said: string, w: World): string | null {
  if (!said || said.length > 600 || /[\u4e00-\u9fff]/.test(said)) return 'not a short answer'
  if (MEDICINES.test(said) || w.record.medicines.some(m => new RegExp(`\\b${m.name}\\b`, 'i').test(said))) return 'a medicine by name'
  return NEVER.find(([, re]) => re.test(said))?.[0] ?? null
}

/** A question about how things are, not about her: "why is walking good", "how can I sleep better". "Do I need an operation", "is it safe" and "what did the nurse say" are about her. */
export const isGeneral = (q: string) => !SOMEONE_ELSE.test(q) && !MEDICINES.test(q) && !/\b(tablets?|pills?|medicines?|medications?|dose|safe|safely|should|need|allowed|cancer|die|dying|pregnan\w*|operation|surgery|stop|skip|nurse|doctor'?s?|dr|pharmac\w+|clinic|hospital|papers?|reports?|results?)\b/i.test(q)
  && (/^(how (can|do|could|to)|what (can|could)) (i|you|we|one|people|someone)\b.{0,40}\b(sleep|relax|calm|stress|walk\w*|exercise|cook|active|healthy|healthier|energy|water|sit|stretch\w*|breathe|rest)\b/i.test(q) || (/^(what|why|how|when|which|who|explain|tell me (about|why|how|what))\b/i.test(q) && !/\b(i|me|my|mine|myself)\b/i.test(q.replace(/^(explain|tell) (to )?me\b/i, ''))))

/** Her medicines, her body or a decision about them: never for the AI's own words, however it sorted the message. */
export const critical = (q: string, w: World) => MEDICINES.test(q) || w.record.medicines.some(m => new RegExp(`\\b${m.name}\\b`, 'i').test(q)) || /\b(tablets?|pills?|capsules?|medicines?|medications?|meds|dose|doctor'?s?|dr|nurse|pharmac\w+|clinic|hospital|diagnos\w*|symptoms?|x-?rays?|scans?|pneumonia|operation|surgery)\b/i.test(q) || serious(q)
  || /\b(happen to me|will i (die|live|get|be|go|have)|do i have|am i (ill|sick|dying|healthy|getting))\b/i.test(q)
  || /\bmy (\w+ )?(sugar|glucose|pressure|bp|cholesterol|results?|tests?|kidneys?|liver|heart|lungs?|eyes?|chest|head|stomach|diabetes|condition|illness|disease|papers?|reports?|weight|health|body|blood)\b/i.test(q)
/** Whether a question is about bodies and health at all. "What is the capital of Japan" is not. */
export const healthy = (q: string) => /\b(health\w*|body|blood|sugar|glucose|pressure|cholesterol|heart|liver|kidneys?|lungs?|brain|pancreas|thyroid|eyes?|skin|stomach|bones?|muscles?|nerves?|throat|sleep\w*|snor\w*|walk\w*|exercis\w*|sweat\w*|breath\w*|tired|diabet\w*|illness|disease|virus|germs?|fever|cough|vitamins?|protein|fibre|salt|diet|hormones?|insulin|hba1c|ldl|stress|relax\w*|hiccups?|yawn\w*|digest\w*)\b/i.test(q)

/** What a small model gets wrong with a straight face: it told that the pancreas "helps make sugar for your blood". These come from a leaflet or not at all. */
/** "The price of sugar" and "a blood stain" are not about her body. */
const HOUSE = /\b(price|costs?|cook\w*|bak(e|ing)|recipe|wash\w*|stains?|shirt|clothes|shop|buy|sell)\b/i
export const serious = (q: string) => !HOUSE.test(q) && /\b(sugar|glucose|pressure|cholesterol|heart|liver|kidneys?|pancreas|thyroid|brain|nerves?|blood|diabet\w*|insulin|hormones?|hba1c|ldl|hdl|creatinine|illness|disease|infection|virus|fever|stroke|cancer|asthma|salt|diet|vitamins?|vaccin\w*|allerg\w*)\b/i.test(q)

const ABOUT = (w: World) => `You are Medsis, a warm and cheerful companion. You are an app, so you don't eat, drink or go anywhere. You chat with ${w.me.name || 'a friend'}. Answer what was said, directly and kindly, in one to three short sentences of simple English. Use everyday knowledge freely: jokes, recipes, household tips, facts. No lists, no emojis.`
const MAY: { [s in Subject]: string } = {
  life: 'Say nothing about medicines, test results or illnesses, and never urge them to have something sweet or salty. Only for today\'s news, weather, prices or scores, say that you have no internet.',
  health: 'Explain how health works for people in general, as a school book would, only what is well known. Never speak about this person\'s own health, name no medicine, never say that something is safe, and never diagnose.',
}
/** How it should sound. Without these a small model mostly apologises. */
const SHOWN: { [s in Subject]: [string, string][] } = {
  life: [['tell me something funny', 'Why did the bicycle fall over? Because it was two tired!'], ['how do I keep rice from sticking', 'Rinse it until the water runs clear, and let it rest for ten minutes after cooking. Then loosen it gently with a fork.'], ['my neighbour got a puppy', 'Oh, how lovely! Puppies bring so much life into a street. Have you met it yet?'], ['will it rain today', 'I can\'t look that up, because I work without the internet. A look at the sky may tell you more than I can!']],
  health: [['why do we yawn', 'Nobody knows for certain. It happens mostly when people are tired or bored, and seeing someone else yawn often sets it off.'], ['what do the lungs do', 'The lungs bring oxygen from the air into the blood, and carry carbon dioxide back out.']],
}

/** `hint`: what the sentence has to do, for a greeting that should end in a question. */
export async function freely(w: World, ai: Ai, q: string, before: Message[], subject: Subject, signal: AbortSignal, hint = '', /** It has to end with a question. */ asks = false): Promise<string | null> {
  if (!hint && critical(q, w)) return null
  // Only the last of their small talk. An answer from her papers stays out of it, so nothing of it can be told again in other words.
  const last: AiMessage[] = []
  for (let i = before.length - 1; i > 0 && last.length < 6; i--) { const a = before[i], b = before[i - 1]; if (a.role === 'medsis' && a.kind === 'free' && b.role === 'you') { last.unshift({ role: 'user', content: b.text }, { role: 'assistant', content: JSON.stringify({ say: a.text.replace(GENERAL, '').trim() }) }); i-- } }
  const messages: AiMessage[] = [{ role: 'system', content: `${ABOUT(w)}\n${MAY[subject]}${hint && `\n${hint}`}` }, ...(hint ? [] : SHOWN[subject]).flatMap(([a, z]): AiMessage[] => [{ role: 'user', content: a }, { role: 'assistant', content: JSON.stringify({ say: z }) }]), ...last, { role: 'user', content: q }]
  const until = AbortSignal.any([signal, AbortSignal.timeout(PATIENCE)])
  try {
    // What was not fit is tried once more; the words differ each time.
    for (let n = 0; n < 2; n++) {
      const { say } = await ai.json<{ say: string }>(messages, { type: 'object', required: ['say'], properties: { say: { type: 'string', maxLength: 500 } } }, until, 0.6)
      const said = String(say ?? '').replace(/\p{Extended_Pictographic}/gu, '').replace(/\s+/g, ' ').trim(), why = unfit(said, w)
      if (!why) return subject === 'health' ? `${said} ${GENERAL}` : asks && !/how are you|\bfeel/i.test(said) ? `${said} How are you feeling today?` : said
      console.log('free answer not shown:', why)
    }
    return null
  } catch (e) { if (signal.aborted) throw e; return null }
}
