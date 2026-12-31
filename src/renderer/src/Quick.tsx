import { ArrowLeft, FileUp, HeartPulse, MessageCircle, Siren } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { api } from './api.ts'
import { arrive } from './motion.ts'
import { Pain } from './Pain.tsx'
import { Icon, useBusy, useShell } from './ui.tsx'

export type Panel = 'unwell' | 'pain'
/** The three things she may need at once, always in the same place under the talk box. */
export function QuickBar({ open, help, photo }: { open(p: Panel): void; help(): void; photo(f: File): void }) {
  const { refresh, say, go } = useShell(), input = useRef<HTMLInputElement>(null), [busy, run] = useBusy()
  /** A PDF is read at once. A photo goes to the page where she compares it first. */
  const take = (f: File) => run(async () => {
    try {
      if (f.type.startsWith('image/')) return (await api.aiStatus()).vision ? photo(f) : say('I can\'t read photos right now. A PDF works.')
      if (!/\.pdf$/i.test(f.name)) return say('I can read PDF files and photos')
      const r = await api.addFile(f.name, new Uint8Array(await f.arrayBuffer()))
      await refresh(); say([r.added && 'Added to your papers.', ...r.problems].filter(Boolean).join(' ')); if (r.added) go('papers')
    } catch (e) { say((e as Error).message) }
  })
  return <div className="quick" role="group" aria-label="Quick help">
    <button type="button" onClick={() => open('unwell')}><HeartPulse size={26} />Not feeling well?</button>
    <button type="button" disabled={busy} onClick={() => input.current!.click()}><FileUp size={26} />{busy ? 'Reading it' : 'Upload a document'}</button>
    <input ref={input} type="file" accept=".pdf,application/pdf,image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) take(f) }} />
    <button type="button" className="sos" onClick={help}><Siren size={26} />Call for help</button>
  </div>
}

/** One of the quick things, on its own page. Whatever she picks is told in the conversation, where the help and the next steps are. */
export function QuickPanel({ panel, open, tell, write }: { panel: Panel; open(p: Panel | null): void; tell(sentence: string): void; write(): void }) {
  const { data } = useShell()
  const page = (title: string, body: ReactNode, back: Panel | null = null) => <div className="scroll"><div className="page quick-page" key={panel} ref={arrive}><header><button className="link back" onClick={() => open(back)}><ArrowLeft size={20} />Back</button><h1>{title}</h1></header>{body}</div></div>
  if (panel === 'pain') return page('Where does it hurt?', <Pain onTell={tell} />, 'unwell')
  return page('What is wrong?', <div className="tiles unwell">
    <button className="tile" onClick={() => open('pain')}><Icon name="pain" size={34} /><b>Pain</b><small>Show me where</small></button>
    {data.feelings.map(f => <button key={f.ask} className="tile" onClick={() => tell(f.ask)}><Icon name={f.icon} size={34} /><b>{f.label}</b>{f.note && <small>{f.note}</small>}</button>)}
    <button className="tile" onClick={write}><MessageCircle size={34} /><b>Something else</b><small>Tell me</small></button>
  </div>)
}
