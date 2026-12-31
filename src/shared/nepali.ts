/**
 * Nepali, by rule. The rules and the AI keep working in English; only what is shown is turned into Nepali, from checked phrases in resources/nepali/phrases.json.
 * No model writes any of it. A phrase that is not in the file stays in English: a wrong translation of medical text is worse than none.
 * In a phrase, {n} is a number, {d} a date or time, {q} is kept exactly as it is, and {x} is translated by itself if it can be.
 */
export type Phrases = { [english: string]: string }
export type Translate = (text: string) => string

const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December'
const MONTH_NE = 'जनवरी|फेब्रुअरी|मार्च|अप्रिल|मे|जुन|जुलाई|अगस्ट|सेप्टेम्बर|अक्टोबर|नोभेम्बर|डिसेम्बर'.split('|')
const DATE = `(?:\\d{1,2} )?(?:${MONTHS})(?: \\d{4})?|\\d{1,2}:\\d\\d (?:am|pm)`
const HOLE: { [k: string]: string } = { n: '\\d+(?:[.,/]\\d+)*', d: DATE, q: '.+?', x: '.+?' }
/** "Maya. Next: ..." is a new sentence; "Dr. A. Sample" is not. */
const NEW_SENTENCE = /(?<!\bDr|\b[A-Z])[.!?]["”]?\s+(?=["“]?[A-Z])/
const NEXT_MEDICINE = /(, | and )(?=[A-Z][A-Za-z-]+ [\d.]+ mg\b)/

/** "8:00 am" -> "बिहान 8:00". Digits stay as they are printed on strips and papers. */
export function dates(text: string): string {
  return text.replace(/\b(\d{1,2}):(\d\d) (am|pm)\b/g, (_, h, m, half) => {
    const t = Number(h) % 12 + (half === 'pm' ? 12 : 0)
    return `${t < 4 ? 'राति' : t < 12 ? 'बिहान' : t < 16 ? 'दिउँसो' : t < 20 ? 'बेलुका' : 'राति'} ${h}:${m}`
  }).replace(new RegExp(`\\b(?:${MONTHS})\\b`, 'g'), m => MONTH_NE[MONTHS.split('|').indexOf(m)])
    .replace(/^(\d{1,2}) (Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/, (_, d, m) => `${d} ${MONTH_NE[MONTHS.split('|').findIndex(x => x.startsWith(m))]}`)
}

export function translator(phrases: Phrases): Translate {
  const exact = new Map(Object.entries(phrases)), known = new Map<string, string>()
  const shapes = Object.entries(phrases).filter(([en]) => /\{[ndqx]\d?\}/.test(en)).map(([en, ne]) => {
    const names: string[] = []
    const re = en.split(/(\{[ndqx]\d?\})/).map(p => { const hole = p.match(/^\{([ndqx]\d?)\}$/)?.[1]; if (!hole) return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); names.push(hole); return `(${HOLE[hole[0]]})` }).join('')
    return { re: new RegExp(`^${re}$`, 's'), names, ne, quoted: [...en.matchAll(/(.?)\{[ndqx]\d?\}/g)].map(h => h[1] === '"'), words: en.replace(/\{[ndqx]\d?\}/g, '').length }
  }).sort((a, b) => b.words - a.words) // the most exact phrase first

  function whole(s: string): string | null {
    const hit = exact.get(s)
    if (hit !== undefined) return hit
    if (new RegExp(`^(?:${DATE})$`).test(s)) return dates(s)
    next: for (const { re, names, ne, quoted } of shapes) {
      const m = s.match(re)
      if (!m) continue
      const said: { [k: string]: string } = {}
      for (const [i, name] of names.entries()) {
        // One hole never swallows the next sentence, or two phrases could melt into one with another meaning.
        // A quotation may hold several sentences: it is kept as it is.
        if ('xq'.includes(name[0]) && !quoted[i] && NEW_SENTENCE.test(m[i + 1])) continue next
        said[name] = name[0] === 'q' ? m[i + 1] : name[0] === 'd' ? dates(m[i + 1]) : name[0] === 'n' ? m[i + 1] : say(m[i + 1])
      }
      return ne.replace(/\{([ndqx]\d?)\}/g, (_, k) => said[k])
    }
    return null
  }
  function say(s: string): string {
    if (!/[A-Za-z]/.test(s) || (/^["“].*["”]$/s.test(s) && !/["”].*["“]/s.test(s.slice(1, -1)))) return s
    const medicines = s.split(NEXT_MEDICINE)
    if (medicines.length > 1 && /^[A-Z][A-Za-z-]+ [\d.]+ mg\b/.test(s) && !NEW_SENTENCE.test(s)) return medicines.map((p, i) => i % 2 ? (p === ' and ' ? ' र ' : p) : say(p)).join('')
    // "Amlodipine (stopped May 2026) and Azithromycin (short course, finished July 2026)"
    const noted = s.split(/(?<=\))(, | and )(?=[A-Z])/)
    if (noted.length > 1 && noted.every((p, i) => i % 2 || /^[A-Z][A-Za-z-]+ \([^()]*\)$/.test(p))) return noted.map((p, i) => i % 2 ? (p === ' and ' ? ' र ' : p) : say(p)).join('')
    const all = whole(s)
    if (all !== null) return all
    const bare = s.endsWith('.') ? whole(s.slice(0, -1)) : null // the same words, now as a sentence
    if (bare !== null) return bare + (/[।?!]$/.test(bare) ? '' : '।')
    // Sentence by sentence, but never cut inside a quotation from a paper.
    const parts = s.match(/(?:["“][^"”]*["”]|\bDr\. |\b[A-Z]\. |[^.!?"“]|[.!?](?!\s))+[.!?]*["”]?\s*|[.!?]\s*/g) ?? [s]
    if (parts.length > 1 && parts.join('') === s) return parts.map(p => { const end = p.match(/\s*$/)![0]; return say(p.slice(0, p.length - end.length)) + end }).join('')
    // "Metformin 1000 mg, Losartan 50 mg and Atorvastatin 20 mg"
    const list = s.split(/(, | and | · |; )/)
    if (list.length > 1 && !/["“(]/.test(s) && list.every((p, i) => i % 2 || whole(p) !== null)) return list.map((p, i) => i % 2 ? (p === ' and ' ? ' र ' : p) : whole(p)!).join('')
    return dates(s)
  }
  return text => {
    if (!/[A-Za-z]/.test(text)) return text
    let out = known.get(text)
    if (out === undefined) {
      const [, before, middle, after] = text.match(/^(\s*)(.*?)(\s*)$/s)!
      out = before + say(middle.replace(/\s+/g, ' ')) + after
      if (known.size > 5000) known.clear()
      known.set(text, out)
    }
    return out
  }
}
