import { Invite } from './Invite.tsx'
import { Copy, Eye, FileDown, FolderOpen, Pencil, Phone, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Contact, Person, Shares, Update } from '../../shared/types.ts'
import { clock12, human } from '../../shared/dates.ts'
import { needsHelp } from '../../shared/episodes.ts'
import { api } from './api.ts'
import { ambulance, setAmbulance } from './Help.tsx'
import { grow } from './motion.ts'
import { UpdateView } from './FamilyView.tsx'
import { Fold, Icon, PageFrame, useBusy, useShell } from './ui.tsx'

const SHARES: [keyof Shares, string, string][] = [
  ['warnings', 'Warnings', 'Danger signs you write, and things to check'], ['medicines', 'Meds', 'What you take now, and your allergies'], ['reminders', 'Reminders', 'Meds ticked or missed, and your own reminders'],
  ['results', 'Numbers', 'Blood tests, blood pressure, weight'], ['visits', 'Doctor visits', 'Dates and what to do before'], ['history', 'About me', 'What you wrote about how you feel, habits, family'],
]
const ALL: Shares = { warnings: true, medicines: true, reminders: true, results: true, visits: true, history: true }

/** One list: who sees hers, and exactly what; and whose she sees. Each direction is the choice of the one who shares. */
export function Family({ add }: { /** Changes each time the + in the sidebar is pressed. */ add: number }) {
  const [online, setOnline] = useState(false); useEffect(() => { void api.online().then(o => setOnline(o.can)) }, [])
  const { data, refresh, say } = useShell(), { contacts, people, sharing } = data, anyone = contacts.length + people.length > 0
  const [edit, setEdit] = useState<Partial<Contact> | null>(null), [preview, setPreview] = useState<{ c: Contact; u: Update } | null>(null)
  const [adding, setAdding] = useState<'' | 'choose' | 'theirs'>(''), start = () => { setEdit(null); setAdding('choose') }
  useEffect(() => { if (add) { setPreview(null); start() } }, [add])
  const run = async (f: () => Promise<unknown>) => { try { await f(); await refresh(); return true } catch (e) { say((e as Error).message); return false } }
  if (preview) return <PageFrame key="preview" title={`What ${preview.c.name} sees`} lead="This and nothing else." actions={<button className="btn" onClick={() => setPreview(null)}>Close</button>}><UpdateView u={preview.u} /></PageFrame>
  return (
    <PageFrame plain title="My family" actions={(anyone || edit || adding) && <button className="btn primary" onClick={start}><Plus size={20} />Add someone</button>}>
      {edit && <Form c={edit} onSave={async c => { if (await run(() => api.saveContact(c))) setEdit(null) }} onCancel={() => setEdit(null)} />}
      {adding === 'choose' && <section className="roles" ref={grow} role="group" aria-label="Add someone">
        <button onClick={() => { setAdding(''); setEdit({ shares: ALL }) }}><Icon name="people" size={40} /><b>Let them see mine</b></button>
        <button onClick={() => setAdding('theirs')}><Icon name="see" size={40} /><b>See theirs, with their code</b></button>
      </section>}
      {adding === 'theirs' && <Theirs onDone={() => setAdding('')} />}
      {!anyone && !edit && !adding && <section className="card tone-coral" ref={grow}><span className="card-icon"><Icon name="people" size={48} /></span><h2>Who is in your family?</h2><p>Each of you chooses what the others see.</p><div className="answers"><button className="big" onClick={start}><Plus size={24} />Add someone</button></div></section>}
      {people.map(p => <PersonCard key={`p${p.id}`} p={p} run={run} />)}
      {contacts.map(c => <Card key={c.id} c={c} onEdit={() => setEdit(c)} onPreview={async () => setPreview({ c, u: await api.previewUpdate(c.id) })} run={run} />)}
      {contacts.length > 0 && <section className="switches">
        <button className="switch" role="switch" aria-checked={sharing.on} onClick={() => run(() => api.setSharing(!sharing.on))}><Icon name="people" size={26} /><b>Share on home Wi-Fi</b><i /></button>
        {sharing.on && <p ref={grow}>{sharing.address ? 'On the same Wi-Fi, their Medsis finds yours by itself.' : 'This laptop is not on a home network right now.'}</p>}
        <Fold icon="ask" title="Good to know"><p>{online ? 'On home Wi-Fi, updates arrive while both of you have Medsis on. With a linked Google account (in Settings) they arrive anywhere, if they link theirs too.' : 'On home Wi-Fi, updates arrive while both of you have Medsis on.'}</p><p>You can also save an update file and send it yourself. Every way, only their code opens it.</p>{sharing.on && sharing.address && <p>If they can't find you, they can type your address: <code>{sharing.address}</code></p>}</Fold>
      </section>}
      <label className="ambulance"><Icon name="urgent" size={26} /><span>Ambulance number</span><input type="tel" defaultValue={ambulance()} onBlur={e => { setAmbulance(e.target.value); e.target.value = ambulance() }} /></label>
    </PageFrame>
  )
}

/** Someone who shares theirs with her. The rest is one press away, in their summary. */
function PersonCard({ p, run }: { p: Person; run(f: () => Promise<unknown>): Promise<boolean> }) {
  const { go } = useShell(), [sure, setSure] = useState(false), bad = needsHelp(p.update), day = p.update?.at
  return (
    <section className="contact" ref={grow}>
      <header><span className="avatar">{p.update ? p.name[0] : '?'}</span><div><h2>{p.name}</h2></div><button className="icon small" aria-label={`Remove ${p.name}`} onClick={() => setSure(true)}><Trash2 size={15} /></button></header>
      {bad ? <p className="sees bad"><Icon name="urgent" size={20} />May need help</p> : <p className="sees"><Eye size={18} />{day ? <>Shares with you<small>Updated {human(day.slice(0, 10), false)} at {clock12(day.slice(11))}</small></> : <span>It comes by itself on the same Wi-Fi, once they share it.</span>}</p>}
      {sure && <p className="row" ref={grow}>{p.update ? `Remove ${p.name} and their update from this laptop?` : 'Remove this from your list?'} <button className="btn danger" onClick={() => run(() => api.removePerson(p.id))}>Remove</button><button className="btn" onClick={() => setSure(false)}>Keep</button></p>}
      <div className="row">{p.update && <button className="btn primary" onClick={() => go(`person:${p.id}`)}>See how they are</button>}<OpenFile /></div>
    </section>
  )
}
/** For someone far away, who sent their update as a file. */
function OpenFile() {
  const { say, refresh } = useShell()
  return <button type="button" className="btn" onClick={async () => { try { const n = await api.openUpdateFile(); if (n) { await refresh(); say(`Opened the update from ${n}`) } } catch (e) { say((e as Error).message) } }}><FolderOpen size={18} />Open an update file</button>
}
/** Their code is all it takes. An address is only asked for when the home was searched and they were not there. */
function Theirs({ onDone }: { onDone(): void }) {
  const { refresh, say, go } = useShell(), [code, setCode] = useState(''), [address, setAddress] = useState(''), [lost, setLost] = useState(false), [busy, run] = useBusy()
  const connect = () => run(async () => { try { const id = await api.addPerson(code, address); await refresh(); if (id) go(`person:${id}`); else setLost(true) } catch (e) { say((e as Error).message) } })
  return (
    <form className="entry-form" ref={grow} onSubmit={e => { e.preventDefault(); void connect() }}>
      <p>Ask them for the invitation code. It is in their Medsis, under Family.</p>
      <label>Invitation code<input autoFocus value={code} onChange={e => setCode(e.target.value)} placeholder="ABCD-EFGH-…" autoComplete="off" spellCheck={false} /></label>
      {lost && <div ref={grow} role="status"><p>I saved the code, but I can't find them on this Wi-Fi now. I will keep looking.</p>
        <Fold icon="ask" title="Not working?"><label>Their address, if they can tell you<input value={address} onChange={e => setAddress(e.target.value)} placeholder="192.168.1.20" autoComplete="off" /></label><OpenFile /></Fold></div>}
      <div className="row"><button className="btn primary" disabled={busy || !code.trim()}>{busy ? 'Looking for them…' : lost ? 'Try again' : 'Connect'}</button><button type="button" className="btn" onClick={onDone}>{lost ? 'Close' : 'Cancel'}</button></div>
    </form>
  )
}

function Card({ c, onEdit, onPreview, run }: { c: Contact; onEdit(): void; onPreview(): void; run(f: () => Promise<unknown>): Promise<boolean> }) {
  const { say } = useShell(), [code, setCode] = useState(false), [sure, setSure] = useState(false)
  const seen = SHARES.filter(([k]) => c.shares[k]).map(([, l]) => l.toLowerCase())
  return (
    <section className="contact" ref={grow}>
      <header><span className="avatar">{c.name[0]}</span><div><h2>{c.name}{c.relation && <small>{c.relation}</small>}</h2>{c.phone && <p className="phone"><Phone size={14} />{c.phone}</p>}</div>
        <button className="icon small" aria-label={`Change ${c.name}`} onClick={onEdit}><Pencil size={15} /></button><button className="icon small" aria-label={`Remove ${c.name}`} onClick={() => setSure(true)}><Trash2 size={15} /></button></header>
      <p className="sees"><Eye size={18} />{seen.length === SHARES.length ? 'Sees everything' : seen.length ? `Sees ${seen.join(', ')}` : 'Sees nothing yet'}{c.seenAt && <small>Last update {human(c.seenAt.slice(0, 10), false)}</small>}</p>
      {sure && <p className="row" ref={grow}>Stop sharing with {c.name}? What they already have can't be taken back. <button className="btn danger" onClick={() => run(() => api.deleteContact(c.id))}>Stop</button><button className="btn" onClick={() => setSure(false)}>Keep</button></p>}
      {code && <div className="invite" ref={grow}><p>{c.name} scans this with their phone, or types the code in their Medsis. Show it only to them.</p><Invite code={c.code} name={c.name} /><output className="big-code">{c.code}</output><button className="btn small" onClick={() => navigator.clipboard.writeText(c.code).then(() => say('Copied'))}><Copy size={14} />Copy</button></div>}
      <div className="row"><button className="btn" onClick={onPreview}>See what they see</button><button className="btn" onClick={() => setCode(!code)}>{code ? 'Hide the code' : 'Invitation code'}</button>
        <button className="btn" onClick={async () => { let ok = false; await run(async () => { ok = await api.saveUpdateFile(c.id) }); if (ok) say(`Saved. Now send it to ${c.name}.`) }}><FileDown size={18} />Save an update file</button></div>
    </section>
  )
}

function Form({ c, onSave, onCancel }: { c: Partial<Contact>; onSave(c: Parameters<typeof api.saveContact>[0]): void; onCancel(): void }) {
  const [d, setD] = useState({ id: c.id, name: c.name ?? '', relation: c.relation ?? '', phone: c.phone ?? '', shares: c.shares ?? ALL })
  return (
    <form className="entry-form" ref={grow} onSubmit={e => { e.preventDefault(); onSave(d) }}>
      <div className="fields"><label>Name<input autoFocus value={d.name} onChange={e => setD({ ...d, name: e.target.value })} /></label><label>Who they are to you<input value={d.relation} placeholder="Daughter" onChange={e => setD({ ...d, relation: e.target.value })} /></label><label>Phone<input type="tel" value={d.phone} onChange={e => setD({ ...d, phone: e.target.value })} /></label></div>
      <fieldset><legend>What they may see</legend><div className="shares">{SHARES.map(([k, l, note]) => <label key={k} className="sure"><input type="checkbox" checked={d.shares[k]} onChange={e => setD({ ...d, shares: { ...d.shares, [k]: e.target.checked } })} /><span>{l}<small>{note}</small></span></label>)}</div></fieldset>
      <div className="row"><button className="btn primary" disabled={!d.name.trim()}>Save</button><button type="button" className="btn" onClick={onCancel}>Cancel</button></div>
    </form>
  )
}
