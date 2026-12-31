import { language, hasVoice } from './nepali/language.ts'
import { Check, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import type { Card } from '../../shared/types.ts'
import { clock12, daysBetween, human, sign } from '../../shared/dates.ts'
import { api } from './api.ts'
import { Picture } from './Look.tsx'
import { Help } from './Help.tsx'
import { grow } from './motion.ts'
import { Chip, Icon, Level, Mark, useShell } from './ui.tsx'
import { stopRinging } from './sound.ts'
import { MAIN, moved, shown } from '../../shared/summary.ts'
import { hush, speak } from './voice.ts'

const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Hello' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

/** Medsis leads with one quiet note at a time, answered with a tap. With nothing to say there is no note. The day's tablets show only when they are the subject, or when all is quiet. */
export function Today() {
  const { data, name, view, refresh, go, ask, say } = useShell(), [pick, setPick] = useState(''), card = data.cards.find(c => c.key === pick) ?? data.cards[0]
  const kin = card?.key.startsWith('kin:') // about someone else: the numbers on her own cards are for her
  const [back, setBack] = useState(''), [ticked, setTicked] = useState(false), [aloud, setAloud] = useState(false), [busy, setBusy] = useState(false)
  useEffect(() => { setAloud(false); return hush }, [card?.key])
  useEffect(() => { if (back) { const t = setTimeout(() => setBack(''), Math.max(1600, back.length * 70)); return () => clearTimeout(t) } }, [back])
  const reply = async (a: Card['answers'][number]) => {
    if (busy) return
    setBusy(true)
    if (/^(dose|late):/.test(card.key)) stopRinging() // answered, also with "Later"
    try { const words = await api.answerCard(card.key, a.id); setTicked(/^(dose|late):/.test(card.key)); if (!a.ask && !a.go) setBack(words); await refresh(); if (a.ask) ask(a.ask); else if (a.go) go(a.go) } catch (e) { say((e as Error).message); await refresh() } finally { setBusy(false) }
  }
  const read = () => { if (aloud) { hush(); setAloud(false) } else { setAloud(true); speak(card.say, failed => { setAloud(false); if (failed) say('I could not say this aloud') }) } }
  const visit = data.upcoming.find(u => u.id === 'visit'), days = visit ? daysBetween(data.today, visit.date) : -1
  const picture = (inside: ReactNode) => <span className="card-icon">{inside}</span>
  return <div className="today">
    <h1 className="hello">{greeting()}, {name}</h1>
    {visit && days >= 0 && <button className="visit-on" onClick={() => go('visit')}><Icon name="doctor" size={22} />Your visit: <b>{new Date(visit.date + 'T12:00').toLocaleDateString(language(), { weekday: 'long' })}, {human(visit.date)}</b><span>{days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}</span></button>}
    {back ? <section key="back" ref={grow} className="card note tone-teal" role="status" onClick={() => setBack('')}>{picture(<Mark size={26} />)}<div className="note-text"><h2>{back}</h2></div></section>
      : card ? <section key={card.key} ref={grow} className={`card note tone-${card.tone} ${card.level ? 'warns' : ''} ${card.brief ? 'brief' : ''} ${kin ? 'kin' : ''} ${card.brief && data.warming ? 'warming' : ''}`} aria-live="polite">
        {picture(<Icon name={card.icon} size={26} />)}
        <div className="note-text">{card.level && <Level level={card.level} />}<h2>{card.title}</h2>{card.detail && <p>{card.detail} {card.refs && <Chip refs={card.refs} small />}</p>}{card.brief && <ul>{card.brief.map(b => <li key={b.text}><Icon name={b.icon} size={20} />{b.text}</li>)}</ul>}</div>
        <div className={card.faces ? 'faces' : card.tiles ? 'tiles' : 'answers'}>{card.answers.map(a => <button key={a.id} disabled={busy} className={card.faces || card.tiles ? `tile face-${a.id}` : `big ${a.quiet ? 'quiet' : ''}`} onClick={() => reply(a)}><Icon name={a.icon} size={card.faces ? 34 : card.tiles ? 24 : 20} />{a.label}</button>)}</div>
        {hasVoice() && <button className="listen" aria-label={aloud ? 'Stop talking' : 'Explain this to me aloud'} title={aloud ? 'Stop' : 'Explain it to me'} onClick={read}>{aloud ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>}
        {card.level === 'urgent' && !kin && <Help emergency={card.emergency} />}
      </section>
      : null}
    {view === 'simple' ? (back ? ticked : !card || /^(dose|late):/.test(card.key)) && <DayStrip />
      : <aside className="glance" aria-label="At a glance">
        <section><h2>Meds today</h2><DayStrip /></section>
        {data.cards.length > 1 && <section><h2>Also for you</h2>{data.cards.filter(c => c !== card).map(c => <button key={c.key} ref={grow} className={`next tone-${c.tone}`} onClick={() => setPick(c.key)}><Icon name={c.icon} size={20} />{c.title}</button>)}</section>}
        {view === 'technical' && <section><h2>Latest numbers</h2>{data.series.filter(x => MAIN.includes(x.key)).map(x => { const a = x.points[0], b = x.points.at(-1)!; return <button key={x.key} className="next" onClick={() => go('results')}>{x.label}<span><b>{shown(b)}</b> {x.unit}<small>{a === b ? '' : `${moved(a, b)} ${shown(a)}`}</small></span></button> })}</section>}
      </aside>}
  </div>
}

/** The day's tablets as four pictures: ticked, due, not yet, or not sure. */
export function DayStrip() {
  const { data: { reminders: r, looks, medicines }, view, refresh } = useShell(), d = new Date(), now = d.getHours() * 60 + d.getMinutes()
  return <div className="strip-day" ref={grow} role="group" aria-label="Today's meds">{r.slots.map(s => {
    const done = r.taken.includes(s.id), wait = now - minutes(s.time), state = done ? 'done' : wait > 60 ? 'late' : wait >= 0 ? 'due' : 'later'
    return <button key={s.id} className={`slot is-${state}`} role="checkbox" aria-checked={done} aria-label={`${s.name}, ${s.medicines.join(', ')}, ${clock12(s.time)}`} title={s.medicines.join(', ')} onClick={async () => { await api.tookDose(s.id, !done); refresh() }}>
      <span className="slot-icon"><Icon name={sign(s)} size={33} />{done && <i className="badge"><Check size={13} strokeWidth={4} /></i>}{state === 'late' && <i className="badge">?</i>}</span>{clock12(s.time)}<span className="slot-meds">{medicines.filter(m => s.medicines.some(x => x.startsWith(m.name + ' '))).slice(0, 3).map(m => <Picture key={m.name} name={m.name} look={looks[m.name]} size={30} />)}</span>{view === 'technical' && <small>{s.medicines.join(', ')}</small>}</button>
  })}</div>
}
