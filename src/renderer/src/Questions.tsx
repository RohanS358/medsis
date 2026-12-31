import { Check, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { Question } from '../../shared/types.ts'
import { daysBetween } from '../../shared/dates.ts'
import { api } from './api.ts'
import { grow } from './motion.ts'
import { Chip, Grow, useShell } from './ui.tsx'

/** What she wants to ask. The first three show; the rest are one press away. */
export function Questions({ every = false }: { /** She came here to see the list, so nothing on it is folded away. */ every?: boolean }) {
  const { data, refresh } = useShell(), [text, setText] = useState(''), [all, setAll] = useState(every)
  const visit = data.upcoming.find(u => u.id === 'visit'), after = !!visit && daysBetween(data.today, visit.date) < 0
  return <div className="questions">
    <ul>{(all ? data.questions : data.questions.slice(0, 3)).map(q => <Item key={q.id} q={q} after={after} />)}</ul>
    {data.questions.length > 3 && <button className="link" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${data.questions.length}`}</button>}
    <form className="inline" onSubmit={async e => { e.preventDefault(); await api.addQuestion(text); setText(''); refresh() }}><input value={text} onChange={e => setText(e.target.value)} placeholder="Write a question" aria-label="New question" /><button className="btn primary" aria-label="Add" disabled={!text.trim()}><Plus size={20} /></button></form>
  </div>
}

/** A tick and the question. Press it for the answer, the reason and changes. */
function Item({ q, after }: { q: Question; after: boolean }) {
  const { refresh } = useShell()
  const [edit, setEdit] = useState(false), [text, setText] = useState(q.text), [answer, setAnswer] = useState(q.answer), [open, setOpen] = useState(after && !q.answer)
  const change = async (c: Parameters<typeof api.updateQuestion>[1]) => { await api.updateQuestion(q.id, c); refresh() }
  return (
    <li ref={grow} className={q.done ? 'done' : ''}>
      <button className="tick" role="checkbox" aria-checked={q.done} aria-label={`Asked: ${q.text}`} onClick={() => { change({ done: !q.done }); if (!q.done) setOpen(true) }}>{q.done && <Check size={18} strokeWidth={3} />}</button>
      <div>
        {edit ? <Grow autoFocus className="edit" value={text} onChange={setText} onEnter={() => { setEdit(false); change({ text }) }} onBlur={() => { setEdit(false); if (text !== q.text) change({ text }) }} aria-label="Edit question" /> : <button className="q" aria-expanded={open} onClick={() => setOpen(!open)}>{q.text}</button>}
        {!open && q.answer && <small className="answered" ref={grow}><Check size={14} />{q.answer}</small>}
        {open && <div className="more-in" ref={grow}><Grow className="reply" value={answer} onChange={setAnswer} onBlur={() => answer !== q.answer && change({ answer })} placeholder="What did the doctor say?" aria-label={`Answer to: ${q.text}`} />
          {q.why && <small>{q.why} {q.ref && <Chip small refs={[q.ref]} />}</small>}
          <div className="row"><button className="link" aria-label="Change this question" onClick={() => setEdit(true)}><Pencil size={16} />Change</button><button className="link" aria-label="Remove this question" onClick={async () => { await api.deleteQuestion(q.id); refresh() }}><Trash2 size={16} />Remove</button></div></div>}
      </div>
    </li>
  )
}
