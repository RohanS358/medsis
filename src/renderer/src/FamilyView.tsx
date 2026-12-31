import { Check, FolderOpen, Plus, RefreshCw, Settings as Gear, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { Account, Online, Person, Update } from '../../shared/types.ts'
import { clock12, human } from '../../shared/dates.ts'
import { api, onStream, platform } from './api.ts'
import { arrive, fromBelow, grow } from './motion.ts'
import { Settings, useLook } from './Settings.tsx'
import { Fold, Icon, Level, Mark, useBusy } from './ui.tsx'

const at = (t: string) => `${human(t.slice(0, 10))} at ${clock12(t.slice(11))}`
const num = (p: { value: number; value2?: number }) => (p.value2 ? `${p.value}/${p.value2}` : `${p.value}`)
const dose = (m: { mg: number | null; how: string }) => [m.mg && `${m.mg} mg`, m.how].filter(Boolean).join(' ')

/** One update, as a page. The same view is used for Maya's "See what they see", so she sees exactly this. */
export function UpdateView({ u, reply }: { u: Update; reply?(item: string, words: string): void }) {
  const all = u.episodes ?? [], now_ = all.filter(e => e.urgent && !e.over), before = all.filter(e => !now_.includes(e))
  const Answers = ({ item, said }: { item: string; said: string }) => said ? <p className="you-said"><Check size={16} strokeWidth={3} />You answered: {said}</p> : reply ? <div className="row">{['I am calling you now', 'I am coming to you', 'I have seen it'].map((w, i) => <button key={w} className={`btn ${i ? '' : 'primary'}`} onClick={() => reply(item, w)}>{w}</button>)}</div> : null
  const now = u.medicines.filter(m => m.status === 'current'), stopped = u.medicines.filter(m => m.status === 'stopped')
  return <>
    {now_.map(e => <section key={e.id} className="alert is-urgent"><Level level="urgent" /><h2>{u.from} has a warning sign</h2><h3>{e.what}</h3><p>"{e.said}" <small>{at(e.at)}</small></p>{e.story && <p>{e.story}</p>}{e.quiet && <p><b>Medsis asked how they are and got no answer.</b></p>}<p>Call now. If you can't reach them, get local medical help.</p><Answers item={`e${e.id}`} said={e.reply} /></section>)}
    {(u.notes ?? []).slice(0, 3).map(n => <section key={n.id} className="alert is-note"><h3>{u.from} says</h3><p>"{n.text}" <small>{at(n.at)}</small></p><Answers item={`n${n.id}`} said={n.reply} /></section>)}
    {u.alerts.map((a, i) => <section key={i} className={`alert is-${a.level}`}><Level level={a.level} /><h3>{a.title}</h3><p>{a.body}</p></section>)}
    {before.length > 0 && <section><h2>How {u.from} has been</h2><div className="lines">{before.map(e => <p key={e.id}><b>{e.what}</b>, {at(e.at)}. {e.mistake ? 'Pressed by mistake.' : e.story}</p>)}</div></section>}
    {u.doses && <section><h2>Meds on {human(u.at.slice(0, 10), false)}</h2><div className="doses">{u.doses.map(d => <div key={d.name} className={`dose is-${d.state}`}><span className="state">{d.state === 'taken' && <Check size={15} strokeWidth={3} />}</span><time>{clock12(d.time)}</time><span className="when-sign">{d.icon && <Icon name={d.icon} size={22} />}</span><span><b>{d.medicines.join(', ') || d.name}</b><small>{d.state === 'taken' ? 'Ticked as taken' : d.state === 'missed' ? 'Not ticked. It may only be the tick that was forgotten' : 'Later'}</small></span></div>)}</div></section>}
    {now.length > 0 && <section><h2>Medicines now</h2><div className="lines">{now.map(m => <p key={m.name}><b>{m.name}</b> {dose(m)} {m.purpose && <small>{m.purpose}</small>}</p>)}</div>{stopped.map(m => <p key={m.name} className="note">{m.name} was stopped on {human(m.since)}.</p>)}{u.allergies.length > 0 && <p className="allergy-line">Allergy: {u.allergies.join(', ')}</p>}</section>}
    {u.disagreements.map(d => <section key={d.title}><h2>{d.title}</h2><p>{d.settled}</p></section>)}
    {u.results.length > 0 && <Fold icon="chart" title="Results"><div className="table-wrap"><table><thead><tr><th>Test</th><th>First</th><th>Latest</th><th>The doctor wrote</th></tr></thead><tbody>{u.results.map(r => { const a = r.points[0], b = r.points.at(-1)!; return <tr key={r.label}><th scope="row">{r.label}</th><td>{a === b ? '' : <>{num(a)} <small>{human(a.date.slice(0, 7), false)}</small></>}</td><td>{num(b)} {r.unit} <small>{human(b.date.slice(0, 7), false)}</small></td><td>{r.doctorSays ? `"${r.doctorSays.text}"` : ''}</td></tr> })}</tbody></table></div></Fold>}
    {u.upcoming.length > 0 && <Fold icon="calendar" title="Coming up" open><ul className="later">{u.upcoming.map(x => <li key={x.id}><b>{x.title}</b><span>{x.when}</span><p>{x.note}</p></li>)}</ul></Fold>}
    {u.questions.length > 0 && <Fold icon="doctor" title={`Questions for the doctor: ${u.questions.length}`}><div className="lines">{u.questions.map(q => <p key={q}>{q}</p>)}</div></Fold>}
    {u.reminders.length > 0 && <section><h2>Reminders</h2><div className="lines">{u.reminders.map(r => <p key={r.text + r.time}>{r.text}, {r.date === 'daily' ? 'every day' : human(r.date)} at {clock12(r.time)}</p>)}</div></section>}
    {u.history.length > 0 && <section><h2>What {u.from} wrote</h2><div className="lines">{u.history.map((h, i) => <p key={i}>{[h.data.who, h.data.kind, h.data.what, h.data.value, h.data.dose, h.data.often, h.data.when, h.data.note].filter(Boolean).join(', ')}{(h.data.taking === 'No' || h.data.ongoing === 'No') && ' (not any more)'}</p>)}</div></section>}
    {!Object.values(u.shares).some(Boolean) && <p className="empty">Nothing is shared.</p>}
    <p className="note">Copied by rules from {u.from}'s papers and notes. No AI wrote any of it, and it is not medical advice.</p>
  </>
}

/** The family's side of the app. */
export function FamilySide({ account, onOut }: { account: Account; onOut(): void }) {
  const name = account.name, [look, setLook] = useLook(account, () => api.signOut().then(onOut)), [settings, setSettings] = useState(false)
  const [people, setPeople] = useState<Person[]>([]), [adding, setAdding] = useState(false), [who, setWho] = useState(0), [code, setCode] = useState(''), [address, setAddress] = useState(''), [message, setMessage] = useState(''), [busy, run] = useBusy(), [sure, setSure] = useState(false)
  const [online, setOnline] = useState<Online | null>(null), load = useCallback(() => { api.online().then(setOnline); return api.people().then(setPeople) }, [])
  useEffect(() => { load(); return onStream(s => { if (s.type === 'changed' || s.type === 'open') load() }) }, [load])
  useEffect(() => { if (message) { const t = setTimeout(() => setMessage(''), 6000); return () => clearTimeout(t) } }, [message])
  const go = (f: () => Promise<string | void>) => run(async () => { try { setMessage((await f()) || '') } catch (e) { setMessage((e as Error).message) } await load() })
  const p = people[who] ?? people[0], form = adding || !people.length
  const file = <button className="btn" disabled={busy || !people.length} onClick={() => go(async () => { const n = await api.openUpdateFile(); return n && `Opened the update from ${n}` })}><FolderOpen size={16} />Open an update file</button>
  return (
    <div className={`app ${platform}`}><main>
      <div className="top drag"><Mark size={24} />Medsis for {name}</div>
      {settings ? <><button className="icon close-settings" aria-label="Close settings" onClick={() => setSettings(false)}><X size={22} /></button><Settings account={account} look={look} setLook={setLook} ai={null} refresh={load} say={setMessage} onOut={onOut} /></> : <div className="scroll"><div className="page" key={p?.id} ref={arrive}>
        <header className="page-head"><div><h1>{p ? (p.update ? `How ${p.name} is doing` : p.name) : 'Add someone you look after'}</h1>
          {p && <p className="lead">{p.update ? `Update from ${at(p.update.at)}` : online?.linked ? 'Waiting for the first update. It comes by itself.' : 'Open an update file, or check that both laptops are on the same Wi-Fi.'}{p.problem && ` · ${p.problem}`}</p>}</div>
          <div className="row">{p && <>{(p.address || online?.linked) && <button className="btn" disabled={busy} onClick={() => go(() => api.checkPeople())}><RefreshCw size={16} />Check now</button>}{file}<button className="icon" aria-label="Add another person" onClick={() => setAdding(!adding)}><Plus size={18} /></button></>}<button className="icon" aria-label="Settings" onClick={() => setSettings(true)}><Gear size={18} /></button></div></header>
        {people.length > 1 && <div className="tabs" role="tablist">{people.map((x, i) => <button key={x.id} role="tab" aria-selected={x === p} onClick={() => setWho(i)}>{x.name}</button>)}</div>}
        {form && <form className="entry-form" ref={grow} onSubmit={e => { e.preventDefault(); go(async () => { await api.addPerson(code, address); setCode(''); setAddress(''); setAdding(false); return address ? 'Connected' : online?.linked ? 'Saved. Updates come by themselves.' : 'Saved. Now open the update file they sent you.' }) }}>
          <p>Ask them for the invitation code. It is in their Medsis, under Family.</p>
          <label>Invitation code<input autoFocus value={code} onChange={e => setCode(e.target.value)} placeholder="ABCD-EFGH-…" autoComplete="off" spellCheck={false} /></label>
          <label>Their address on your Wi-Fi, if you are in the same home<input value={address} onChange={e => setAddress(e.target.value)} placeholder="192.168.1.20" /></label>
          {online?.can && !online.linked && <p>Not in the same home? Link your Google account in Settings, and updates come by themselves.</p>}
          <div className="row"><button className="btn primary" disabled={busy || !code.trim()}>Connect</button>{adding && <button type="button" className="btn" onClick={() => setAdding(false)}>Cancel</button>}</div></form>}
        {p?.update && <UpdateView u={p.update} reply={p.address || online?.linked ? (item, words) => go(async () => { await api.replyTo(p.id, item, words); return `Sent to ${p.name}` }) : undefined} />}
        {p && (sure ? <p className="row">Remove {p.name} and their update from this laptop? <button className="btn danger" onClick={() => { setSure(false); go(() => api.removePerson(p.id)) }}>Remove</button><button className="btn" onClick={() => setSure(false)}>Keep</button></p> : <button className="link quiet" onClick={() => setSure(true)}><Trash2 size={14} />Remove {p.name}</button>)}
      </div></div>}
      <div className="toast" role="status">{message && <span ref={fromBelow}>{message}</span>}</div>
    </main></div>
  )
}
