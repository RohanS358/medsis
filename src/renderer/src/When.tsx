import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useId, useRef, useState, type ReactNode } from 'react'
import { addDays, addMonths, clock12, human, weeksOf } from '../../shared/dates.ts'
import { Icon } from './ui.tsx'

/** The part of the day a time belongs to, for its picture. */
const partOf = (t: string) => { const h = Number(t.slice(0, 2)); return h >= 4 && h < 11 ? 'morning' : h >= 11 && h < 16 ? 'afternoon' : h >= 16 && h < 20 ? 'evening' : 'night' }
const two = (n: number) => String(n).padStart(2, '0')

/** A button that opens a small panel beside it. The browser closes it on Escape or a press elsewhere, and gives the focus back. */
function Pick({ label, face, wide, children }: { label: string; face: ReactNode; wide?: boolean; children(close: () => void): ReactNode }) {
  const id = useId(), box = useRef<HTMLDivElement>(null)
  return <span className="when" style={{ anchorScope: '--when' } as React.CSSProperties}>
    <button type="button" className="when-face" popoverTarget={id} aria-label={label} aria-haspopup="dialog">{face}</button>
    <div id={id} ref={box} popover="auto" role="dialog" aria-label={label} className={`when-box ${wide ? 'wide' : ''}`}>{children(() => box.current!.hidePopover())}</div>
  </span>
}

/** Four usual times are one press away. Any other is an hour, then the minutes. */
export function TimePick({ value, set, label = 'Time' }: { value: string; set(t: string): void; label?: string }) {
  const h = Number(value.slice(0, 2)), m = value.slice(3, 5), pm = h >= 12
  return <Pick label={`${label}: ${clock12(value)}`} face={<><Icon name={`time:${partOf(value)}`} size={20} /><b>{clock12(value)}</b></>}>{close => <>
    <div className="when-quick">{['08:00', '13:00', '18:00', '21:00'].map(t => <button key={t} type="button" aria-pressed={t === value} onClick={() => { set(t); close() }}><Icon name={`time:${partOf(t)}`} size={26} />{clock12(t).replace(':00', '')}</button>)}</div>
    <div className="seg" role="group" aria-label="Morning or evening">{[false, true].map(p => <button key={String(p)} type="button" aria-pressed={p === pm} onClick={() => set(`${two(h % 12 + (p ? 12 : 0))}:${m}`)}>{p ? 'pm' : 'am'}</button>)}</div>
    <div className="when-grid six" role="group" aria-label="Hour">{Array.from({ length: 12 }, (_, i) => i + 1).map(n => <button key={n} type="button" aria-pressed={(h % 12 || 12) === n} onClick={() => set(`${two(n % 12 + (pm ? 12 : 0))}:${m}`)}>{n}</button>)}</div>
    <div className="when-grid six minutes" role="group" aria-label="Minutes">{Array.from({ length: 12 }, (_, i) => two(i * 5)).map(n => <button key={n} type="button" aria-pressed={m === n} onClick={() => { set(`${value.slice(0, 2)}:${n}`); close() }}>:{n}</button>)}</div>
  </>}</Pick>
}

/** `past`: a day that has been, such as a reading. Otherwise a day to come. */
export function DayPick({ value, set, today, past, label = 'Day' }: { value: string; set(d: string): void; today: string; past?: boolean; label?: string }) {
  const [month, setMonth] = useState((value || today).slice(0, 7)), say = (d: string) => d === today ? 'Today' : d === addDays(today, 1) ? 'Tomorrow' : d === addDays(today, -1) ? 'Yesterday' : human(d, false)
  return <Pick wide label={`${label}: ${value ? human(value) : 'not chosen'}`} face={<><i className="leaf">{value ? Number(value.slice(8)) : '?'}</i><b>{value ? say(value) : 'Choose'}</b></>}>{close => <>
    <div className="when-quick">{(past ? [0, -1, -7] : [0, 1, 7]).map(n => { const d = addDays(today, n); return <button key={n} type="button" aria-pressed={d === value} onClick={() => { set(d); setMonth(d.slice(0, 7)); close() }}><i className="leaf">{Number(d.slice(8))}</i>{Math.abs(n) === 7 ? (past ? 'Last week' : 'Next week') : say(d)}</button> })}</div>
    <div className="when-month"><button type="button" className="icon small" aria-label="Month before" onClick={() => setMonth(addMonths(month + '-01', -1).slice(0, 7))}><ChevronLeft size={18} /></button><b aria-live="polite">{human(month)}</b><button type="button" className="icon small" aria-label="Month after" onClick={() => setMonth(addMonths(month + '-01', 1).slice(0, 7))}><ChevronRight size={18} /></button></div>
    <div className="when-grid seven">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <small key={i} aria-hidden>{d}</small>)}{weeksOf(month).flat().map((d, i) => d ? <button key={d} type="button" className={d === today ? 'is-today' : ''} aria-label={human(d)} aria-pressed={d === value} disabled={past ? d > today : d < today} onClick={() => { set(d); close() }}>{Number(d.slice(8))}</button> : <i key={`x${i}`} />)}</div>
  </>}</Pick>
}
