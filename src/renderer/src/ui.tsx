import { Annoyed, BedDouble, Bell, BookOpen, CalendarDays, ChartLine, Check, ChevronRight, CircleHelp, Clock, Eye, FileText, Files, Footprints, Frown, GlassWater, HeartPulse, Info, Leaf, Meh, MessageCircle, Moon, Orbit, PenLine, PersonStanding, Phone, Pill, Flame, Minimize2, Sparkles, Zap, Siren, Smile, Soup, Stethoscope, Sun, Sunrise, Sunset, Syringe, Thermometer, TriangleAlert, Users, Utensils, UtensilsCrossed, Volume2, Wind, X } from 'lucide-react'
import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref as Ref_ } from 'react'
import type { Alert, Overview, Place, Ref, Statement } from '../../shared/types.ts'
import { human, sign } from '../../shared/dates.ts'
import { language } from './nepali/language.ts'
import { arrive } from './motion.ts'
import logo from './logo.svg'

/** How much she wants to see at once. Simple is the default. */
export type View = 'simple' | 'compact' | 'technical'
export interface Shell {
  data: Overview
  name: string
  view: View
  refresh(): Promise<void>
  /** Open the side pane at the exact lines a statement came from. */
  show(refs: Ref[]): void
  go(page: Page): void
  /** Start a conversation with a question. */
  ask(text: string): void
  say(text: string): void
}
export type Page = Place
export const ShellContext = createContext<Shell>(null!)
export const useShell = () => useContext(ShellContext)

/** The Medsis logo. The app icon, resources/icon.svg, is drawn from the same shapes. */
export const Mark = ({ size = 24 }: { size?: number }) => <img className="mark" src={logo} width={size} height={size} alt="" />

/** Pictures the backend may ask for by name. */
const ICONS: { [name: string]: typeof Pill } = {
  check: Check, x: X, clock: Clock, bell: Bell, see: Eye, pen: PenLine, paper: FileText, papers: Files, ask: CircleHelp, alert: TriangleAlert, urgent: Siren, info: Info, calendar: CalendarDays, doctor: Stethoscope, people: Users, leaf: Leaf, pill: Pill, talk: MessageCircle, heart: HeartPulse,
  morning: Sunrise, afternoon: Sun, evening: Sunset, meal1: Soup, meal2: Utensils, night: Moon, good: Smile, okay: Meh, bad: Frown, wind: Wind, dizzy: Orbit, tired: BedDouble, fever: Thermometer, stomach: Annoyed, legs: PersonStanding, chart: ChartLine, feet: Footprints, needle: Syringe, pain: Zap, flame: Flame, press: Minimize2, numb: Sparkles, phone: Phone, nofood: UtensilsCrossed, water: GlassWater, book: BookOpen, sound: Volume2,
}
export const Icon = ({ name, size = 24 }: { name: string; size?: number }) => { if (name.startsWith('time:')) return <TimeSign name={name} size={size} />; if (name === 'medsis') return <Mark size={size} />; const I = ICONS[name] ?? CircleHelp; return <I size={size} strokeWidth={size > 40 ? 1.6 : 2} aria-hidden /> }

/** How serious a warning is, by colour, picture and word, so it never depends on seeing the colour. */
const LEVELS = { urgent: ['urgent', 'Urgent'], check: ['alert', 'Take care'], note: ['info', 'Good to know'] } as const
export const Level = ({ level }: { level: Alert['level'] }) => <span className={`level is-${level}`}><Icon name={LEVELS[level][0]} size={18} />{LEVELS[level][1]}</span>

/** Everything that is not needed at first sight waits in one of these. */
export const Fold = ({ title, icon, children, open, ref }: { title: ReactNode; icon?: string; children: ReactNode; open?: boolean; ref?: Ref_<HTMLDetailsElement> }) => { const all = useContext(ShellContext)?.view === 'technical'; return <details ref={ref} key={String(all)} className="fold" open={open || all}><summary>{icon && <Icon name={icon} size={20} />}<span>{title}</span><ChevronRight size={18} /></summary><div className="fold-in">{children}</div></details> }

const SHORT: { [title: string]: string } = { 'Outpatient visit note': 'Visit note', 'Laboratory report': 'Lab report', 'Discharge summary': 'Hospital', 'Diabetic eye screening result': 'Eye screening', 'Vaccination record': 'Vaccination', 'Living with diabetes: patient leaflet': 'Diabetes leaflet' }
export const shortTitle = (t: string) => SHORT[t] ?? t

/** Says where a line came from. Papers are grey, her own words are coral: the two are never mixed up. */
export function Chip({ refs, small: tiny }: { refs: Ref[]; small?: boolean }) {
  const { data, show, view } = useShell(), small = tiny && view !== 'technical'
  const first = refs[0]
  if (!first) return null
  const doc = first.kind === 'paper' ? data.docs.find(d => d.id === first.docId) : null
  const label = first.kind === 'you' ? 'You told me' : doc ? `${shortTitle(doc.title)}${doc.personal ? `, ${human(doc.date, false)}` : ''}` : 'Removed paper'
  const more = new Set(refs.map(r => r.kind === 'paper' ? r.docId : 'you' + r.entryId)).size - 1
  return (
    <button className={`chip from-${first.kind} ${small ? 'small' : ''}`} onClick={() => show(refs)} title={small ? label : first.kind === 'you' ? 'From About me' : 'Show me in the paper'} aria-label={small ? `Where this comes from: ${label}` : undefined}>
      {first.kind === 'you' ? <PenLine size={small ? 15 : 12} /> : <FileText size={small ? 15 : 12} />}{!small && label}{!small && more > 0 && <span className="more">+{more}</span>}
    </button>
  )
}

