/** Medsis's five sounds. Only one at a time, never over the voice or the microphone, and all off with one switch in Settings. */
import done from './sounds/all_task_complete.mp3'
import click from './sounds/click_sound.mp3?no-inline' // small enough to be put into the code, where the window's own rules would not let it play
import medicine from './sounds/Medicine_alert_for_continuous_loop.mp3'
import notice from './sounds/notification.mp3'
import popup from './sounds/popup_screen_notification.mp3'

/** The file, and how loud: a click is only felt, a medicine must be heard from the next room. */
const FILES = { click: [click, .35], popup: [popup, .6], notice: [notice, .6], done: [done, .6], medicine: [medicine, .8] } as const
type Name = keyof typeof FILES
/** The alert falls silent by itself after this. Its repeat half an hour later rings again. */
const ENOUGH = 2 * 60000

const made: { [n in Name]?: HTMLAudioElement } = {}, talking = new Set<object>()
let on = true, now: HTMLAudioElement | null = null, slot = '', enough = 0

function silence() { now?.pause(); now = null }
function start(n: Name) {
  silence()
  const a = now = made[n] ??= Object.assign(new Audio(FILES[n][0]), { volume: FILES[n][1], loop: n === 'medicine' })
  a.currentTime = 0
  a.play().catch(() => {}) // stopped before it began, or no loudspeaker
}
const again = () => { if (slot && on && !talking.size) start('medicine') }

export function play(n: Exclude<Name, 'medicine'>) {
  if (!on || talking.size || slot) return
  if (n === 'click' && now && now !== made.click && !now.ended) return // a press never cuts off something that is being said
  start(n)
}
/** A medicine is due: rings until she answers or closes it. `which` is its time of day, "morning". */
export function ring(which: string) { slot = which; clearTimeout(enough); enough = window.setTimeout(stopRinging, ENOUGH); again() }
export function stopRinging() { if (!slot) return; slot = ''; clearTimeout(enough); silence() }
/** The time of day it rings for, or nothing. */
export const ringing = () => slot
/** While the voice speaks or the microphone listens, all is quiet. A medicine that still waits goes on ringing after. */
export function quietFor(who: object, busy: boolean) { if (busy) { talking.add(who); silence() } else if (talking.delete(who)) again() }
export function setSounds(want: boolean) { if (on === want) return; on = want; if (on) { again(); play('click') } else silence() }

addEventListener('click', e => { if (e.isTrusted && (e.target as Element).closest?.('button:enabled, summary, input[type=checkbox]')) play('click') }, { capture: true })
