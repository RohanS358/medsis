import { Copy, Eye, FileDown, Pencil, Phone, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Contact, Shares, Update } from '../../shared/types.ts'
import { human } from '../../shared/dates.ts'
import { api } from './api.ts'
import { ambulance, setAmbulance } from './Help.tsx'
import { grow } from './motion.ts'
import { UpdateView } from './FamilyView.tsx'
import { Fold, Icon, PageFrame, useShell } from './ui.tsx'

const SHARES: [keyof Shares, string, string][] = [
  ['warnings', 'Warnings', 'Danger signs you write, and things to check'], ['medicines', 'Meds', 'What you take now, and your allergies'], ['reminders', 'Reminders', 'Meds ticked or missed, and your own reminders'],
  ['results', 'Numbers', 'Blood tests, blood pressure, weight'], ['visits', 'Doctor visits', 'Dates and what to do before'], ['history', 'About me', 'What you wrote about how you feel, habits, family'],
]
const ALL: Shares = { warnings: true, medicines: true, reminders: true, results: true, visits: true, history: true }

/** Maya's side: who looks out for her, and exactly what each of them sees. */
export function Family({ add }: { /** Changes each time the + in the sidebar is pressed. */ add: number }) {
  const [online, setOnline] = useState(false); useEffect(() => { void api.online().then(o => setOnline(o.can)) }, [])
  const { data, refresh, say } = useShell(), { contacts, sharing } = data
  const [edit, setEdit] = useState<Partial<Contact> | null>(null), [preview, setPreview] = useState<{ c: Contact; u: Update } | null>(null)
  useEffect(() => { if (add) { setPreview(null); setEdit({ shares: ALL }) } }, [add])
  const run = async (f: () => Promise<unknown>) => { try { await f(); await refresh(); return true } catch (e) { say((e as Error).message); return false } }
  if (preview) return <PageFrame key="preview" title={`What ${preview.c.name} sees`} lead="This and nothing else." actions={<button className="btn" onClick={() => setPreview(null)}>Close</button>}><UpdateView u={preview.u} /></PageFrame>
  return (
    <PageFrame plain title="My family" actions={(contacts.length > 0 || edit) && <button className="btn primary" onClick={() => setEdit({ shares: ALL })}><Plus size={20} />Add someone</button>}>
      {edit && <Form c={edit} onSave={async c => { if (await run(() => api.saveContact(c))) setEdit(null) }} onCancel={() => setEdit(null)} />}
      {!contacts.length && !edit && <section className="card tone-coral" ref={grow}><span className="card-icon"><Icon name="people" size={48} /></span><h2>Who helps look after you?</h2><p>They see only what you choose.</p><div className="answers"><button className="big" onClick={() => setEdit({ shares: ALL })}><Plus size={24} />Add someone</button></div></section>}
      {contacts.map(c => <Card key={c.id} c={c} onEdit={() => setEdit(c)} onPreview={async () => setPreview({ c, u: await api.previewUpdate(c.id) })} run={run} />)}
      {contacts.length > 0 && <section className="switches">
        <button className="switch" role="switch" aria-checked={sharing.on} onClick={() => run(() => api.setSharing(!sharing.on))}><Icon name="people" size={26} /><b>Share on home Wi-Fi</b><i /></button>
        {sharing.on && <p ref={grow}>{sharing.address ? <>They type this address once: <code>{sharing.address}</code></> : 'This laptop is not on a home network right now.'}</p>}
        <Fold icon="ask" title="Good to know"><p>{online ? 'On home Wi-Fi, updates arrive while both laptops are on. With a linked Google account (in Settings) they arrive anywhere, if they link theirs too.' : 'On home Wi-Fi, updates arrive while both laptops are on.'}</p><p>You can also save an update file and send it yourself. Every way, only their code opens it.</p></Fold>
      </section>}
      <label className="ambulance"><Icon name="urgent" size={26} /><span>Ambulance number</span><input type="tel" defaultValue={ambulance()} onBlur={e => { setAmbulance(e.target.value); e.target.value = ambulance() }} /></label>
    </PageFrame>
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
      {code && <div className="invite" ref={grow}><p>{c.name} types this in their Medsis. Tell them in person or on a call.</p><output className="big-code">{c.code}</output><button className="btn small" onClick={() => navigator.clipboard.writeText(c.code).then(() => say('Copied'))}><Copy size={14} />Copy</button></div>}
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