/** General meanings, shown with a dotted underline and clearly labelled as not from her papers. */
const WORDS: { [w: string]: string } = {
  HbA1c: 'A blood test for average blood sugar over about three months.', LDL: 'A type of cholesterol often called "bad" cholesterol.', HDL: 'A type of cholesterol often called "good" cholesterol.',
  Triglycerides: 'A type of fat in the blood.', Creatinine: 'A waste product in the blood. It is measured to check the kidneys.', creatinine: 'A waste product in the blood. It is measured to check the kidneys.',
  eGFR: 'An estimate of how well the kidneys clean the blood.', Potassium: 'A mineral in the blood.', potassium: 'A mineral in the blood.', 'Urine albumin/creatinine ratio': 'A urine test that checks the kidneys.', ALT: 'A blood test that checks the liver.', TSH: 'A blood test that checks the thyroid gland.',
  Haemoglobin: 'The part of the blood that carries oxygen.', mmHg: 'The unit used for blood pressure.', 'White blood cells': 'Blood cells that fight infection.', BMI: 'A number worked out from weight and height.', floaters: 'Small dark specks that drift across your sight.', phlegm: 'Thick mucus that you cough up.', fasting: 'Not eating for some hours before a test.',
}
const WORD = new RegExp(`\\b(${Object.keys(WORDS).sort((a, b) => b.length - a.length).join('|')})\\b`)
export function Words({ children }: { children: string }) {
  if (language() === 'ne') return <>{children}</> // cut into pieces, a sentence could not be translated
  const out: ReactNode[] = [], seen = new Set<string>()
  let rest = children
  for (let m = rest.match(WORD); m; m = rest.match(WORD)) {
    out.push(rest.slice(0, m.index))
    out.push(seen.has(m[1]) ? m[1] : <span key={out.length} className="word" tabIndex={0}>{m[1]}<span className="tip" role="tooltip">{WORDS[m[1]]}<small>General meaning, not from your papers</small></span></span>)
    seen.add(m[1]); rest = rest.slice(m.index! + m[1].length)
  }
  return <>{out}{rest}</>
}

export const Line = ({ s }: { s: Statement }) => <p className={s.quote ? 'line quote' : 'line'}><Words>{s.text}</Words> <Chip refs={s.refs} /></p>

export function PageFrame({ title, plain, lead, actions, children }: { title: string; /** The tab above already says it. */ plain?: boolean; lead?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return <div className="scroll"><div className="page" ref={arrive}><header className={plain && !actions ? 'sr' : 'page-head'}><div><h1 className={plain ? 'sr' : ''}>{title}</h1>{lead && <p className="lead">{lead}</p>}</div>{actions && <div className="row">{actions}</div>}</header>{children}</div></div>
}

/** A text box that grows with its text. */
export function Grow({ value, onChange, onEnter, ...rest }: { value: string; onChange(v: string): void; onEnter?(): void } & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'>) {
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { const b = box.current!; b.style.height = 'auto'; b.style.height = b.scrollHeight + 'px' }, [value])
  return <textarea ref={box} rows={1} value={value} onChange={e => onChange(e.target.value)} onKeyDown={e => { if (onEnter && e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); onEnter() } }} {...rest} />
}

/** Google's own mark, as its rules for sign-in buttons ask. */
export const GoogleMark = () => <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>

export function useBusy() {
  const [busy, set] = useState(false)
  return [busy, async (fn: () => Promise<unknown>) => { set(true); try { await fn() } finally { set(false) } }] as const
}

/** When a tablet is taken: a rising sun, a full sun, a setting sun or a moon. A small plate in the corner means with a meal. */
function TimeSign({ name, size }: { name: string; size: number }) {
  const [, part, meal] = name.split(':')
  return <i className={`sign is-${part}`} style={{ '--s': `${size * 1.5 / 16}rem` } as CSSProperties} aria-hidden><Icon name={part} />{meal && <i className="plate"><Utensils strokeWidth={2.6} /></i>}</i>
}
/** The signs for one tablet, each with its word. A tablet with no clear time gets a plain pill. */
export function Takes({ name }: { name: string }) {
  const mine = (t: string) => t.startsWith(name + ' '), at = useShell().data.reminders.slots.filter(x => x.medicines.some(mine))
  return <span className="takes">{at.length ? at.map(x => { const food = x.food.filter(mine); return <span key={x.id} className="take" title={food.length ? 'With a meal' : undefined}><Icon name={sign({ part: x.part, food })} size={28} />{x.part[0].toUpperCase() + x.part.slice(1)}</span> }) : <span className="take"><i className="sign" style={{ '--s': '2.6rem' } as CSSProperties}><Icon name="pill" /></i></span>}</span>
}
