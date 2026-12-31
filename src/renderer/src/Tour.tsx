import { ChevronRight, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ORGANS } from './anatomy.ts'
import { Figure, Part } from './Body.tsx'
import { ambulance } from './Help.tsx'
import { hasVoice } from './nepali/language.ts'
import { Icon, useShell } from './ui.tsx'
import { hush, speak } from './voice.ts'

/** Set when an account is made, gone when she has seen the tour or skipped it. */
export const tourDue = () => localStorage.getItem('tour') === 'due'
export const setTourDue = (due: boolean) => due ? localStorage.setItem('tour', 'due') : localStorage.removeItem('tour')

/* The pictures: flat, bright, hard bands of light and shade, no outlines. They keep their colours in the dark. */
const INK = '#195a5f', TEAL = '#12b8b0', SHADE = '#0d8a84', PALE = '#c4ebe8', AMBER = '#f0a81c', LINE = '#c5d9d8', WHITE = '#fff'
const Rule = ({ x, y, w, c = LINE }: { x: number; y: number; w: number; c?: string }) => <rect x={x} y={y} width={w} height="6" rx="3" fill={c} />
const Sheet = ({ x, y, turn = 0, children }: { x: number; y: number; turn?: number; children?: ReactNode }) => <g transform={`translate(${x} ${y}) rotate(${turn} 36 46)`}><rect width="72" height="92" rx="8" fill={WHITE} /><path d="M58 0h6a8 8 0 0 1 8 8v76a8 8 0 0 1-8 8h-6z" fill="#e6f1f0" /><rect x="10" y="12" width="26" height="8" rx="4" fill={TEAL} /><Rule x={10} y={30} w={42} /><Rule x={10} y={42} w={36} />{children}<Rule x={10} y={66} w={40} /><Rule x={10} y={78} w={28} /></g>
const Person = ({ x, c, d }: { x: number; c: string; d: string }) => <g transform={`translate(${x} 0)`}><circle cy="76" r="13" fill={c} /><path d="M0 63a13 13 0 0 1 0 26z" fill={d} /><path d="M-24 122a24 26 0 0 1 48 0a5 5 0 0 1-5 5h-38a5 5 0 0 1-5-5z" fill={c} /><path d="M0 96a24 26 0 0 1 24 26a5 5 0 0 1-5 5H0z" fill={d} /></g>
const PICTURES: { [k: string]: () => ReactNode } = {
  papers: () => <>
    <g className="t1"><Sheet x={78} y={44} turn={-14} /></g><g className="t2"><Sheet x={170} y={44} turn={14} /></g>
    <g className="t3"><Sheet x={124} y={36}><Rule x={10} y={54} w={44} c={AMBER} /></Sheet></g>
    <g className="t4"><path d="M70 104h52l12 14h116a10 10 0 0 1 10 10v44a10 10 0 0 1-10 10H70a10 10 0 0 1-10-10v-58a10 10 0 0 1 10-10z" fill={TEAL} /><path d="M236 118h14a10 10 0 0 1 10 10v44a10 10 0 0 1-10 10h-14z" fill={SHADE} /><path d="M74 130v30" stroke={WHITE} strokeWidth="5" strokeLinecap="round" opacity=".7" /></g>
  </>,
  ask: () => <>
    <g className="t1"><path d="M44 36h74a16 16 0 0 1 16 16v26a16 16 0 0 1-16 16H76l-18 16v-16h-14a16 16 0 0 1-16-16V52a16 16 0 0 1 16-16z" fill={INK} /><path d="M72 56q2-9 11-9q10 0 10 9q0 6-6 9q-4 2-4 6" fill="none" stroke={WHITE} strokeWidth="6" strokeLinecap="round" /><circle cx="83" cy="82" r="3.800" fill={WHITE} /></g>
    <g className="t2"><rect x="60" y="112" width="122" height="60" rx="16" fill={TEAL} /><path d="M158 112h8a16 16 0 0 1 16 16v28a16 16 0 0 1-16 16h-8z" fill={SHADE} /><Rule x={76} y={126} w={66} c={WHITE} /><Rule x={76} y={139} w={74} c="#ffd77a" /><Rule x={76} y={152} w={44} c={WHITE} /></g>
    <g className="t3"><Sheet x={216} y={40}><Rule x={10} y={54} w={44} c={AMBER} /></Sheet></g>
    <path className="t4" d="M156 142C196 142 188 97 222 97" fill="none" stroke={AMBER} strokeWidth="4" strokeLinecap="round" strokeDasharray="1 9" />
  </>,
  meds: () => <>
    <g className="t1"><path d="M90 158l-10 16M150 158l10 16" stroke={INK} strokeWidth="9" strokeLinecap="round" /><circle cx="120" cy="106" r="60" fill={INK} /><circle cx="120" cy="106" r="47" fill={WHITE} /><path d="M120 59a47 47 0 0 1 0 94z" fill="#e6f1f0" /><path d="M120 74v32l20 13" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /><circle cx="120" cy="106" r="6" fill={AMBER} /></g>
    <g className="t2"><path d="M70 58a22 22 0 0 1 32-20zM170 58a22 22 0 0 0-32-20z" fill={AMBER} /></g>
    <g className="t3"><rect x="206" y="76" width="54" height="20" rx="6" fill={INK} /><path d="M208 100h50a10 10 0 0 1 10 10v56a10 10 0 0 1-10 10h-50a10 10 0 0 1-10-10v-56a10 10 0 0 1 10-10z" fill={TEAL} /><path d="M246 100h12a10 10 0 0 1 10 10v56a10 10 0 0 1-10 10h-12z" fill={SHADE} /><rect x="198" y="118" width="70" height="34" fill={WHITE} /><Rule x={208} y={126} w={40} /><Rule x={208} y={138} w={28} /></g>
    <path className="t4" d="M46 82q-9 24 0 48M31 74q-14 32 0 64" fill="none" stroke={AMBER} strokeWidth="6" strokeLinecap="round" />
  </>,
  health: () => <>
    <svg x="101" y="4" width="118" height="196" viewBox="38 2 124 206" className="figure-map t1"><Figure sex="" />{(['lungs', 'kidneys', 'heart'] as const).map(id => <g key={id} className="organ is-plain">{ORGANS[id].strokes.map((s, i) => <Part key={i} s={s} />)}</g>)}</svg>
    <g className="t2"><rect x="16" y="54" width="78" height="46" rx="12" fill={WHITE} /><path d="M28 86l14-10 12 6 24-16" fill="none" stroke={TEAL} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /><path d="M94 77H122" stroke={INK} strokeWidth="2.500" /></g>
    <g className="t3"><rect x="226" y="104" width="78" height="46" rx="12" fill={WHITE} /><Rule x={238} y={116} w={30} c={INK} /><Rule x={238} y={130} w={52} /><path d="M226 127L190 116" stroke={INK} strokeWidth="2.500" /></g>
  </>,
  unwell: () => <>
    <path className="t1" d="M104 60q-20 40 0 80M82 46q-32 54 0 108M216 60q20 40 0 80M238 46q32 54 0 108" fill="none" stroke="#e58a7c" strokeWidth="8" strokeLinecap="round" />
    <g className="t2"><rect x="118" y="18" width="84" height="164" rx="16" fill={INK} /><rect x="125" y="28" width="70" height="144" rx="9" fill={WHITE} /><path d="M176 28h10a9 9 0 0 1 9 9v126a9 9 0 0 1-9 9h-10z" fill="#e6f1f0" /><text x="160" y="84" textAnchor="middle" fontSize="30" fontWeight="700" fill={INK}>{ambulance().slice(0, 4)}</text></g>
    <g className="t3"><circle cx="160" cy="132" r="22" fill="#c93a3d" /><path d="M160 110a22 22 0 0 1 0 44z" fill="#a42528" /><path d="M151 123q3-3 5 0l2 4-3 3q2 5 7 7l3-3 4 2q3 2 0 5q-5 4-13-3t-5-15z" fill={WHITE} /></g>
  </>,
  yours: () => <>
    <g className="t1"><rect x="88" y="44" width="144" height="100" rx="12" fill={INK} /><rect x="97" y="53" width="126" height="82" rx="6" fill={PALE} /><path d="M182 53h35a6 6 0 0 1 6 6v70a6 6 0 0 1-6 6h-69z" fill="#a9dfdb" /><path d="M70 146h180l8 14a6 6 0 0 1-5 9H67a6 6 0 0 1-5-9z" fill={TEAL} /><path d="M66 160h188l4 0a6 6 0 0 1-5 9H67a6 6 0 0 1-5-9z" fill={SHADE} /></g>
    <g className="t2"><path d="M146 92v-9a14 14 0 0 1 28 0v9" fill="none" stroke={INK} strokeWidth="7" /><rect x="138" y="90" width="44" height="34" rx="8" fill={AMBER} /><path d="M160 90h14a8 8 0 0 1 8 8v18a8 8 0 0 1-8 8h-14z" fill="#d18d0b" /><circle cx="160" cy="105" r="4.500" fill={INK} /><path d="M160 106v8" stroke={INK} strokeWidth="4" strokeLinecap="round" /></g>
    <g className="t3"><Person x={42} c={TEAL} d={SHADE} /></g><g className="t4"><Person x={280} c={TEAL} d={SHADE} /></g>
  </>,
}
interface Step { picture: string; title: string; text: string; where: [icon: string, place: string]; say: string[] }
const STEPS: Step[] = [
  { picture: 'papers', title: 'Give me your papers', text: 'Reports, prescriptions, hospital letters. I put them in order.', where: ['papers', 'Papers'], say: ['Give me the papers from your doctor or the hospital, as a file or a photo.', 'I read them, put them in order, and tell you what they say in plain words.'] },
  { picture: 'ask', title: 'Ask me about them', text: 'I show you the line in the paper where the answer comes from.', where: ['medsis', 'Today'], say: ['You can ask me things, like when your next visit is, or what a tablet is for.', 'I answer only from your papers, and one tap shows you the exact line.'] },
  { picture: 'meds', title: 'I remind you of your meds', text: 'You choose the times. It rings until you answer.', where: ['bell', 'Reminders'], say: ['Turn on reminders and choose the times that suit you.', 'When a medicine is due, I ring until you tell me you took it, or ask me to come back later.'] },
  { picture: 'health', title: 'See how you are', text: 'Your numbers beside the body, on one page for the doctor too.', where: ['heart', 'Summary'], say: ['Here you see each part of the body with the numbers from your papers.', 'You can print it as one page and take it to your doctor.'] },
  { picture: 'unwell', title: 'Not feeling well?', text: 'Tell me. If it is dangerous, I show you who to call.', where: ['medsis', 'Today'], say: ['If something hurts or feels wrong, tell me at once.', 'If it could be dangerous, I show the number to call straight away. In an emergency, call first.'] },
  { picture: 'yours', title: 'It stays yours', text: 'All is locked on this laptop. Your family sees only what you choose.', where: ['people', 'Family'], say: ['Everything you give me stays on this laptop, locked with your password.', 'Your family sees nothing unless you share it, and you choose what.'] },
]

