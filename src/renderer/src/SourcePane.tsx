import { X } from 'lucide-react'
import * as pdfjs from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.mjs?url'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Doc, Ref } from '../../shared/types.ts'
import { human } from '../../shared/dates.ts'
import { api } from './api.ts'
import { slide } from './motion.ts'
import { shortTitle, useShell } from './ui.tsx'

pdfjs.GlobalWorkerOptions.workerSrc = worker

/** The original paper, with the exact lines marked. Opens beside whatever she is reading. */
export function SourcePane({ refs, onClose }: { refs: Ref[]; onClose(): void }) {
  const { data, go } = useShell()
  const tabs = useMemo(() => {
    const out: { key: string; doc?: Doc; entryId?: number; lines: number[]; quotes: string[] }[] = []
    for (const r of refs) {
      const key = r.kind === 'paper' ? r.docId : 'you' + r.entryId
      let t = out.find(x => x.key === key)
      if (!t) out.push(t = { key, doc: r.kind === 'paper' ? data.docs.find(d => d.id === r.docId) : undefined, entryId: r.kind === 'you' ? r.entryId : undefined, lines: [], quotes: [] })
      t.quotes.push(r.quote)
      if (r.kind === 'paper') t.lines.push(...r.lines)
    }
    return out
  }, [refs, data])
  const [at, setAt] = useState(0)
  useEffect(() => setAt(0), [refs])
  const tab = tabs[at] ?? tabs[0]
  return (
    <section className="pane" ref={slide} aria-label="Where this came from">
      <header className="pane-head drag">
        <div className="tabs" role="tablist">{tabs.map((t, i) => <button key={t.key} role="tab" aria-selected={t === tab} onClick={() => setAt(i)}>{t.doc ? `${shortTitle(t.doc.title)}${t.doc.personal ? `, ${human(t.doc.date, false)}` : ''}` : 'About me'}</button>)}</div>
        <button className="icon" aria-label="Close" onClick={onClose}><X size={18} /></button>
      </header>
      {tab.doc ? <Paper key={tab.key} doc={tab.doc} lines={tab.lines} />
        : <div className="pane-you"><h2>You told me this</h2><blockquote>{tab.quotes[0]}</blockquote><button className="btn" onClick={() => go('history')}>Open About me</button></div>}
    </section>
  )
}

export function Paper({ doc, lines }: { doc: Doc; lines: number[] }) {
  return doc.photo ? <Photo doc={doc} lines={lines} /> : <Pdf doc={doc} lines={lines} />
}

/** A photo has no line positions, so the words are shown above it instead of being marked on it. */
function Photo({ doc, lines }: { doc: Doc; lines: number[] }) {
  const [url, setUrl] = useState('')
  useEffect(() => { let u = '', on = true; api.pdf(doc.id).then(b => { if (on) setUrl(u = URL.createObjectURL(new Blob([b as BlobPart], { type: 'image/jpeg' }))) }); return () => { on = false; URL.revokeObjectURL(u) } }, [doc.id])
  return <div className="paper">{lines.length > 0 && <div className="photo-line"><small>Read from your photo and checked by you</small>{[...new Set(lines)].map(n => <p key={n}>{doc.lines[n]?.text}</p>)}</div>}{url && <img className="photo" src={url} alt={doc.title} />}</div>
}

function Pdf({ doc, lines }: { doc: Doc; lines: number[] }) {
  const box = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  const wanted = lines.join()
  useEffect(() => {
    let gone = false
    const task = api.pdf(doc.id).then(data => pdfjs.getDocument({ data }))
    task.then(async t => {
      const pdf = await t.promise
      for (let n = 1; n <= pdf.numPages; n++) {
        const page = await pdf.getPage(n)
        const canvas = box.current?.querySelector<HTMLCanvasElement>(`canvas[data-page="${n}"]`)
        if (gone || !canvas) return
        const view = page.getViewport({ scale: 2 * Math.min(2, devicePixelRatio) })
        canvas.width = view.width; canvas.height = view.height
        await page.render({ canvas, viewport: view }).promise
        canvas.classList.add('drawn')
      }
    }).catch(e => { if (!gone) setError(String(e.message ?? e)) })
    return () => { gone = true; task.then(t => t.destroy()) }
  }, [doc.id])
  useEffect(() => { box.current?.querySelector('.hit')?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, [doc.id, wanted])
  return (
    <div className="paper" ref={box}>
      {error && <p className="error">I couldn't draw this paper: {error}</p>}
      {doc.pages.map((p, i) => (
        <div key={i} className="sheet" style={{ aspectRatio: `${p.w} / ${p.h}` }}>
          <canvas data-page={i + 1} role="img" aria-label={`${doc.title}, page ${i + 1}`} />
          {[...new Set(lines)].map(n => doc.lines[n]).filter(l => l?.page === i + 1).map((l, k) => (
            <span key={k} className="hit" style={{ left: `${(l.x - 4) / p.w * 100}%`, top: `${(l.y - 1.5) / p.h * 100}%`, width: `${(l.w + 8) / p.w * 100}%`, height: `${(l.h + 6) / p.h * 100}%` }} />
          ))}
        </div>
      ))}
    </div>
  )
}
