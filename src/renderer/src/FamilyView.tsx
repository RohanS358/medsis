import { ArrowLeft, Check, RefreshCw } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import type { DoseSlot, Overview, Person, Update } from '../../shared/types.ts'
import { clock12, human } from '../../shared/dates.ts'
import { theirs, type Drug } from '../../shared/summary.ts'
import { api } from './api.ts'
import { Body } from './Body.tsx'
import { Line, List, Numbers, Tablet } from './Summary.tsx'
import { Fold, Icon, PageFrame, ShellContext, useBusy, useShell } from './ui.tsx'

const at = (t: string) => `${human(t.slice(0, 10))} at ${clock12(t.slice(11))}`
const REPLIES = ['I am calling you now', 'I am coming to you', 'I have seen it']
const MOOD: Record<string, string> = { good: 'Feels good', okay: 'Feels so-so', bad: 'Does not feel well' }

/** Someone else's update, in the look of the summary. "See what they see" shows the same, so she sees exactly this. Without `reply` there is nothing to press. */
export function UpdateView({ u, reply }: { u: Update; reply?(item: string, words: string): void }) {
  const shell = useShell(), t = theirs(u), s = u.shares, all = u.episodes ?? [], open = all.filter(e => e.urgent && !e.over && !e.mistake), before = all.filter(e => !open.includes(e)), notes = (u.notes ?? []).slice(0, 3), about = u.about
  // The parts of the summary are shared with her own page. In here they find this person's day, and nothing of hers.
  const slots = (u.doses ?? []).map(d => { const [, part = 'morning', meal] = d.icon?.split(':') ?? []; return { id: d.name, name: d.name, time: d.time, medicines: d.medicines, part, food: meal ? d.medicines : [] } as unknown as DoseSlot })
  const data = { today: u.at.slice(0, 10), history: [], reminders: { slots } } as unknown as Overview
  const answers = (item: string, said: string) => said ? <p className="you-said"><Check size={16} strokeWidth={3} />You answered: {said}</p>
    : reply && <div className="row">{REPLIES.map((w, i) => <button key={w} className={`btn ${i ? '' : 'primary'}`} onClick={() => reply(item, w)}>{w}</button>)}</div>
  const part = (title: string, body: ReactNode) => <section><h2><span className="to">{title}</span></h2>{body}</section>
  const drug = (m: Update['medicines'][number]): Drug => ({ name: m.name, dose: m.mg ? `${m.mg} mg` : '', past: false, text: `${m.name}${m.mg ? ` ${m.mg} mg` : ''}, ${m.how}`, more: m.purpose, refs: [] })
  const now = u.medicines.filter(m => m.status === 'current'), past = u.medicines.filter(m => m.status !== 'current'), life = [...t.family.map(f => ({ ...f, icon: 'people' })), ...t.habits.map(f => ({ ...f, icon: 'leaf' }))]
  const day = about ? [MOOD[about.mood], about.of > 0 && `${about.done} of ${about.of} goals`, about.steps && `${about.steps} steps`, about.streak > 1 && `${about.streak} days in a row`].filter(Boolean) as string[] : []
  return <ShellContext.Provider value={{ ...shell, data, name: u.from, show: () => {} }}><article className="brief-sheet theirs">
    <header><div><h2>{u.from}</h2>{[t.sex, ...day].filter(Boolean).map(x => <span key={x} className="trait">{x}</span>)}</div><p>Updated {at(u.at)}</p></header>
    {open.length + notes.length + u.alerts.length + u.disagreements.length > 0 && part('Needs attention', <ul className="needs">
      {open.map(e => <Line key={`e${e.id}`} cls="urgent" f={{ icon: 'urgent', text: e.what, more: at(e.at), refs: [] }}><div className="under"><p>"{e.said}"</p>{e.story && <p>{e.story}</p>}{e.quiet && <p><b>Medsis asked how they are and got no answer.</b></p>}<p>Call now. If you can't reach them, get local medical help.</p>{answers(`e${e.id}`, e.reply)}</div></Line>)}
      {notes.map(n => <Line key={`n${n.id}`} f={{ icon: 'talk', text: `"${n.text}"`, more: at(n.at), refs: [] }}><div className="under">{answers(`n${n.id}`, n.reply)}</div></Line>)}
      {u.alerts.map((a, i) => <Line key={`a${i}`} cls={a.level === 'urgent' ? 'urgent' : ''} f={{ icon: 'alert', text: a.title, more: a.body, refs: [] }} />)}
      {u.disagreements.map(d => <Line key={d.title} f={{ icon: 'pill', text: d.title, more: d.settled, refs: [] }} />)}
    </ul>)}
    {(s.medicines || t.allergies.length > 0) && <div className={`first ${t.allergies.length ? 'is-red' : ''}`}><Icon name="alert" size={26} /><b>Allergy</b><List facts={t.allergies} none="None recorded. Please ask." /></div>}
    {t.spots.length > 0 && <Body spots={t.spots} sex={t.sex} />}
    <div className="halves">
      {s.history && part('Conditions', <List facts={t.conditions} />)}
      {(s.medicines || t.remedies.length > 0) && part('Takes now', <>{now.length ? <ul>{now.map(m => <Tablet key={m.name} m={drug(m)} look={about?.looks?.[m.name]} />)}</ul> : s.medicines && <p className="none">None recorded</p>}{t.remedies.length > 0 && <List facts={t.remedies.map(f => ({ ...f, icon: 'leaf' }))} />}</>)}
      {past.length > 0 && part('Stopped', <List facts={past.map(m => ({ icon: 'x', text: `${m.name}${m.mg ? ` ${m.mg} mg` : ''}`, more: `${m.status} on ${human(m.since)}`, refs: [] }))} />)}
      {slots.length > 0 && part(`Meds on ${human(u.at.slice(0, 10), false)}`, <div className="doses">{u.doses!.map(d => <div key={d.name} className={`dose is-${d.state}`}><span className="state">{d.state === 'taken' && <Check size={15} strokeWidth={3} />}</span><time>{clock12(d.time)}</time><span className="when-sign">{d.icon && <Icon name={d.icon} size={22} />}</span><span><b>{d.medicines.join(', ') || d.name}</b><small>{d.state === 'taken' ? 'Ticked as taken' : d.state === 'missed' ? 'Not ticked. It may only be the tick that was forgotten' : 'Later'}</small></span></div>)}</div>)}
    </div>
    {(t.numbers.length > 0 || t.home.length > 0) && <Fold icon="chart" title="Numbers">{t.numbers.length > 0 && <Numbers of={t.numbers} />}{t.home.length > 0 && <><h3>Measured at home</h3><List facts={t.home.map(f => ({ ...f, icon: 'heart' }))} /></>}</Fold>}
    <div className="halves">
      {s.visits && part('Doctor visits', <List facts={u.upcoming.map(x => ({ icon: 'calendar', text: x.title, more: `${x.when}. ${x.note}`, refs: [] }))} />)}
      {!!about?.said.length && part('The doctor said', <><List facts={about.said.map(text => ({ text: `"${text}"`, refs: [] }))} /><p className="none">{about.saidBy}</p></>)}
      {life.length > 0 && part('Family and habits', <List facts={life} />)}
      {u.reminders.length > 0 && part('Reminders', <List facts={u.reminders.map(r => ({ icon: 'bell', text: r.text, more: `${r.date === 'daily' ? 'every day' : human(r.date)} at ${clock12(r.time)}`, refs: [] }))} />)}
    </div>
    {u.questions.length > 0 && part('Questions to ask', <ol>{u.questions.map(q => <li key={q}>{q}</li>)}</ol>)}
    {before.length + t.felt.length > 0 && <Fold icon="heart" title={`How ${u.from} has been`}><ul>{before.map(e => <Line key={e.id} f={{ text: e.what, more: `${at(e.at)}. ${e.mistake ? 'Pressed by mistake.' : e.story}`, refs: [] }} />)}{t.felt.map((f, i) => <Line key={`f${i}`} f={f} />)}</ul></Fold>}
    {!!about?.papers.length && <Fold icon="papers" title={`Papers: ${about.papers.length}`}><List facts={about.papers.map(p => ({ ...p, refs: [] }))} /></Fold>}
    {!Object.values(s).some(Boolean) && <p className="none">Nothing is shared.</p>}
    <p className="from">Copied by rules from {u.from}'s papers and notes. No AI wrote any of it, and it is not medical advice.</p>
  </article></ShellContext.Provider>
}

/** Someone who shares theirs with her. Read only: she can answer them, and nothing else. */
export function PersonView({ p }: { p: Person }) {
  const { refresh, say, go } = useShell(), [busy, run] = useBusy()
  useEffect(() => { if (!document.hidden) void api.openedPerson(p.id).then(fresh => { if (fresh) void refresh() }) }, [p])
  const then = (f: () => Promise<string | void>) => run(async () => { try { const m = await f(); if (m) say(m) } catch (e) { say((e as Error).message) } await refresh() })
  return <PageFrame title={p.update ? `How ${p.name} is doing` : p.name} lead={p.problem} actions={<><button className="btn" onClick={() => go('family')}><ArrowLeft size={18} />Back</button><button className="btn" disabled={busy} onClick={() => then(() => api.checkPeople(true))}><RefreshCw size={18} />{busy ? 'Looking for them…' : 'Check now'}</button></>}>
    {p.update && <UpdateView u={p.update} reply={(item, words) => then(async () => { await api.replyTo(p.id, item, words); return `Sent to ${p.name}` })} />}
  </PageFrame>
}
