/** Where it hurts and how. The picture of the body writes these words, the rules read them, and so can she type them. */
export const PARTS = ['upper belly', 'lower belly', 'upper back', 'lower back', 'lower leg', 'forearm', 'shoulder', 'stomach', 'elbow', 'throat', 'finger', 'thigh', 'ankle', 'wrist', 'tooth', 'teeth', 'belly', 'chest', 'knee', 'back', 'neck', 'hand', 'heel', 'calf', 'foot', 'feet', 'head', 'face', 'skin', 'rib', 'toe', 'hip', 'ear', 'eye', 'jaw', 'arm', 'leg']
export const KINDS: { id: string; label: string; icon: string }[] = [
  { id: 'dull', label: 'Dull ache', icon: 'okay' }, { id: 'sharp', label: 'Sharp, stabbing', icon: 'needle' }, { id: 'burning', label: 'Burning', icon: 'flame' }, { id: 'pressing', label: 'Pressing, tight', icon: 'press' },
  { id: 'throbbing', label: 'Throbbing', icon: 'heart' }, { id: 'numb', label: 'Numb, tingling', icon: 'numb' }, { id: 'sudden', label: 'Sudden and very strong', icon: 'alert' },
]
const FEELS = 'dull|sharp|burning|pressing|throbbing|sudden, very strong'
/** A place and a kind, as a sentence she could have said herself. */
export const painSentence = (place: string, kind: string) => kind === 'numb' ? `I have numbness in my ${place}` : `I have a ${kind === 'sudden' ? 'sudden, very strong' : kind} pain in my ${place}`

export interface Place { part: string; side: string; kind: string; how: 'pain' | 'numbness' | 'itching' | 'swelling' }
const PART = PARTS.join('|'), HOW = (w: string): Place['how'] => /^itch/i.test(w) ? 'itching' : /^numb|^tingl/i.test(w) ? 'numbness' : /^sw/i.test(w) ? 'swelling' : 'pain'
const HURTS = new RegExp(`\\b(?:(left|right) )?(${PART})(?:e?s)?\\b (?:is |are |has been |have been |keeps? |still |really |very )*(hurt\\w*|ach\\w+|sore|painful|pain|itch\\w*|numb\\w*|swollen|swelling)`, 'i')
const PAIN_IN = new RegExp(`\\b(?:(${FEELS}) )?(pain|ache|itching|swelling|numbness|tingling) in (?:my |the )?(?:(left|right) )?(${PART})(?:e?s)?\\b`, 'i')
export function placeIn(said: string): Place | null {
  const a = said.match(PAIN_IN), b = a ? null : said.match(HURTS)
  return a ? { kind: (a[1] ?? '').toLowerCase(), how: HOW(a[2]), side: (a[3] ?? '').toLowerCase(), part: a[4].toLowerCase() } : b ? { kind: '', how: HOW(b[3]), side: (b[1] ?? '').toLowerCase(), part: b[2].toLowerCase() } : null
}
const Cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** "Left knee pain": the same words again find the same trouble. */
export const placeName = (p: Place) => Cap([p.side, p.part, p.how].filter(Boolean).join(' '))
/** For the doctor: "Burning pain, left foot". Nothing if she only named it in general. */
export const placeWords = (p: Place | null) => p && (p.kind || p.side || p.how !== 'pain') ? `${Cap([p.kind, p.how].filter(Boolean).join(' '))}, ${[p.side, p.part].filter(Boolean).join(' ')}` : ''
