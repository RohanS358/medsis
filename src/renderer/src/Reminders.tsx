import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { clock12, human, sign } from '../../shared/dates.ts'
import { api } from './api.ts'
import { grow } from './motion.ts'
import { DayPick, TimePick } from './When.tsx'
import { Fold, Icon, PageFrame, useShell } from './ui.tsx'

const Switch = ({ on, set, label, icon }: { on: boolean; set(v: boolean): void; label: string; icon: string }) => (
  <button className="switch" role="switch" aria-checked={on} onClick={() => set(!on)}><Icon name={icon} size={26} /><b>{label}</b><i /></button>
)

export function Reminders() {
  const { data, refresh, say } = useShell(), r = data.reminders, s = r.settings
  const [text, setText] = useState(''), [date, setDate] = useState(data.today), [time, setTime] = useState('10:00'), [daily, setDaily] = useState(false)
  // The rows stay where they are while she changes a time: one that moves would close the clock between the hour and the minutes.
  const [order] = useState(() => r.slots.map(x => x.id))
  const run = async (f: () => Promise<unknown>) => { try { await f(); await refresh(); return true } catch (e) { say((e as Error).message); return false } }
  return (
    <PageFrame plain title="Reminders">
      <section className="switches">
        <Switch icon="pill" on={s.tablets} set={v => run(() => api.setReminders({ ...s, tablets: v }))} label="My meds" />
        <Switch icon="doctor" on={s.visits} set={v => run(() => api.setReminders({ ...s, visits: v }))} label="Visits and checks" />
        <Switch icon="heart" on={s.checkins} set={v => run(() => api.setReminders({ ...s, checkins: v }))} label="Ask how I am" />
        <Switch icon="leaf" on={s.habits} set={v => run(() => api.setReminders({ ...s, habits: v }))} label="One good habit a day" />
        <Switch icon="medsis" on={r.startsWithLaptop} set={v => run(() => api.startWithLaptop(v))} label="Wake up with the laptop" />
      </section>
      <section><h2>When do you take them?</h2>
        <div className="times">{[...r.slots].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)).map(x => <div key={x.id} className="time-row"><Icon name={sign(x)} size={30} /><span>{x.name}<small>{x.medicines.join(', ')}</small></span><TimePick label={x.name} value={x.time} set={t => run(() => api.setReminders({ ...s, times: { ...s.times, [x.id]: t } }))} /></div>)}</div>
        {r.unclear.length > 0 && <p className="note">Your papers don't say when to take: {r.unclear.join('; ')}. Ask the clinic, then add it below.</p>}
      </section>
      <section><h2>Remind me to...</h2>
        <form className="own" onSubmit={async e => { e.preventDefault(); if (await run(() => api.addReminder({ text, date: daily ? 'daily' : date, time }))) { setText(''); say('I will remind you') } }}>
          <input value={text} onChange={e => setText(e.target.value)} placeholder="Call my daughter" aria-label="What to remind you of" />
          <div className="seg">{[['One day', false], ['Every day', true]].map(([l, v]) => <button type="button" key={String(l)} aria-pressed={daily === v} onClick={() => setDaily(v as boolean)}>{l}</button>)}</div>
          {!daily && <DayPick today={data.today} value={date} set={setDate} />}<TimePick value={time} set={setTime} />
          <button className="btn primary" disabled={!text.trim()}><Icon name="bell" size={18} />Remind me</button>
        </form>
        {r.own.map(o => <div key={o.id} ref={grow} className="entry"><Icon name="bell" size={20} /><div><b>{o.text}</b><span>{o.date === 'daily' ? 'Every day' : human(o.date, false)}, {clock12(o.time)}</span></div><button className="icon small" aria-label={`Remove ${o.text}`} onClick={() => run(() => api.deleteReminder(o.id))}><Trash2 size={18} /></button></div>)}
      </section>
      <Fold icon="ask" title="Good to know">
        <p>Your papers say "morning" and "with meals", never a clock time. Set the times to when you really eat and sleep.</p><p>If you miss a tablet, don't take double. Ask the pharmacist.</p>
        <p>Pop-ups never name your medicines, because others may see the screen. They come while Medsis is running: closing the window is fine, but choosing Quit at the small Medsis sign by the clock stops them.</p>
      </Fold>
    </PageFrame>
  )
}
