import { language, hasVoice } from './nepali/language.ts'
import { ArrowUp, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import type { Alert, Category, Entry } from '../../shared/types.ts'
import { human } from '../../shared/dates.ts'
import { api } from './api.ts'
import { Help } from './Help.tsx'
import { MicButton, micWords, type MicState } from './Mic.tsx'
import { grow } from './motion.ts'
import { DayPick } from './When.tsx'
import { Chip, Fold, Grow, Icon, Level, Mark, PageFrame, useBusy, useShell } from './ui.tsx'

type Field = { key: string; label: string; hint?: string; options?: string[]; type?: string }
export const KINDS: { id: Category; icon: string; title: string; one: string; fields: Field[] }[] = [
  { id: 'medicine', icon: 'leaf', title: 'Other remedies', one: 'medicine', fields: [{ key: 'what', label: 'Name', hint: 'Also herbs, teas and tablets from a shop' }, { key: 'dose', label: 'Strength', hint: '500 mg' }, { key: 'often', label: 'How often', hint: 'Twice a day' }, { key: 'taking', label: 'Do you take it now?', options: ['Yes', 'No'] }] },
  { id: 'allergy', icon: 'alert', title: 'Allergies', one: 'allergy', fields: [{ key: 'what', label: 'Allergic to' }, { key: 'reaction', label: 'What happens', hint: 'Skin rash' }] },
  { id: 'symptom', icon: 'heart', title: 'How I feel', one: 'symptom', fields: [{ key: 'what', label: 'What do you feel?' }, { key: 'when', label: 'Since when', hint: 'Last week' }, { key: 'strength', label: 'How bad', options: ['Mild', 'Medium', 'Bad'] }, { key: 'ongoing', label: 'Still there?', options: ['Yes', 'No'] }, { key: 'note', label: 'Anything else' }] },
  { id: 'reading', icon: 'chart', title: 'Home numbers', one: 'reading', fields: [{ key: 'kind', label: 'What', options: ['Blood pressure', 'Blood sugar', 'Weight'] }, { key: 'value', label: 'Number', hint: '126/78' }, { key: 'when', label: 'Date', type: 'date' }, { key: 'note', label: 'Note' }] },
  { id: 'illness', icon: 'tired', title: 'Past illness', one: 'illness', fields: [{ key: 'what', label: 'What was it?' }, { key: 'when', label: 'When', hint: '1998' }, { key: 'note', label: 'Anything else' }] },
  { id: 'family', icon: 'people', title: 'Family illness', one: 'family illness', fields: [{ key: 'who', label: 'Who', hint: 'Mother' }, { key: 'what', label: 'What did they have?' }, { key: 'note', label: 'Anything else' }] },
  { id: 'habit', icon: 'feet', title: 'Habits', one: 'habit', fields: [{ key: 'what', label: 'Habit', hint: 'Walk 30 minutes' }, { key: 'note', label: 'Anything else' }] },
]
/** What she opened comes into view by itself. */
const reveal = (e: HTMLElement | null) => { setTimeout(() => { if (e?.isConnected && !e.inert) e.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, 280); return grow(e) }
type Draft = { category: Category; data: Record<string, string> }

export function History() {
  const { data, refresh, say, ask } = useShell()
  const [words, setWords] = useState('')
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [open, setOpen] = useState<Category | null>(null), [adding, setAdding] = useState(false), [mic, setMic] = useState<MicState>('off')
  const [editing, setEditing] = useState<number | null>(null)
  const [undo, setUndo] = useState<Entry | null>(null)
  const [busy, run] = useBusy()

  /** Words that need a person, not a list, go on in the conversation: it has the numbers to call. */
  const dark = (x: unknown) => /not written this down/.test((x as Error).message)
  const save = async (e: Parameters<typeof api.saveEntry>[0]) => { try { await api.saveEntry(e); await refresh(); return true } catch (x) { if (dark(x)) ask([e.data.what, e.data.note].filter(Boolean).join('. ')); else say((x as Error).message); return false } }
  const sort = () => { if (words.trim() && !busy) run(async () => {
    try { const found = await api.readWords(words); if (found.length) { setDrafts(found); setWords('') } else say("I didn't follow. Try one thing at a time, or press a picture.") }
    catch (x) { if (dark(x)) ask(words); else say("I can't sort words right now. Press a picture to add it.") }
  }) }
  const remove = async (e: Entry) => { await api.deleteEntry(e.id); setUndo(e); setTimeout(() => setUndo(u => (u === e ? null : u)), 8000); refresh() }

  const k = KINDS.find(x => x.id === open), list = data.history.filter(e => e.category === open), offers = data.suggestions.filter(x => x.category === open)
  return (
    <PageFrame plain title="About me">
      <form className="composer own-words" onSubmit={e => { e.preventDefault(); if (mic === 'off') sort() }}>
        <Grow value={words} onChange={setWords} onEnter={() => { if (mic === 'off') sort() }} readOnly={mic !== 'off'} placeholder={micWords(mic, 'Tell me anything')} aria-label="Tell me in your own words" />
        {!busy && hasVoice() && <MicButton text={words} setText={setWords} mic={mic} setMic={setMic} />}
        {mic === 'off' && !!words.trim() && <button className="send" aria-label="Tell Medsis" disabled={busy}><ArrowUp size={24} /></button>}
      </form>
      {busy && <div className="waiting" ref={grow}><Mark size={30} /><span>Sorting it for you</span></div>}
      {drafts.length > 0 && (
        <section className="drafts" ref={grow}><h2>Is this right?</h2>
          {drafts.map((d, i) => <EntryForm key={d.category + JSON.stringify(d.data)} draft={d} title={KINDS.find(k => k.id === d.category)!.title} saveLabel="Yes, save it" onSave={async x => { if (await save({ category: d.category, data: x })) setDrafts(drafts.filter((_, j) => j !== i)) }} onCancel={() => setDrafts(drafts.filter((_, j) => j !== i))} />)}
        </section>
      )}
      {data.alerts.length > 0 && <section className="alerts" ref={grow} aria-label="Things to check">{data.alerts.map(a => <AlertCard key={a.id} a={a} />)}</section>}
      <div className="tiles kinds">{KINDS.map(x => { const n = [...data.history, ...data.suggestions].filter(e => e.category === x.id).length; return <button key={x.id} className="tile" aria-pressed={open === x.id} onClick={() => { setOpen(open === x.id ? null : x.id); setAdding(false); setEditing(null) }}><Icon name={x.icon} size={34} /><b>{x.title}</b>{n > 0 && <i className="count">{n}</i>}</button> })}</div>
      {undo && <p className="undo" ref={grow}>Removed. <button className="link" onClick={async () => { await save({ category: undo.category, data: undo.data, fromPaper: undo.fromPaper }); setUndo(null) }}>Put it back</button></p>}
      {k && <section key={k.id} className="kind" ref={reveal}>
        <header><h2>{k.title}</h2><button className="btn" onClick={() => setAdding(!adding)}><Plus size={18} />Add</button></header>
        {k.id === 'symptom' && data.moods.some(m => m.mood) && <section className="week" aria-label="How you felt this week">{data.moods.map(m => <span key={m.day} className={`face-${m.mood}`}>{m.mood ? <Icon name={m.mood} size={34} /> : <i />}<small>{new Date(m.day + 'T12:00').toLocaleDateString(language(), { weekday: 'short' })}</small></span>)}</section>}
        {adding && <EntryForm draft={{ category: k.id, data: {} }} saveLabel="Save" onSave={async x => { if (await save({ category: k.id, data: x })) setAdding(false) }} onCancel={() => setAdding(false)} />}
        {list.map(e => editing === e.id
          ? <EntryForm key={e.id} draft={e} saveLabel="Save changes" onSave={async x => { if (await save({ id: e.id, category: e.category, data: x })) setEditing(null) }} onCancel={() => setEditing(null)} />
          : <div key={e.id} ref={grow} className="entry"><div><b>{title(e)}</b><span>{rest(e)}</span></div>{e.fromPaper && <Chip small refs={[e.fromPaper]} />}
            <button className="icon small" aria-label={`Change ${title(e)}`} onClick={() => setEditing(e.id)}><Pencil size={18} /></button>
            <button className="icon small" aria-label={`Remove ${title(e)}`} onClick={() => remove(e)}><Trash2 size={18} /></button></div>)}
        {offers.map((x, i) => <div key={'s' + i} ref={grow} className="entry"><div><b>{title(x)}</b><span>{rest(x)}</span></div><Chip refs={[x.ref]} /></div>)}
        {!list.length && !offers.length && !adding && <p className="empty" ref={grow}>Nothing yet</p>}
      </section>}
    </PageFrame>
  )
}

const title = (e: Draft) => e.category === 'reading' ? `${e.data.kind} ${e.data.value}` : e.category === 'family' ? `${e.data.who || 'Family'}: ${e.data.what}` : [e.data.what, e.category === 'medicine' && e.data.dose].filter(Boolean).join(' ')
const rest = ({ category: c, data: d }: Draft) => [d.reaction, d.often, d.taking === 'No' && 'Not taking it now', d.when && (c === 'reading' ? human(d.when) : c === 'symptom' ? `Since ${d.when}` : d.when), d.strength, d.ongoing === 'No' && 'Gone now', d.note].filter(Boolean).join(', ')

export function EntryForm({ draft, title: heading, saveLabel, onSave, onCancel }: { draft: Draft; title?: string; saveLabel: string; onSave(d: Record<string, string>): void; onCancel(): void }) {
  const { data } = useShell()
  const kind = KINDS.find(k => k.id === draft.category)!
  const [d, setD] = useState<Record<string, string>>(() => ({ ...Object.fromEntries(kind.fields.map(f => [f.key, f.type === 'date' ? data.today : f.key === 'taking' || f.key === 'ongoing' ? 'Yes' : f.key === 'kind' ? f.options![0] : ''])), ...draft.data }))
  return (
    <form className="entry-form" ref={grow} onSubmit={e => { e.preventDefault(); onSave(d) }}>
      {heading && <h3>{heading}</h3>}
      <div className="fields">{kind.fields.map((f, i) => f.options
        ? <fieldset key={f.key}><legend>{f.label}</legend><div className="seg">{f.options.map(o => <button type="button" key={o} aria-pressed={d[f.key] === o} onClick={() => setD({ ...d, [f.key]: d[f.key] === o && f.key === 'strength' ? '' : o })}>{o}</button>)}</div></fieldset>
        : f.type === 'date' ? <div key={f.key} className="day-field">{f.label}<DayPick label={f.label} past today={data.today} value={d[f.key]} set={v => setD({ ...d, [f.key]: v })} /></div>
        : <label key={f.key}>{f.label}<input autoFocus={i === 0 && !heading} value={d[f.key]} placeholder={f.key === 'value' ? (d.kind === 'Blood pressure' ? '126/78' : d.kind === 'Weight' ? '67 (in kg)' : '131 (in mg/dL)') : f.hint} onChange={e => setD({ ...d, [f.key]: e.target.value })} /></label>)}</div>
      <div className="row"><button className="btn primary">{saveLabel}</button><button type="button" className="btn" onClick={onCancel}><X size={14} />{heading ? "Don't save" : 'Cancel'}</button></div>
    </form>
  )
}

/** An urgent warning is always open. Anything else is one line until she presses it. */
const AlertCard = ({ a }: { a: Alert }) => {
  const body = <><p>{a.body}</p><div className="row">{a.refs.map((r, i) => <Chip key={i} refs={[r]} />)}</div></>, title = <><Level level={a.level} /><b>{a.title}</b></>
  return <article ref={grow} className={`alert is-${a.level}`}>{a.level === 'urgent' ? <>{title}{body}<Help emergency={a.emergency} /></> : <Fold title={title}>{body}</Fold>}</article>
}
