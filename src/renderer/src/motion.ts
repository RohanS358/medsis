import { flushSync } from 'react-dom'

/** Movement for things React adds and removes. Use as a ref: <li ref={grow}>. Colours, presses and folds are plain CSS. */
const EASE = 'cubic-bezier(.23, 1, .32, 1)'
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
type Frames = { [property: string]: [hidden: string, shown: string] }
type Move = (el: HTMLElement) => Frames

let fresh = new Map<HTMLElement, Move | null>()
/** Everything added in one go is looked at together, so a new page moves as one and not once per row. */
function enter() {
  const all = fresh; fresh = new Map()
  if (still()) return
  for (const [el, move] of all) {
    if ([...all.keys()].some(p => p !== el && p.contains(el))) continue
    if (move) el.animate(move(el), { duration: 260, easing: EASE })
    else [...el.children].flatMap(c => c.matches('.tiles, .charts, .piles') ? [...c.children] : [c]).forEach((c, i) => c.animate({ opacity: [0, 1], transform: ['translateY(10px)', 'none'] }, { duration: 320, delay: Math.min(i, 8) * 35, easing: EASE, fill: 'backwards' }))
  }
}
const moving = (move: Move | null) => (el: HTMLElement | null) => {
  if (!el) return
  if (!fresh.size) queueMicrotask(enter)
  fresh.set(el, move)
  if (!move) return
  return () => {
    if (still()) return
    const parent = el.parentElement, before = el.previousElementSibling, frames = move(el), scrolled = [...el.querySelectorAll('.paper')].map(p => [p, p.scrollTop] as const)
    // React has let go of the element by now. It goes back for a moment, out of reach, to leave properly. If its whole page left, it is still inside it and nothing is done.
    queueMicrotask(() => {
      if (el.parentNode || !parent?.isConnected) return
      if (before?.parentNode === parent) before.after(el); else parent.prepend(el)
      el.inert = true
      for (const [p, top] of scrolled) p.scrollTop = top
      el.animate(Object.fromEntries(Object.entries(frames).map(([k, [hidden, shown]]) => [k, [shown, hidden]])), { duration: 180, easing: EASE }).onfinish = () => el.remove()
    })
  }
}

/** A page: its parts arrive one just after the other. */
export const arrive = moving(null)
/** The window frame: only says that all inside it is new, so nothing inside moves by itself. */
export const settle = (el: HTMLElement | null) => { if (el) { if (!fresh.size) queueMicrotask(enter); fresh.set(el, () => ({})) } }
/** Part of a page: makes room for itself, and closes the gap when it leaves. */
export const grow = moving(el => {
  const s = getComputedStyle(el), p = getComputedStyle(el.parentElement!), gap = p.display === 'flex' && p.flexDirection === 'column' ? parseFloat(p.rowGap) || 0 : 0
  return { height: ['0px', `${el.offsetHeight}px`], minHeight: ['0px', '0px'], paddingTop: ['0px', s.paddingTop], paddingBottom: ['0px', s.paddingBottom], marginTop: ['0px', s.marginTop], marginBottom: [`${-gap}px`, s.marginBottom], opacity: ['0', s.opacity], overflow: ['clip', 'clip'] }
})
/** The paper at the side: slides in while the page makes room. */
export const slide = moving(el => ({ marginRight: [`${-el.offsetWidth}px`, '0px'] }))
const float = (y: number) => moving(() => ({ opacity: ['0', '1'], transform: [`translateY(${y}px) scale(.97)`, 'none'] }))
export const fromAbove = float(-14), fromBelow = float(10)

/** Blend the whole window from one look to the next. For rare, large changes only. With glide, the talk box travels to its new place. Resolves once the change is made. */
export async function blend(change: () => void, glide = false) {
  if (still()) return flushSync(change)
  const root = document.documentElement.classList
  root.toggle('gliding', glide)
  const t = document.startViewTransition(() => flushSync(change))
  t.ready.catch(() => {}) // skipped when the window is hidden; the change still happens
  t.finished.finally(() => root.remove('gliding')).catch(() => {})
  await t.updateCallbackDone
}
