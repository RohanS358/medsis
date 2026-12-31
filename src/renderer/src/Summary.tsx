import { ChevronRight, Printer, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Series } from '../../shared/types.ts'
import { ago, clock12, human } from '../../shared/dates.ts'
import { forDoctor, story } from '../../shared/episodes.ts'
import { MAIN, shown, summary, type Drug, type Fact } from '../../shared/summary.ts'
import { api } from './api.ts'
import { Body } from './Body.tsx'
import { grow } from './motion.ts'
import { Questions } from './Questions.tsx'
import { Flag, homeDots, Plot } from './Results.tsx'
import { onePage } from './sheet.ts'
import { Picture } from './Look.tsx'
import { Fold, Icon, PageFrame, Takes, Words, useBusy, useShell, type Page } from './ui.tsx'

/** Her health at a glance, for anyone with medical knowledge: a picture first, few words. Any line opens the paper it came from; each heading opens its full page. */
export function Summary({ at }: { /** Opened to see her questions. */ at?: 'questions' | 'clash' }) {
  const { data, name, say, go, refresh } = useShell(), happened = forDoctor(data.episodes, data.today), asked = useRef<HTMLDivElement>(null)
  useEffect(() => { if (at) asked.current?.scrollIntoView({ block: 'center' }) }, [at])
  const s = summary(data), sheet = useRef<HTMLElement>(null), [busy, run] = useBusy()
  const print = () => run(async () => { try { if (await api.savePdf(onePage(sheet.current!), `Health summary ${name.replace(/[^\p{L}\p{M}\p{N} ]/gu, '')} ${data.today}.pdf`, true)) say('Saved. You can print it or send it.') } catch { say('I could not save it. Please try again.') } })
  const part = (title: string, body: ReactNode, to?: Page, cls = '') => <section className={cls}><h2>{to ? <button className="to" onClick={() => go(to)}>{title}<ChevronRight size={16} /></button> : <span className="to">{title}</span>}</h2>{body}</section>
  const list = (facts: Fact[], none?: string) => <List facts={facts} none={none} />
  const now = s.medicines.filter(m => !m.past), past = s.medicines.filter(m => m.past), life = [...s.family.map(f => ({ ...f, icon: 'people' })), ...s.habits.map(f => ({ ...f, icon: 'leaf' }))]
  const numbers = [...s.numbers, ...s.fine]
  return (
    <PageFrame plain title="Summary" actions={<button className="btn primary" disabled={busy} onClick={print}><Printer size={20} />Print or save</button>}>
      <article className="brief-sheet" ref={sheet}>
        <header><div><h2>{name}</h2><p>{s.about.join(' · ')}</p></div><p><span className="on-paper">{human(data.today)}. Times are counted from this day.<br /></span>{s.visit && <span title={human(s.visit.date)}>Next visit {ago(s.visit.date, data.today)}</span>}{s.contacts[0] && <><br />Family: {s.contacts[0]}</>}</p></header>
        <div className={`first ${s.allergies.length ? 'is-red' : ''}`}><Icon name="alert" size={26} /><b>Allergy</b>{list(s.allergies, 'None recorded. Please ask.')}</div>
        {s.attention.length > 0 && part('Needs attention', <ul>{s.attention.map((f, i) => <Line key={i} f={f} cls={f.urgent ? 'urgent' : ''} />)}</ul>)}
        {s.spots.length > 0 && <Body spots={s.spots} sex={s.sex} />}
        <div className="halves">
          {part('Conditions', list(s.conditions), 'history')}
          {part('Takes now', <>{now.length ? <ul>{now.map(m => <Tablet key={m.name} m={m} />)}</ul> : <p className="none">None recorded</p>}{s.remedies.length > 0 && list(s.remedies.map(f => ({ ...f, icon: 'leaf' })))}</>, 'medicines')}
          {past.length > 0 && part('Stopped', list(past.map(m => ({ ...m, icon: 'x' }))), 'medicines')}
          {part('Checks and vaccines', list(s.checks), 'visit')}
          {(s.assessment || s.advice.length > 0) && <div className="doctor">
            {s.assessment && part('The doctor said', <><ul>{s.assessment.facts.map((f, i) => <Line key={i} f={{ ...f, text: `"${f.text}"` }} />)}</ul><p className="none">{s.assessment.by}</p></>, 'papers', 'said-by')}
            {s.advice.length > 0 && part('What the doctor asked', <ul>{s.advice.map((f, i) => <Asked key={i} f={f} />)}</ul>, undefined, s.advice.every(f => f.hers) ? 'on-screen' : '')}
          </div>}
          {life.length > 0 && part('Family and habits', list(life), 'history')}
        </div>
        {part('Questions to ask', <div ref={asked}><div className="on-screen"><Questions every={at === 'questions'} /></div>{s.questions.length ? <ol className="on-paper">{s.questions.map(q => <li key={q.id}>{q.text}</li>)}</ol> : <p className="none on-paper">None yet</p>}</div>)}
        {happened.length > 0 && <section className="happened on-screen"><h2>What happened</h2>{happened.map(g => <Fold key={g.what} icon={g.urgent ? 'urgent' : 'heart'} title={<><b>{g.what}</b><small>{g.often}</small></>}>
        {g.episodes.map(e => <div key={e.id} className="moment"><time>{human(e.at.slice(0, 10), false)}, {clock12(e.at.slice(11))}</time><p>{story(e)} <q>{e.said}</q></p><button className="icon small" aria-label={`Remove ${g.what}, ${human(e.at.slice(0, 10), false)}`} onClick={async () => { await api.dropEpisode(e.id); refresh() }}><Trash2 size={16} /></button></div>)}</Fold>)}</section>}
        {(numbers.length > 0 || s.home.length > 0) && <Fold icon="chart" title="Numbers">
          {numbers.length > 0 && <Numbers of={numbers} />}
          {s.home.length > 0 && <><h3>Measured at home</h3>{list(s.home.map(f => ({ ...f, icon: 'heart' })))}</>}</Fold>}
        <p className="from">{s.papers && `From ${s.papers}. `}Put together by Medsis from the patient's own papers and notes. Ranges are the laboratory's, not personal targets. Two arrows mean past a general alert limit. Please check against the originals.</p>
      </article>
    </PageFrame>
  )
}

