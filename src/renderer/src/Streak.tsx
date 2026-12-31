import { language } from './nepali/language.ts'
import { Check, Flame, Smartphone } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { End, Online, Progress } from '../../shared/types.ts'
import { human } from '../../shared/dates.ts'
import { api, onStream } from './api.ts'
import { GoogleMark, Icon, useShell } from './ui.tsx'

/** A flame that fills from the bottom with what is done today. */
const Fire = ({ part, size }: { part: number; size: number }) => <span className="fire" style={{ '--part': part } as CSSProperties} aria-hidden><Flame size={size} /><Flame size={size} /></span>
const ENDS: { [k in End]: string } = { kept: 'done', rest: 'rest day', forgiven: 'missed, forgiven', missed: 'missed', '': 'nothing yet' }
const count = (n: number) => n.toLocaleString('en')
const hours = (m: number) => `${Math.floor(m / 60)} h ${m % 60} min`

/** The phone's day, in the corner: closed, only the streak and the fire. Until a phone shares this record, it leads through connecting one. */
export function Streak() {
  const { data, say } = useShell(), p: Progress | undefined = data.progress, [online, setOnline] = useState<Online | null>(null), see = () => api.online().then(setOnline)
  useEffect(() => { void see(); return onStream(s => { if (s.type === 'changed') void see() }) }, [])
  const ready = !!online?.linked && !!p?.phone, was = useRef<boolean>(null)
  useEffect(() => { if (!online) return; if (ready && was.current === false) say('Your phone is connected'); was.current = ready }, [online, ready])
  // Without a server there is nothing to connect through.
  if (!p || !online?.can) return null
  return ready ? <MyDay p={p} today={data.today} offline={online.state === 'offline'} /> : <Connect online={online} see={see} />
}

/** Three steps, one at a time. The recovery code stays here, also when the card is closed, until the phone has arrived. */
function Connect({ online, see }: { online: Online; see(): Promise<void> }) {
  const { go } = useShell(), [has, setHas] = useState(false), [code, setCode] = useState(''), [noted, setNoted] = useState(false), [waiting, setWaiting] = useState(false), [error, setError] = useState('')
  const link = async () => { setError(''); setWaiting(true); try { setCode(await api.linkGoogle()); await see() } catch (e) { if ((e as Error).message !== 'Stopped') setError((e as Error).message) } finally { setWaiting(false) } }
  const step = online.linked ? 3 : has || online.email ? 2 : 1, settings = () => { document.getElementById('streak')?.hidePopover(); go('settings') }
  return <>
    <button className="streak" popoverTarget="streak"><Smartphone size={22} aria-hidden />Connect your phone</button>
    <section id="streak" className="streak-card connect" popover="auto" aria-label="Connect your phone">
      <header><span className="card-icon"><Smartphone size={26} /></span><div><h2>{['Put Medsis on your phone', 'Link this laptop', code && !noted ? 'Write this code down' : 'Now on your phone'][step - 1]}</h2><p>Step {step} of 3</p></div></header>
      <div className="connect-step" aria-live="polite" key={`${step}${noted}`}>
        {step === 1 && <><p>Your streak, steps and goals come from the Medsis app. It needs an Android phone.</p><button className="btn primary" onClick={() => setHas(true)}>It is on my phone</button></>}
        {step === 2 && (waiting ? <><p>Finish in your browser. Google opened there.</p><button className="btn" onClick={() => api.cancelGoogle()}>Cancel</button></>
          : <><p>Your phone and laptop find each other through your Google account. What they send is locked, and only you can open it.</p>{error && <p className="error" role="alert">{error}</p>}<button className="btn google" onClick={link}><GoogleMark />{online.email ? 'Link Google again' : 'Continue with Google'}</button></>)}
        {step === 3 && code && !noted && <><output className="big-code">{code}</output><p>This is your new recovery code; an older one no longer works. Your phone asks for it, and so does a new laptop.</p><button className="btn primary" onClick={() => setNoted(true)}>I have written it down</button></>}
        {step === 3 && (!code || noted) && <>
          <ol><li>Open Medsis and press <b>I already use Medsis</b></li><li>Choose <b>{online.email}</b></li><li>Type your recovery code{code && <output className="big-code">{code}</output>}</li></ol>
          <p><small>Already using it there? Open its Settings and press <b>Link my Google account</b>.</small></p>
          <p className="connect-wait" role="status"><i />{online.state === 'offline' ? 'No internet now. I will go on when it is back.' : 'Waiting for your phone. This can take a minute.'}</p>
          {!code && <button className="link" onClick={settings}>I don't have the code</button>}</>}
      </div>
    </section>
  </>
}

function MyDay({ p, today, offline }: { p: Progress; today: string; offline: boolean }) {
  const part = p.goals.length ? p.done / p.goals.length : 0
  const days = `${p.streak} ${p.streak === 1 ? 'day' : 'days'} in a row`, title = p.resting ? 'Rest today' : p.streak ? days : 'Today', line = p.resting ? 'Your streak is safe' : p.goals.length ? `${p.done} of ${p.goals.length} done today` : 'No goals yet'
  const numbers = [p.active && ['feet', `${p.active} min`, 'active'], p.sleep && ['night', hours(p.sleep), 'sleep'], p.pulse && ['heart', `${p.pulse}`, 'pulse']].filter(x => !!x) as [string, string, string][]
  return <>
    <button className="streak" popoverTarget="streak" title={line} aria-label={`${days}. ${line}`}><Fire part={part} size={30} /><b>{p.streak}</b></button>
    <section id="streak" className="streak-card" popover="auto" aria-label="My day">
      <header><Fire part={part} size={52} /><div><h2>{title}</h2><p>{line}</p></div></header>
      <ol className="seven">{p.week.map(({ day, end }) => <li key={day} className={`${end} ${day === today ? 'now' : ''}`} aria-label={`${human(day, false)}: ${day > today ? 'to come' : ENDS[end]}`}><span aria-hidden>{new Date(day + 'T12:00').toLocaleDateString(language(), { weekday: 'narrow' })}</span><i>{end === 'kept' && <Check size={14} strokeWidth={4} />}</i></li>)}</ol>
      {p.steps !== undefined && <div className="steps"><p><Icon name="feet" size={20} /><span><b>{count(p.steps)}</b>{p.stepGoal ? ` of ${count(p.stepGoal)}` : ''} steps</span></p>{p.stepGoal && <i style={{ '--part': Math.min(1, p.steps / p.stepGoal) } as CSSProperties} />}</div>}
      {numbers.length > 0 && <ul className="counted">{numbers.map(([icon, n, what]) => <li key={what}><Icon name={icon} size={18} /><b>{n}</b><small>{what}</small></li>)}</ul>}
      <ul className="aims">{p.goals.map(g => <li key={g.id} className={g.part === 1 ? 'done' : ''}><span className="ring" style={{ '--part': g.part } as CSSProperties}><Icon name={g.part === 1 ? 'check' : g.icon} size={16} /></span>{g.title}<span className="sr">{g.part === 1 ? ', done' : g.part ? ', partly done' : ', not done yet'}</span></li>)}</ul>
      {offline && <p><small>No internet now. News from your phone comes later.</small></p>}
    </section>
  </>
}
