/** Which language the window speaks, and the font for Nepali. To try another font, put it in resources/nepali and name it in font.json there; the phone uses the same file. */
import font from '../../../../resources/nepali/font.json'
import phrases from '../../../../resources/nepali/phrases.json'
import { translator } from '../../../shared/nepali.ts'

export type Language = 'en' | 'ne'
const files = import.meta.glob<string>('../../../../resources/nepali/*.{ttf,otf,woff2}', { eager: true, query: '?url', import: 'default' })
const faces = document.head.appendChild(document.createElement('style'))
for (const [name, weight] of [[font.regular, '400 500'], [font.bold, '600 800']]) {
  const url = files[`../../../../resources/nepali/${name}`]
  if (url) faces.append(`@font-face { font-family: 'Nepali'; src: url("${new URL(url, document.baseURI)}"); font-weight: ${weight}; size-adjust: ${font.larger * 100}%; font-display: swap; }`)
  else console.error('font: not found in resources/nepali:', name)
}

document.documentElement.style.setProperty('--word-gap', font.wordGap)

const translate = translator(phrases)
let now: Language = localStorage.getItem('lang') === 'ne' ? 'ne' : 'en'
document.documentElement.lang = now
export const language = () => now
export function setLanguage(l: Language) { now = l; document.documentElement.lang = l; window.medsis?.language(l) }
/** The voice and the listening know only English. Listening to Nepali would write down wrong words, so in Nepali neither is offered. */
export const hasVoice = () => now === 'en'
export const tr = (text: string) => now === 'ne' ? translate(text) : text
