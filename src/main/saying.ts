/**
 * What the voice says about a card. It explains, as a friend beside her would: what this is, why it matters, what to do next. It does not read the screen out.
 * Rules only. Medicines, doses, times and what her papers say go in unchanged. Chat answers are not here: those are read aloud as written.
 */
import type { Habit } from './advice.ts'
import type { Advice, Disagreement, DoseSlot, Episode, OwnReminder, Upcoming, Update } from '../shared/types.ts'
import { clock12, daysBetween, human } from '../shared/dates.ts'

export const list = (x: string[]) => x.length > 1 ? `${x.slice(0, -1).join(', ')} and ${x.at(-1)}` : x[0]
/** "Chest pain" -> "chest pain", but "HbA1c" stays. */
export const lower = (s: string) => /^[A-Z][a-z]+\b/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s
const when = (iso: string, day: string) => { const n = daysBetween(iso.slice(0, 10), day); return n === 0 ? 'today' : n === 1 ? 'yesterday' : `on ${human(iso.slice(0, 10), false)}` }
const told = (e: Episode) => e.what === 'Asked for help' ? 'you asked me for help' : `you told me about ${lower(e.what)}`
const Told = (e: Episode) => told(e).replace(/^y/, 'Y')
const them = (x: string[]) => x.length > 1 ? 'them' : 'it'
export const CALL_NOW = ['If it is happening now, call the ambulance. Don\'t wait for me, and don\'t wait for your visit.', 'The number is here on the screen.']

