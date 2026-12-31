import { useCallback, useLayoutEffect, useRef } from 'react'
import type { Bye } from '../../shared/types.ts'
import { still } from './motion.ts'
import { stopRinging } from './sound.ts'
import { hush } from './voice.ts'

/** 'wait': the window is out of sight, and this lies ready so nothing flashes when it comes back. */
export type Scene = 'wait' | 'open' | Bye | null
const EASE = 'cubic-bezier(.77, 0, .175, 1)', TIMES = { open: 1300, bye: 2100 }
const WORDS: { [k in Bye]: [string, string] } = {
  hidden: ['See you soon', 'I stay by the clock and keep reminding you.'],
  stopped: ['Goodbye', "I can't remind you until you open me again."],
  closed: ['Goodbye', 'Take good care of yourself.'],
}
/** The logo's place on the page below: in the title bar, or above the sign-in. */
const home = () => document.querySelector<HTMLElement>('.app .top .mark, .login-in .mark, .boot .mark')

/** Medsis opens and closes: the two halves of the logo come together and it takes its place in the window; at the end it comes back and says goodbye. Any press or key ends it at once. */
export function Intro({ scene, done, gone }: { scene: Exclude<Scene, null>; /** The page is free. */ done(): void; /** Goodbye is said. */ gone(): void }) {
  const box = useRef<HTMLDivElement>(null), over = useRef(false), last = useRef(0), bye = scene !== 'wait' && scene !== 'open'
  const leave = useCallback((fast: boolean) => {
    if (over.current) return
    over.current = true
    const el = box.current!, mark = el.querySelector<HTMLElement>('.intro-mark')!, to = bye ? null : home(), end = { duration: fast || still() ? 160 : 520, easing: EASE, fill: 'forwards' as const }
    if (bye) { el.querySelector('.intro-in')!.animate({ opacity: [1, 0] }, { ...end, duration: 160 }).onfinish = () => { gone(); window.medsis.gone() }; return }
    if (to && !fast && !still()) {
      mark.animate({ transform: ['none', travel(mark, to)] }, end)
      to.animate({ visibility: ['hidden', 'hidden'] }, end.duration) // one logo, not two
    }
    el.querySelector('.intro-name')!.animate({ opacity: [1, 0] }, { duration: 160, fill: 'forwards' })
    el.animate({ backgroundColor: [getComputedStyle(el).backgroundColor, 'transparent'] }, end)
    if (fast || still() || !to) mark.animate({ opacity: [1, 0] }, end)
    last.current = window.setTimeout(done, end.duration)
  }, [bye, done, gone])
  useLayoutEffect(() => {
    over.current = false
    const el = box.current!
    el.showPopover() // above everything, also above an open dialog
    if (scene === 'wait') return
    const mark = el.querySelector<HTMLElement>('.intro-mark')!, from = home()
    if (bye) { hush(); stopRinging(); if (from && !still()) mark.animate({ transform: [travel(mark, from), 'none'] }, { duration: 520, easing: EASE }) }
    const t = setTimeout(() => leave(false), bye ? TIMES.bye : still() ? 500 : TIMES.open), key = () => leave(true)
    addEventListener('keydown', key, { capture: true })
    return () => { clearTimeout(t); clearTimeout(last.current); removeEventListener('keydown', key, { capture: true }) }
  }, [scene, bye, leave])
  return <div ref={box} popover="manual" className={`intro is-${bye ? 'bye' : scene}`} role={bye ? 'status' : undefined} onPointerDown={() => scene === 'wait' ? done() : leave(true)}>
    {scene !== 'wait' && <div className="intro-in" key={scene}>
      <svg className="intro-mark" viewBox="17 30 481 481" aria-hidden="true">
        <path className="left" d="M160 338H68a27 27 0 0 1-27-27v-81a27 27 0 0 1 27-27h109v-85a81 81 0 0 1 162 0v67A179 153 0 0 0 160 338z" />
        <path className="right" d="M355 203h92a27 27 0 0 1 27 27v81a27 27 0 0 1-27 27H339v85a81 81 0 0 1-162 0v-68A178 152 0 0 0 355 203z" />
        <path className="leaf" d="M177 338A162 135 0 0 1 339 203 162 135 0 0 1 177 338z" />
      </svg>
      <div className="intro-name">{bye ? <><h1>{WORDS[scene][0]}</h1><p>{WORDS[scene][1]}</p></> : <h1>Medsis</h1>}</div>
    </div>}
  </div>
}
/** From where it is drawn to the place of the other logo. */
function travel(el: Element, to: Element) {
  const a = el.getBoundingClientRect(), b = to.getBoundingClientRect()
  return `translate(${b.x + b.width / 2 - a.x - a.width / 2}px, ${b.y + b.height / 2 - a.y - a.height / 2}px) scale(${b.width / a.width})`
}
