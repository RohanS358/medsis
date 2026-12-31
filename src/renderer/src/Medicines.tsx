import { CalendarPlus, Check, ChevronDown, Pencil, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Disagreement, MedEvent, Medicine, StripResult } from '../../shared/types.ts'
import { human } from '../../shared/dates.ts'
import { api } from './api.ts'
import { LookBox, Picture } from './Look.tsx'
import { grow } from './motion.ts'
import { Chip, Fold, Icon, PageFrame, Takes, useShell } from './ui.tsx'

const how = (m: Medicine) => m.how.replace(/^./, c => c.toUpperCase())
const WHAT: { [a in MedEvent['action']]: (e: MedEvent) => string } = {
  started: e => `Started: ${e.mg} mg ${e.how}`, changed: e => `Changed to ${e.mg} mg ${e.how}`, confirmed: e => `Continued at ${e.mg} mg`,
  stopped: () => 'Stopped', course: e => `Short course: ${e.mg} mg ${e.how}`, reported: e => `Listed as ${e.mg} mg. Copied from what you said, not checked`,
}
const PILES: { title: string; cls: string; icon: string; verdicts: StripResult['verdict'][] }[] = [
  { title: 'Keep', cls: 'now', icon: 'check', verdicts: ['current'] }, { title: 'Ask the pharmacist', cls: 'ask', icon: 'ask', verdicts: ['old-dose', 'unknown'] }, { title: 'Take back', cls: 'back', icon: 'x', verdicts: ['stopped', 'finished'] },
]

