import type { Core } from './core.ts'
import { PURPOSE } from './record.ts'

/** Turns what is on screen into what a person would say. Rules only; the wording itself never changes. */
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const ORDINAL: { [n: number]: string } = { 1: 'first', 2: 'second', 3: 'third', 5: 'fifth', 8: 'eighth', 9: 'ninth', 12: 'twelfth', 20: 'twentieth', 30: 'thirtieth' }
const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December'
const two = (n: number) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''))
const nth = (n: number) => ORDINAL[n] ?? (n < 20 ? ONES[n] + 'th' : `${TENS[Math.floor(n / 10)]}-${ORDINAL[n % 10] ?? ONES[n % 10] + 'th'}`)
/** 148 -> "one forty-eight". A model asked to say "138" can sound like "188". */
const pressure = (n: number) => (n > 100 && n < 200 ? `one ${n % 100 < 10 ? 'oh ' : ''}${two(n % 100)}` : n < 100 ? two(n) : String(n))
const clock = (h: number, m: number) => `${h % 12 || 12}${m ? ` ${m < 10 ? 'oh ' : ''}${two(m)}` : ''} ${h < 12 ? 'A M' : 'P M'}`

export function spoken(text: string): string {
  return text
    .replace(new RegExp(`\\b(\\d{1,2}) (${MONTHS})\\b(?: 20(\\d\\d))?`, 'g'), (_, d, m, y) => `the ${nth(Number(d))} of ${m}${y ? `, twenty ${two(Number(y))}` : ''}`)
    .replace(new RegExp(`\\b(${MONTHS}) 20(\\d\\d)\\b`, 'g'), (_, m, y) => `${m}, twenty ${two(Number(y))}`)
    .replace(/\b([01]?\d|2[0-3]):([0-5]\d)(?: ?([ap])m)?\b/gi, (_, h, m, half) => clock(half ? Number(h) % 12 + (/p/i.test(half) ? 12 : 0) : Number(h), Number(m)))
    .replace(/\s*(mL\/min\/1\.73 m2|mg\/dL|mmol\/L|mg\/g|g\/dL|U\/L|mIU\/L|mmHg)/g, '')
    .replace(/\b(\d{2,3})\/(\d{2,3})\b/g, (_, a, b) => `${pressure(Number(a))} over ${pressure(Number(b))}`)
    .replace(/(\d)\s*mg\b/g, '$1 milligrams').replace(/(\d)\s*kg\b/g, '$1 kilos').replace(/(\d)\s*%/g, '$1 percent').replace(/(\d) - (\d)/g, '$1 to $2')
    .replace(/HbA1c/g, 'H B A one C').replace(/\b(LDL|HDL|ALT|TSH)\b/g, m => m.split('').join(' ')).replace(/\beGFR\b/g, 'E G F R').replace(/\bDr\. (?:[A-Z]\. )?/g, 'Doctor ')
    .replace(/["“”•]/g, '').replace(/\s*\(([^)]*)\)/g, ', $1,').replace(/;/g, ',').replace(/,\s*([.,!?:])/g, '$1').replace(/\s+/g, ' ').trim()
}

/** One sentence at a time, so the first is heard at once and Stop works straight away. */
export const sentences = (lines: string[]) => lines.flatMap(l => (spoken(l).match(/[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]*/g) ?? []).map(s => s.trim()).filter(s => /[a-z0-9]/i.test(s)))

/** Real medicines that differ by a letter or two. One is never turned into another. */
const REAL = [...Object.keys(PURPOSE), 'Prednisone', 'Prednisolone', 'Hydralazine', 'Hydroxyzine', 'Clonidine', 'Clonazepam', 'Glipizide', 'Glyburide', 'Lovastatin', 'Pravastatin', 'Candesartan', 'Irbesartan', 'Ampicillin', 'Penicillamine', 'Nifedipine', 'Felodipine', 'Nimodipine', 'Cilnidipine']
/** Speech is written by sound, so "losartan" can come out as "loss artin". Only the names in her own papers are put right, and she reads it before it is sent. */
export function spellMedicines(core: Core, heard: string, names: string[]): string {
  const words = heard.split(/\s+/).filter(Boolean), bare = (w: string) => w.replace(/[^A-Za-z]/g, '')
  const right = new Set([...names, ...REAL].map(n => n.toLowerCase()))
  for (const size of [1, 2, 3]) for (let i = 0; i + size <= words.length; i++) {
    const part = words.slice(i, i + size), said = part.map(bare).join('')
    if (said.length < 7 || part.some(w => right.has(bare(w).toLowerCase()))) continue
    const name = core.closest(said, names)
    if (name) words.splice(i, size, name.toLowerCase() + (part.at(-1)!.match(/[^A-Za-z]+$/)?.[0] ?? ''))
  }
  return words.join(' ')
}
