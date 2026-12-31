import { Check, Clock, PhoneOff } from 'lucide-react'
import type { Told } from '../../shared/types.ts'
import { clock12 } from '../../shared/dates.ts'
import { api } from './api.ts'
import { grow } from './motion.ts'
import { Icon, useShell } from './ui.tsx'

/** Never says someone knows unless their Medsis really has it. */
export const reached = (t: Told) => t.reply ? `${t.name}: "${t.reply}"` : t.state === 'reached' ? `It has reached ${t.name}` : `${t.name} has not got this yet. Please call.`
export function ToldLine({ t }: { t: Told }) {
  const sure = t.state === 'reached'
  return <li ref={grow} className={t.reply ? 'answered-back' : sure ? '' : 'not-yet'}>{sure ? <Check size={18} strokeWidth={3} /> : t.state === 'waiting' ? <Clock size={18} /> : <PhoneOff size={18} />}{reached(t)}</li>
}

/** What Medsis has taken off her hands, then one small question at a time. Nothing here has to be answered. */
export function Care({ id, live }: { id: number; live: boolean }) {
  const { data, refresh, say, go } = useShell(), e = data.episodes.find(x => x.id === id)
  if (!e) return null
  const run = async (f: () => Promise<unknown>) => { try { await f() } catch (x) { say((x as Error).message) } await refresh() }
  if (e.answers.mistake) return <p className="care-end">Taken back. Nothing is on your doctor's page.</p>
  const q = live ? e.next : null
  return <div className="care">
    <ul className="care-done">
      <li><Check size={18} strokeWidth={3} />Written down{e.times > 1 && `, time number ${e.times}`}</li>
      <li><Check size={18} strokeWidth={3} /><button className="link" onClick={() => go('summary')}>On your summary for the doctor</button></li>
      {e.told.map(t => <ToldLine key={t.name} t={t} />)}
    </ul>
    {q ? <div className="care-ask" key={q.id} ref={grow}>{q.id === 'help' && e.answers.help === 'alone' && <p><b>Press the ambulance number again and keep trying. If anyone is near, call out to them.</b></p>}<h3>{q.title}</h3><div className="care-answers">{q.answers.map(a => <button key={a.id} onClick={() => run(() => api.answerEpisode(id, q.id, a.id))}><Icon name={a.icon} size={22} />{a.label}</button>)}</div>
      {q.id !== 'help' && <div className="row"><button className="link" onClick={() => run(() => api.answerEpisode(id, q.id, 'skip'))}>Skip</button><button className="link" onClick={() => run(() => api.answerEpisode(id, 'stop', 'yes'))}>No more questions</button></div>}</div>
      : <p className="care-end">{e.over ? `Gone by ${clock12(e.over.slice(11))}.${e.urgent ? ' Please still tell a doctor today.' : ''}` : e.checkAt ? `That is all I need. I will ask how you are at ${clock12(e.checkAt.slice(11))}${e.checkAt.slice(0, 10) > data.today ? ' tomorrow' : ''}.` : 'That is all I need.'}</p>}
    {live && <button className="link mistake" onClick={() => run(() => api.dropEpisode(id))}>That was a mistake</button>}
  </div>
}
