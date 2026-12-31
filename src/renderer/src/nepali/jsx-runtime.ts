/**
 * React's own element maker, with one step added: text on its way to the screen is translated. So every screen is covered, also those written later.
 * What someone typed, and what a paper says, is marked translate="no" and left alone.
 */
import { Fragment, jsx as make, jsxs as makes } from 'react/jsx-runtime'
import { language, tr } from './language.ts'

type Props = { [k: string]: unknown }
const SPOKEN = ['title', 'placeholder', 'aria-label', 'alt']
const isText = (x: unknown): x is string | number => typeof x === 'string' || typeof x === 'number'

/** "You have ", 3, " questions" is one sentence. It goes into the first place and the others stay empty, so React still finds every element where it was. */
function together(children: unknown[]): unknown[] {
  const out = [...children]
  for (let i = 0; i < out.length; i++) {
    if (!isText(out[i])) continue
    let j = i, text = ''
    for (; j < out.length && (isText(out[j]) || out[j] === null || out[j] === undefined || typeof out[j] === 'boolean'); j++) { if (isText(out[j])) text += out[j]; if (j > i) out[j] = null }
    out[i] = tr(text); i = j - 1
  }
  return out
}
function shown(type: unknown, props: Props): Props {
  if (language() === 'en' || props.translate === 'no' || type === 'style') return props
  if (typeof type !== 'string' && type !== Fragment) return typeof props['aria-label'] === 'string' ? { ...props, 'aria-label': tr(props['aria-label']) } : props // icons are drawn without passing here again
  const out = { ...props }
  for (const k of SPOKEN) if (typeof out[k] === 'string') out[k] = tr(out[k] as string)
  if (typeof out.children === 'string') out.children = tr(out.children)
  else if (Array.isArray(out.children)) out.children = together(out.children)
  return out
}
export { Fragment }
export const jsx = (type: any, props: any, key?: any) => make(type, shown(type, props), key)
export const jsxs = (type: any, props: any, key?: any) => makes(type, shown(type, props), key)