export const SAY = {
  check: (e: Episode, day: string) => e.urgent
    ? [`I am checking on you, because ${told(e)} ${when(e.at, day)} at ${clock12(e.at.slice(11, 16))}.`, 'If it is still there, or worse, call the ambulance now. The number is here on the screen.', 'If it is all gone, tell me so, and please still let a doctor know today.']
    : [`${Told(e)} ${when(e.at, day)}, and I have not forgotten.`, 'How is it now? Is it gone, still there, or worse?'],
  doctor: (e: Episode, day: string) => [`${Told(e)} ${when(e.at, day)}. I am glad it has passed.`, 'It was a warning sign, though, so a doctor should still hear about it.', 'If you have told one, tap Yes. If not, please call the clinic today. Everything you need to say is on your doctor\'s page.'],
  often: (what: string, n: number) => [`You have told me about ${lower(what)} ${n} times this week.`, 'I can\'t tell you why it keeps coming back, so I would like the clinic to know.', 'Please phone them, and don\'t wait for your visit. I have the days written down for you to read out.'],

  /** Someone else's warning, so it never says "you" about the trouble. */
  kin: (name: string, e: Update['episodes'][number], day: string) => [
    `This is about ${name}, not about you.`, `${name} ${e.what === 'Asked for help' ? 'asked for help' : `wrote about ${lower(e.what)}`} ${when(e.at, day)} at ${clock12(e.at.slice(11, 16))}, and I have not heard that it is over.`,
    ...(e.quiet ? ['Medsis asked how they are and got no answer.'] : []), 'Please call them now. If you can\'t reach them, get local medical help.'],
  kinAlert: (name: string, title: string) => [`This is about ${name}, not about you.`, `${title.replace(/[.!?]+$/, '')}.`, 'Tap See how they are, to read the rest.'],

  dose: (s: DoseSlot) => [`It is time for ${s.medicines.length > 1 ? 'these tablets' : 'this tablet'}: ${list(s.medicines)}.`, s.food.length > 0 && `Your papers say to take ${s.food.length === s.medicines.length ? them(s.food) : list(s.food)} with food.`, `Tap Taken after you have swallowed ${them(s.medicines)}. If now is not a good time, tap Later and I will ask again.`].filter(x => x !== false),
  late: (s: DoseSlot) => [`At ${clock12(s.time)} it was time for ${list(s.medicines)}, and I don't know if you took ${them(s.medicines)}.`, `If you did, tap Yes and I will tick ${them(s.medicines)}.`, 'If you did not, or you are not sure, don\'t take double. A pharmacist can tell you what to do.'],
  own: (o: OwnReminder) => ['You asked me to remind you of something.', `${o.text.replace(/[.!?]+$/, '')}.`, 'Tap Done when it is finished, or Later and I will ask again.'],

  brief: (morning: boolean, parts: string[]) => [morning ? 'Let me tell you about your day.' : 'Let me tell you about the rest of your day.', ...parts, 'That is all. We take it one thing at a time.'],
  briefVisit: (days: number, note: string) => `The most important thing first: you see the doctor ${days ? 'tomorrow' : 'today'}. ${note}`,
  briefTablets: (times: string[], reminding: boolean) => `You have tablets to take at ${list(times)}.${reminding ? ' You don\'t have to remember that. I will tell you when.' : ''}`,
  briefOwn: (o: OwnReminder) => `At ${clock12(o.time)}, there is something you asked me to remind you of: ${o.text}.`,
  briefBefore: (e: Episode) => `And I have not forgotten that ${told(e)}. I will ask you how it is.`,

  visitSoon: (u: Upcoming, days: number) => [`You see the doctor ${days ? 'tomorrow' : 'today'}, so let me help you get ready.`, u.note, 'Put all your medicines in a bag and take them with you.', 'To look through what you want to ask, tap My questions.'],
  visitWeek: (u: Upcoming, days: number) => [`Your visit to the doctor is in ${days} days, on ${human(u.date)}.`, 'If there is something you want to ask, tell me now and I will keep it for that day.'],
  visitAfter: () => ['The day of your visit has passed. How did it go?', 'Tell me what the doctor said while it is still fresh. If you were given a new paper, show it to me and I will read it.'],
  due: (u: Upcoming) => [`Your papers ask for this check: ${u.title}. The time for it is ${u.when.replace(/^Around/, 'around')}.`, 'The clinic has to book it, so it needs a phone call. If you like, I will remind you tomorrow at ten.'],

  testTime: (hours: number) => [`Your visit comes with a blood test, and you can't eat for ${hours} hours before it.`, 'Your papers don\'t say what time the test is. If you know, tap it, and I will tell you the evening before when to stop eating.', 'If you don\'t know, the clinic can tell you. Ask them about your morning tablets too.'],
  noFood: (line: string, days: number) => [`Your blood test is ${days ? 'tomorrow' : 'today'}, so remember: ${line.charAt(0).toLowerCase()}${line.slice(1)}`, 'Your papers don\'t say what to do with tablets you take with food that morning. If the clinic has not told you, please ask them.'],
  job: (a: Advice) => [`I found something in your papers that is still open. ${a.by} asked you this: ${a.text}`, a.strips ? 'Old strips are easy to mix up with the ones you take now. We can sort them together first, if you like.' : 'If it is done, tap Yes. If not, I will ask again in a week.'],
  habit: (h: Habit) => [h.general ? `This is general advice from a leaflet you were given, not from your own doctor: ${h.text}` : `${h.by} gave you this advice: ${h.text}`, h.kept ? 'Your papers say you were already doing well with it, so keep going.' : 'Small steps count.', 'If today was not the day for it, that is all right.'],
  report: (a: Advice) => [`${a.by} wants to hear about ${a.what}, if you have any.`, 'So I ask you now and then, and your answer goes on the page for your visit.', 'If you have some, tap Yes, and we will write it down together.'],

  conflict: (d: Disagreement) => {
    const off = d.b.text === 'Stopped', name = d.medicine.toLowerCase()
    return [`I compared your papers, and two of them don't agree about ${name}.`, `One ${d.a.text === 'Still listed' ? 'still lists it' : `says ${d.a.text}`}. The other says ${off ? 'it was stopped' : d.b.text}.`, d.settled,
      off ? `So go by the one that stopped ${name}, not by the one that still lists it.` : `So the one to go by is ${d.b.text}.`, ...(d.question ? ['I have put it on your list, so your doctor can confirm it.'] : [])]
  },

  papers: () => ['If you have papers from a doctor, show them to me.', 'I will read them and remember them, so you can ask me instead of searching.'],
  tablets: () => ['I can tell you when it is time for your tablets, so you don\'t have to keep it in your head.', 'Would you like that?'],
  times: (at: string[]) => [`I will remind you of your tablets at ${list(at)}.`, 'Does that fit your day? If you get up or eat at other times, tap Change.'],
  still: (what: string) => [`You told me about ${lower(what)} before, and I would like to know how it is.`, 'Is it all gone, or still there?'],
  feel: () => ['I would like to know how you are today.', 'There is no wrong answer. Tap the face that looks most like you.'],
  where: () => ['I am sorry you don\'t feel well. Let us find out what it is.', 'If your chest hurts, or it is hard to breathe, tap that first.', 'Otherwise, tap the picture that is closest.'],
  ask: {
    strips: ['Old tablet strips at home are easy to mix up with the ones you take now.', 'If you have some, we can go through them together and see which ones are on your list.'],
    family: ['It helps me to know who looks after you.', 'If you add someone, their number is ready whenever you need it.'],
    remedy: ['Your doctor may not know about herbs, teas, or tablets from the shop.', 'If you take any, tell me, and I will write them down for your visit.'],
    reading: ['If you measured your blood pressure at home, give me the numbers.', 'I will keep them together, so your doctor can see them.'],
    start: ['I can only remind you while I am open.', 'If I start together with your laptop, I won\'t miss a reminder. Shall I?'],
    doctor: ['Questions for the doctor are easy to forget.', 'If something new has come to your mind, tell me and I will keep it for your visit.'],
  },
}
