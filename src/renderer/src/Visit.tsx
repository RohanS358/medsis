import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef, useState } from 'react'
import { addMonths, ago, clock12, daysBetween, human, sign, weeksOf } from '../../shared/dates.ts'
import { dayItems, dayWords } from '../../shared/days.ts'
import { api } from './api.ts'
import { grow } from './motion.ts'
import { DayStrip } from './Today.tsx'
import { TimePick } from './When.tsx'
import { Chip, Icon, PageFrame, useBusy, useShell } from './ui.tsx'

const FACES = [['good', 'Good'], ['okay', 'So-so'], ['bad', 'Not well']] as const
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** Her health by the day: one big calendar, and beside it the day she pressed. */
export function Visit() {
  const { data } = useShell(), items = dayItems(data), log = new Map(data.log.map(x => [x.day, x]))
  const visit = data.upcoming.find(u => u.id === 'visit'), away = visit ? daysBetween(data.today, visit.date) : -1
  const [day, setDay] = useState(data.today), [month, setMonth] = useState(data.today.slice(0, 7)), [way, setWay] = useState(0)
  const panel = useRef<HTMLElement>(null), cal = useRef<HTMLElement>(null)
  const open = (d: string) => {
    if (d.slice(0, 7) !== month) { setWay(d > month ? 1 : -1); setMonth(d.slice(0, 7)) }
    setDay(d)
    // On a narrow window the day is below the calendar, so it comes into view.
    if (panel.current && cal.current && panel.current.offsetTop >= cal.current.offsetTop + cal.current.offsetHeight) panel.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  const move = (n: number) => { const m = addMonths(month + '-01', n).slice(0, 7); setWay(n); setMonth(m); setDay(data.today.startsWith(m) ? data.today : [...items.keys()].filter(d => d.startsWith(m)).sort()[0] ?? m + '-01') }
  const later = data.upcoming.filter(u => u !== visit)
  // These are known to the month, never to the day, so they are never put on one.
  const loose = later.filter(u => u.id !== 'pneumonia' && u.date.startsWith(month))
  const mine = data.log.filter(x => x.day.startsWith(month)), ticks = mine.reduce((n, x) => n + x.taken.length, 0)
  return (
    <PageFrame title={!visit ? 'My calendar' : away > 1 ? `${away} days to go` : away === 1 ? 'Tomorrow' : away === 0 ? 'Today' : 'After your visit'} lead={visit && <>{human(visit.date)}, {visit.title.replace('Visit to ', '')} <Chip small refs={[visit.ref]} /></>}
      actions={visit && away >= 0 && day !== visit.date && <button className="btn" onClick={() => open(visit.date)}><Icon name="doctor" size={20} />Get ready for it</button>}>
      <div className="days"><div className="plan">
        <section className="cal" aria-label="Calendar" ref={cal}>
          <header><h2 aria-live="polite">{human(month)}</h2>{day !== data.today && <button className="btn small" onClick={() => open(data.today)}>Today</button>}<button className="icon small" aria-label="Month before" onClick={() => move(-1)}><ChevronLeft size={20} /></button><button className="icon small" aria-label="Month after" onClick={() => move(1)}><ChevronRight size={20} /></button></header>
          <table>
            <thead><tr>{WEEK.map(d => <th key={d} scope="col" abbr={d}>{d.slice(0, 3)}</th>)}</tr></thead>
            <tbody key={month} className={way ? (way > 0 ? 'later-month' : 'earlier-month') : ''}>{weeksOf(month).map((week, i) => <tr key={i}>{week.map((d, j) => {
              if (!d) return <td key={j} />
              const list = items.get(d) ?? [], was = log.get(d)
              return <td key={j}><button className={['day', d === data.today && 'is-today', was?.mood && `felt-${was.mood}`].filter(Boolean).join(' ')} aria-pressed={d === day} aria-current={d === data.today ? 'date' : undefined} aria-label={dayWords(d, list, was?.mood, was?.taken.length)} onClick={() => open(d)}>
                <span className="day-top"><b>{Number(d.slice(8))}</b>{was?.mood && <Icon name={was.mood} size={18} />}</span>
                {list.slice(0, 2).map((x, k) => <span key={k} className={`bit is-${x.kind}`}><Icon name={x.icon} size={14} /><span>{x.short}</span></span>)}{(!!was?.taken.length || list.length > 2) && <span className="day-end">{!!was?.taken.length && <b><Check size={13} strokeWidth={3.5} />{was.taken.length}</b>}{list.length > 2 && <small>+{list.length - 2}</small>}</span>}
              </button></td>
            })}</tr>)}</tbody>
          </table>
          {(mine.length > 0 || loose.length > 0) && <div className="tally">
            {FACES.map(([id, label]) => { const n = mine.filter(x => x.mood === id).length; return n > 0 && <span key={id} className={`face-${id}`}><Icon name={id} size={20} /><b>{n}</b> {label.toLowerCase()}</span> })}
            {ticks > 0 && <span className="face-good"><Check size={18} strokeWidth={3} /><b>{ticks}</b> {ticks === 1 ? 'meds time' : 'meds times'} ticked</span>}
            {loose.map(u => <span key={u.id}><Icon name="calendar" size={18} /><b>{u.title}</b> this month, no day yet</span>)}
          </div>}
        </section>
        <Day key={day} day={day} box={panel} />
      </div></div>
      {later.length > 0 && <section className="ahead"><h2>Coming up</h2><ul>{later.map(u => <li key={u.id}><button className="to" onClick={() => open(data.today.startsWith(u.date.slice(0, 7)) ? data.today : u.date.slice(0, 7) + '-01')}><Icon name={/vaccin/i.test(u.title) ? 'needle' : /eye/i.test(u.title) ? 'see' : 'calendar'} size={22} /><span><b>{u.title}</b><small>{u.when}</small></span></button><p>{u.note} <Chip small refs={[u.ref]} /></p></li>)}</ul></section>}
    </PageFrame>
  )
}

/** One day: what happened or will happen, and the one or two things she can write down. */
function Day({ day, box }: { day: string; box: React.Ref<HTMLElement> }) {
  const { data, refresh, say, go, show } = useShell(), [busy, run] = useBusy(), was = data.log.find(x => x.day === day), list = dayItems(data).get(day) ?? []
  const today = day === data.today, past = day < data.today, visit = data.upcoming.find(u => u.id === 'visit' && u.date === day), face = FACES.find(([id]) => id === was?.mood)
  const bring = data.docs.flatMap(d => d.sections.flatMap(s => s.passages)).findLast(p => /^Bring all current medicines/i.test(p.text))
  const todo = visit && !past ? [...visit.note.split(/(?<=\.)\s+/), ...bring ? [bring.text] : []].filter(Boolean) : [], daily = past ? [] : data.reminders.own.filter(r => r.date === 'daily')
  const does = (f: () => Promise<unknown>, done = '') => run(async () => { try { await f(); await refresh(); if (done) say(done) } catch (e) { say((e as Error).message) } })
  return (
    <section className="on-day" aria-label={human(day)} ref={box}>
      <header><h2>{today ? 'Today' : WEEK[new Date(day).getUTCDay()]}</h2><p>{human(day)}{!today && `, ${ago(day, data.today)}`}</p></header>
      {today && <div><h3>How do you feel?</h3><div className="how">{FACES.map(([id, label]) => <button key={id} className={`tile face-${id}`} aria-pressed={was?.mood === id} disabled={busy} onClick={() => does(() => api.feel(id))}><Icon name={id} size={30} />{label}</button>)}</div>
        {was?.mood === 'bad' && <button className="btn" ref={grow} onClick={() => go('home')}><Icon name="talk" size={20} />Tell me what is wrong</button>}</div>}
      {past && face && <p className={`felt face-${face[0]}`}><Icon name={face[0]} size={30} /><b>{face[1]}</b></p>}
      {today && data.reminders.slots.length > 0 && <div><h3>Meds</h3><DayStrip /></div>}
      {past && !!was?.taken.length && <div><h3>Meds you ticked</h3><div className="ticked">{was.taken.map(id => { const s = data.reminders.slots.find(x => x.id === id); return <span key={id}><Icon name={s ? sign(s) : 'pill'} size={26} />{s ? s.part[0].toUpperCase() + s.part.slice(1) : 'Meds'}</span> })}</div></div>}
      {(list.length > 0 || daily.length > 0) && <ul className="day-list">{list.map((x, i) => <li key={i}>{(() => { const inside = <><i className={`bit is-${x.kind}`}><Icon name={x.icon} size={20} /></i><span><b>{x.title}</b>{x.more && <small>{x.more}</small>}</span></>; return x.refs.length ? <button title="Where this comes from" onClick={() => show(x.refs)}>{inside}</button> : <div>{inside}</div> })()}</li>)}
        {daily.map(r => <li key={r.id}><div><i className="bit is-own"><Icon name="bell" size={20} /></i><span><b>{r.text}</b><small>Every day, {clock12(r.time)}</small></span></div></li>)}</ul>}
      {todo.length > 0 && <div><h3>Get ready</h3><ul className="day-list">{todo.map(t => <li key={t}><div><i className="bit is-visit"><Icon name={/not eat/i.test(t) ? 'nofood' : /water/i.test(t) ? 'water' : /blood test/i.test(t) ? 'needle' : /medicine/i.test(t) ? 'pill' : 'check'} size={20} /></i><span><b>{t}</b></span></div></li>)}</ul></div>}
      {past && !list.length && !was && <p className="none">Nothing written down for this day.</p>}
      {today || past ? <Measured busy={busy} save={(kind, value) => does(() => api.saveEntry({ category: 'reading', data: { kind, value, when: day } }), 'Written down')} /> : <Remind busy={busy} save={(text, time) => does(() => api.addReminder({ text, date: day, time }), 'I will remind you')} />}
    </section>
  )
}
const KINDS = [['Blood pressure', '126/78'], ['Blood sugar', '110'], ['Weight', '67']] as const
function Measured({ busy, save }: { busy: boolean; save(kind: string, value: string): void }) {
  const [kind, setKind] = useState(0), [value, setValue] = useState('')
  return <form className="write" onSubmit={e => { e.preventDefault(); save(KINDS[kind][0], value.trim()); setValue('') }}><h3>Did you measure something?</h3>
    <div className="seg">{KINDS.map(([k], i) => <button type="button" key={k} aria-pressed={kind === i} onClick={() => setKind(i)}>{k.replace('Blood ', '').replace(/^./, c => c.toUpperCase())}</button>)}</div>
    <div className="row"><input value={value} onChange={e => setValue(e.target.value)} placeholder={KINDS[kind][1]} aria-label={KINDS[kind][0]} maxLength={20} /><button className="btn primary" disabled={busy || !value.trim()}>Save</button></div></form>
}
function Remind({ busy, save }: { busy: boolean; save(text: string, time: string): void }) {
  const [text, setText] = useState(''), [time, setTime] = useState('10:00')
  return <form className="write" onSubmit={e => { e.preventDefault(); save(text.trim(), time); setText('') }}><h3>Remind me on this day</h3>
    <input value={text} onChange={e => setText(e.target.value)} placeholder="Call the clinic" aria-label="What to remind you of" maxLength={200} />
    <div className="row"><TimePick value={time} set={setTime} /><button className="btn primary" disabled={busy || !text.trim()}>Remind me</button></div></form>
}