/** `children`: what belongs to this line, under it. */
export function Line({ f, cls = '', children }: { f: Fact; cls?: string; children?: ReactNode }) {
  const { show } = useShell(), body = <>{f.icon && <i className="pic"><Icon name={f.icon} size={20} /></i>}<span><b>{f.text}</b>{f.more && <em> {f.more}</em>}{f.own && <small className="said"> said by patient</small>}</span></>
  return <li className={cls}>{f.refs.length ? <button className="fact" title="Where this comes from" onClick={() => show(f.refs)}>{body}</button> : <div className="fact">{body}</div>}{children}</li>
}
export const List = ({ facts, none = 'None recorded' }: { facts: Fact[]; none?: string }) => facts.length ? <ul>{facts.map((f, i) => <Line key={i} f={f} />)}</ul> : <p className="none">{none}</p>
export const Numbers = ({ of }: { of: Series[] }) => <table><thead><tr><th>Test</th><th>First</th><th aria-label="Trend" /><th>Latest</th><th>Laboratory's range</th><th>Now</th></tr></thead><tbody>{of.map(x => <Row key={x.key} s={x} />)}</tbody></table>
/** One thing a doctor asked for. A job can be ticked; what a later paper already shows as done can't be unticked. */
function Asked({ f }: { f: ReturnType<typeof summary>['advice'][number] }) {
  const { refresh, say } = useShell()
  if (!f.job) return <Line f={f} cls={`${f.done ? 'is-done' : ''} ${f.hers ? 'on-screen' : ''}`} />
  return <li className={`asked ${f.done ? 'is-done' : ''}`}><ul><Line f={f} /></ul><button className="btn small on-screen" onClick={async () => { try { await api.tickJob(f.job!, !f.done); await refresh() } catch (e) { say((e as Error).message) } }}>{f.done ? 'Not done' : 'Done'}</button></li>
}
export function Tablet({ m, look }: { m: Drug; /** Someone else's own picture of it. On her page for the doctor there is none. */ look?: string }) {
  const { show } = useShell(), body = <>{look && <Picture name={m.name} look={look} size={32} />}<Takes name={m.name} /><span><b>{m.name} {m.dose}</b><em> {m.text.slice(`${m.name} ${m.dose}`.length).replace(/^[, ]+/, '')}</em><small> {m.more}</small></span></>
  return <li>{m.refs.length ? <button className="fact" title="Where this comes from" onClick={() => show(m.refs)}>{body}</button> : <div className="fact">{body}</div>}</li>
}

/** One test on one line. Pressing it opens the chart. On paper, what the body picture already shows is left out. */
function Row({ s }: { s: Series }) {
  const { data } = useShell(), [open, setOpen] = useState(false), a = s.points[0], b = s.points.at(-1)!, time = (d: string) => <small title={human(d)}>{ago(d, data.today)}</small>
  return <>
    <tr className={MAIN.includes(s.key) && s.key !== 'weight' ? 'on-screen' : ''}>
      <th scope="row"><button className="fact" aria-expanded={open} onClick={() => setOpen(!open)}>{s.label}</button></th>
      <td>{a !== b && <>{shown(a)} {time(a.date)}</>}</td><td><Spark s={s} /></td><td><b>{shown(b)}</b> {s.unit} {time(b.date)}</td><td>{s.range}</td><td><Flag s={s} /></td>
    </tr>
    {open && <tr className="deeper"><td colSpan={6}><div ref={grow}><Plot s={s} own={homeDots(data, s)} />{s.doctorSays && <p>"<Words>{s.doctorSays.text}</Words>" <small>{ago(s.doctorSays.date, data.today)}</small></p>}</div></td></tr>}
  </>
}
function Spark({ s }: { s: Series }) {
  if (s.points.length < 2) return null
  const v = s.points.map(p => p.value), lo = Math.min(...v), hi = Math.max(...v), t = s.points.map(p => Date.parse(p.date)), at = v.map((n, i) => [3 + (t[i] - t[0]) / (t.at(-1)! - t[0] || 1) * 64, hi === lo ? 11 : 4 + (hi - n) / (hi - lo) * 14])
  return <svg className="spark" viewBox="0 0 72 22" width="72" height="22" aria-hidden="true"><polyline points={at.map(p => p.join()).join(' ')} /><circle cx={at.at(-1)![0]} cy={at.at(-1)![1]} r="2.6" /></svg>
}