/** What Medsis can do, one thing at a time. */
export function Tour({ close }: { close(): void }) {
  const { name } = useShell(), box = useRef<HTMLDialogElement>(null), [at, setAt] = useState(0), [aloud, setAloud] = useState(false), step = STEPS[at], last = at === STEPS.length - 1, Picture = PICTURES[step.picture]
  useEffect(() => { box.current!.showModal() }, [])
  useEffect(() => { setAloud(false); return hush }, [at])
  const read = () => { if (aloud) { hush(); setAloud(false) } else { setAloud(true); speak(step.say, () => setAloud(false)) } }
  return <dialog ref={box} className="dial tour" aria-label="What I can do for you" onClose={close}>
    <svg key={at} className={`tour-picture is-${step.picture}`} viewBox="0 0 320 200" aria-hidden="true"><circle cx="160" cy="112" r="92" className="tour-disc" /><Picture /></svg>
    <div className="tour-text" key={step.picture} aria-live="polite">
      <small>{last ? 'You can see this again in Settings.' : at ? `${at + 1} of ${STEPS.length}` : `Hello, ${name}. This is what I can do.`}</small><h2>{step.title}</h2><p>{step.text}</p>
      <span className="tour-where"><small>You find it here:</small><Icon name={step.where[0]} size={20} /><b>{step.where[1]}</b></span>
    </div>
    {hasVoice() && <button className="listen" aria-label={aloud ? 'Stop talking' : 'Explain this to me aloud'} title={aloud ? 'Stop' : 'Explain it to me'} onClick={read}>{aloud ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>}
    <div className="tour-dots" aria-hidden="true">{STEPS.map((s, i) => <i key={s.title} className={i === at ? 'on' : ''} />)}</div>
    <div className="tour-row">{at ? <button className="btn" onClick={() => setAt(at - 1)}>Back</button> : <button className="btn" onClick={() => box.current!.close()}>Skip the tour</button>}<button className="btn primary" autoFocus onClick={() => last ? box.current!.close() : setAt(at + 1)}>{last ? "Let's start" : <>Next<ChevronRight size={18} /></>}</button></div>
  </dialog>
}
