import { ArrowLeft, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Doc, Explanation, Statement } from '../../shared/types.ts'
import { human } from '../../shared/dates.ts'
import { api } from './api.ts'
import { PhotoButton, PhotoCheck } from './Photo.tsx'
import { Paper } from './SourcePane.tsx'
import { Fold, Icon, Mark, PageFrame, useBusy, useShell, Words } from './ui.tsx'

/** A picture and a few plain words for each kind of paper. */
const KIND: [RegExp, string, string][] = [[/visit note/i, 'doctor', 'Doctor visit'], [/laboratory/i, 'chart', 'Blood test'], [/prescription/i, 'pill', 'Prescription'], [/leaflet/i, 'book', 'Diabetes tips'], [/discharge/i, 'tired', 'Hospital stay'], [/eye/i, 'see', 'Eye check'], [/vaccination/i, 'needle', 'Vaccine']]
const kind = (d: Doc) => KIND.find(([k]) => k.test(d.title)) ?? [/./, 'paper', d.title] as const

export function Papers() {
  const { data, refresh, say } = useShell()
  const [open, setOpen] = useState<Doc | null>(null)
  const [busy, run] = useBusy(), [photo, setPhoto] = useState<File | null>(null), [sees, setSees] = useState(false)
  useEffect(() => { api.aiStatus().then(s => setSees(s.vision)) }, [])
  if (photo) return <PhotoCheck file={photo} onClose={() => setPhoto(null)} />
  if (open) return <Reader doc={open} onBack={() => setOpen(null)} />
  const add = () => run(async () => {
    const r = await api.addPapers()
    await refresh()
    if (r.added || r.problems.length) say([r.added && `Added ${r.added} ${r.added === 1 ? 'paper' : 'papers'}.`, ...r.problems].filter(Boolean).join(' '))
  })
  return (
    <PageFrame plain title="My papers" actions={<>{sees && <PhotoButton onPick={setPhoto} />}<button className="btn" disabled={busy} onClick={add}><Plus size={20} />Add a file</button></>}>
      <ol className="papers tiles">{data.docs.toReversed().map(d => (
        <li key={d.id}><button className="tile" title={`${d.title}, ${d.org}`} onClick={() => setOpen(d)}><Icon name={kind(d)[1]} size={34} /><b>{kind(d)[2]}</b><time>{d.date ? human(d.date, false) : 'No date'}</time>{d.photo && <small>From a photo you checked</small>}</button></li>
      ))}</ol>
    </PageFrame>
  )
}

function Reader({ doc, onBack }: { doc: Doc; onBack(): void }) {
  const { refresh, say, show } = useShell()
  const [x, setX] = useState<Explanation | null>(null)
  const [error, setError] = useState('')
  const [sure, setSure] = useState(false)
  useEffect(() => { let on = true; api.explain(doc.id).then(r => on && setX(r)).catch(e => on && !/abort/i.test(String(e)) && setError(e.message)); return () => { on = false } }, [doc.id])
  const [picked, setPicked] = useState<Statement | null>(null)
  const lines = (picked?.refs ?? []).flatMap(r => r.kind === 'paper' ? r.lines : [])
  // Beside the paper: press a line to see it marked there. On a narrow window the paper opens over the text instead.
  const pick = (s: Statement) => { setPicked(s); if (matchMedia('(max-width: 1080px)').matches) show(s.refs) }
  const part = (icon: string, title: string, list: Explanation['why']) => list.length > 0 && <section><h2><Icon name={icon} size={24} />{title}</h2>{list.map((s, i) => <p key={i} role="button" tabIndex={0} aria-pressed={picked === s} className="line pick" onClick={() => pick(s)} onKeyDown={e => e.key === 'Enter' && pick(s)}><Words>{s.text}</Words></p>)}</section>
  return (
    <div className="reader">
      <div className="scroll reader-text"><div className="reader-in">
        <button className="link back" onClick={onBack}><ArrowLeft size={20} />Back</button>
        <h1>{kind(doc)[2]}</h1><p className="lead">{[doc.date && human(doc.date), doc.author || doc.org].filter(Boolean).join(', ')}</p>
        {error && <p className="error">{error}</p>}
        {!x && !error && <div className="waiting"><Mark size={24} /><span>Reading it for you</span></div>}
        {x && <>
          {x.changed.length > 0 && <aside className="changed"><h2><TriangleAlert size={17} />This has changed</h2>{x.changed.map(c => <p key={c}>{c}</p>)}</aside>}
          {part('check', doc.personal ? 'What to do' : 'Tips', x.asks)}{part('see', doc.personal ? 'What it found' : 'What it explains', x.found)}{x.why.length > 0 && <Fold icon="ask" title="Why it was written">{x.why.map((s, i) => <p key={i} role="button" tabIndex={0} aria-pressed={picked === s} className="line pick" onClick={() => pick(s)} onKeyDown={e => e.key === 'Enter' && pick(s)}><Words>{s.text}</Words></p>)}</Fold>}
          {part('paper', 'What it says', x.says)}
          <p className="note">{x.says.length ? 'These lines stand like this in the paper. Press one to see it there.' : x.why.length + x.found.length + x.asks.length ? 'Press a line to see it in the paper. AI chose these lines but did not write them.' : "I can't pick out lines from this paper. Please read the paper itself."}</p>
          {sure ? <p className="row">Remove this paper? <button className="btn danger" onClick={async () => { await api.removePaper(doc.id); await refresh(); say('Paper removed'); onBack() }}>Remove</button><button className="btn" onClick={() => setSure(false)}>Keep it</button></p>
            : <button className="link quiet" onClick={() => setSure(true)}><Trash2 size={14} />Remove this paper</button>}
        </>}
      </div></div>
      <div className="reader-paper"><Paper doc={doc} lines={lines} /></div>
    </div>
  )
}