export function Medicines({ at }: { /** Opened to see what two papers disagree about. */ at?: 'questions' | 'clash' }) {
  const { data } = useShell()
  const now = data.medicines.filter(m => m.status === 'current'), gone = data.medicines.filter(m => m.status !== 'current')
  const clash = (m: Medicine) => data.disagreements.filter(d => d.medicine === m.name), waits = (m: Medicine) => clash(m).some(d => !d.question?.done)
  const first = at === 'clash' ? [...now, ...gone].find(waits) : undefined, row = (m: Medicine) => <Row key={m.name} m={m} clash={clash(m)} show={m === first} />
  const allergy = data.docs.flatMap(d => d.sections.filter(s => s.title === 'Allergies').flatMap(s => s.passages.map(p => ({ p, d })))).find(x => /\(/.test(x.p.text))
  return (
    <PageFrame plain title="My meds">
      {allergy && <p className="allergy"><Icon name="alert" size={24} /><b>Allergy: {allergy.p.text.replace(/\.$/, '')}</b><Chip small refs={[{ kind: 'paper', docId: allergy.d.id, lines: allergy.p.lines, quote: allergy.p.text }]} /></p>}
      <section aria-label="What you take now" className="meds">{now.map(row)}</section>
      <Fold icon="x" title={`Not any more: ${gone.length}`} open={gone.some(waits)}><div className="meds past">{gone.map(row)}</div></Fold>
    </PageFrame>
  )
}

function Row({ m, clash, show }: { m: Medicine; clash: Disagreement[]; show: boolean }) {
  const { view, data } = useShell(), [open, setOpen] = useState(view === 'technical' || show), [look, setLook] = useState(false), box = useRef<HTMLElement>(null), waits = clash.find(d => !d.question?.done)
  useEffect(() => { if (show) box.current?.scrollIntoView({ block: 'center' }) }, [])
  return (
    <article className="med" ref={box}>
      <button className="med-look" aria-label={`Choose how ${m.name} looks`} title={`Choose how ${m.name} looks`} onClick={() => setLook(true)}><Picture name={m.name} look={data.looks[m.name]} size={m.status === 'current' ? 48 : 34} /><i><Pencil size={12} strokeWidth={2.6} /></i></button>
      {look && <LookBox name={m.name} close={() => setLook(false)} />}
      <button className="med-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Takes name={m.name} />
        <span className="med-name">{m.name}{m.purpose && <small title="General meaning, not from your papers">{m.purpose}</small>}</span>
        <span className="med-dose">{m.status === 'current' ? <><b>{m.mg} mg</b>{how(m)}</> : <>{m.status === 'stopped' ? 'Stopped' : 'Finished'} {human(m.since)}</>}
          {waits && <span className="level is-check"><Icon name="alert" size={16} />{waits.b.text === 'Stopped' ? 'Another paper still lists it' : `Another paper says ${waits.a.text.match(/^[\d.]+ mg/)?.[0] ?? waits.a.text}`}</span>}</span>
        <ChevronDown size={20} className={open ? 'turn' : ''} />
      </button>
      {open && clash.map(d => <Clash key={d.id} d={d} />)}
      {open && <ol className="story" ref={grow}>{m.events.map((e, i) => <li key={i} className={e.action === 'reported' ? 'weak' : ''}><time>{human(e.date)}</time><span>{WHAT[e.action](e)}</span><Chip refs={[e.ref]} /></li>)}</ol>}
    </article>
  )
}

/** Two papers that say different things about this tablet: which one to go by, why, and whether the doctor has been asked. */
function Clash({ d }: { d: Disagreement }) {
  const { refresh, go, say } = useShell(), q = d.question, asked = async (done: boolean) => { await api.updateQuestion(q!.id, { done }); refresh() }
  if (q?.done) return <div className="clash" ref={grow}><p><Check size={18} />You asked your doctor about the paper that says {d.a.text}. <Chip refs={[d.a.ref]} /></p>{q.answer && <p>{q.answer}</p>}<div className="row"><button className="link" onClick={() => go('questions')}>{q.answer ? 'See the list' : 'Write down the answer'}</button><button className="link" onClick={() => asked(false)}>Not asked yet</button></div></div>
  return (
    <div className="clash waits-on" ref={grow} role="group" aria-label={d.title}>
      <ul>
        <li className="stands"><Icon name="check" size={22} /><span><small>Go by this one</small><strong>{d.b.text}</strong></span><Chip refs={[d.b.ref]} /></li>
        <li><Icon name="x" size={22} /><span><small>Not this one</small><strong className="struck">{d.a.text}</strong></span><Chip refs={[d.a.ref]} /></li>
      </ul>
      <p>{d.settled} <Chip small refs={[d.settledBy]} /></p>
      {q ? <><p><Icon name="doctor" size={18} />On your list for the doctor</p><div className="row"><button className="btn" onClick={() => asked(true)}><Check size={16} />I have asked</button><button className="link" onClick={() => go('questions')}>See the list</button></div></>
        : <button className="btn" onClick={async () => { await api.addQuestion(d.ask, d.title, d.a.ref); await refresh(); say('Added to your questions for the visit') }}><CalendarPlus size={16} />Ask the doctor about this</button>}
    </div>
  )
}

/** She types what is printed on each old strip, and it goes on the right pile. */
export function Strips() {
  const { data, refresh, say } = useShell()
  const [text, setText] = useState('')
  const check = async () => { try { await api.checkStrip(text); setText(''); await refresh() } catch (e) { say((e as Error).message) } }
  const strip = (s: StripResult, open: boolean) => <Fold key={s.id} ref={grow} open={open} title={<><span className="foil">{s.typed}</span><b>{s.title}</b></>}>
    <p>{s.guessed && <em>I read this as {s.name}. Check the spelling. </em>}{s.body} <Chip refs={s.refs} /></p><button className="link" aria-label={`Remove ${s.typed}`} onClick={async () => { await api.removeStrip(s.id); refresh() }}><X size={16} />Remove</button></Fold>
  return (
    <PageFrame title="What is on the strip?">
      <form className="inline drawer" onSubmit={e => { e.preventDefault(); check() }}>
        <input autoFocus value={text} onChange={e => setText(e.target.value)} placeholder="Amlodipine 5 mg" aria-label="What is printed on the strip" />
        <button className="btn primary" disabled={!text.trim()}>Check</button>
      </form>
      <div className="piles">{PILES.map(p => { const list = data.strips.filter(s => p.verdicts.includes(s.verdict)); return <section key={p.cls} className={`pile ${p.cls}`}><h2><Icon name={p.icon} size={24} />{p.title}</h2>{list.map(s => strip(s, s === data.strips[0]))}</section> })}</div>
    </PageFrame>
  )
}
