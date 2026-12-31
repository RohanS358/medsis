import { Camera, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from './api.ts'
import { Mark, useBusy, useShell } from './ui.tsx'

/** Straighten by the camera's own rotation mark and shrink, so any phone photo is quick to read. */
async function prepare(file: File): Promise<Uint8Array> {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }), scale = Math.min(1, 1500 / Math.max(img.width, img.height))
  const c = new OffscreenCanvas(Math.round(img.width * scale), Math.round(img.height * scale)), g = c.getContext('2d')!
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height)
  return new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.88 })).arrayBuffer())
}

export function PhotoButton({ onPick }: { onPick(f: File): void }) {
  const input = useRef<HTMLInputElement>(null)
  return <><button className="btn" onClick={() => input.current!.click()}><Camera size={20} />Add a photo</button>
    <input ref={input} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = '' }} /></>
}

/** The AI copies the print; she compares it with the photo; only then does it count. */
export function PhotoCheck({ file, onClose }: { file: File; onClose(): void }) {
  const { refresh, say } = useShell()
  const [url, setUrl] = useState(''), [text, setText] = useState<string | null>(null), [error, setError] = useState(''), [sure, setSure] = useState(false), [busy, run] = useBusy()
  useEffect(() => {
    let on = true, u = ''
    prepare(file).then(async jpeg => { u = URL.createObjectURL(new Blob([jpeg as BlobPart], { type: 'image/jpeg' })); if (!on) return; setUrl(u); const t = await api.readPhoto(jpeg); if (on) setText(t) })
      .catch(e => { if (on) setError(/source image|decode/i.test(e.message) ? 'I can\'t open this kind of picture. Try saving it as JPG.' : e.message) })
    return () => { on = false; api.stop(); URL.revokeObjectURL(u) }
  }, [file])
  const check = (text ?? '').split('\n').flatMap(l => l.startsWith('|') ? [l] : l.split(/(?<=\.)\s+(?=[A-Z])/)).filter(l => /\d\s*(mg|ml|mcg|units?)\b(?!\/)|stopped|started|increased|reduced|then stop/i.test(l) && !l.startsWith('#')).map(l => l.replace(/^\||\|$/g, '').replace(/\s*\|\s*/g, ', ').trim())
  return (
    <div className="reader">
      <div className="scroll reader-text"><div className="reader-in">
        <button className="link back" onClick={onClose}><X size={16} />Don't keep this photo</button>
        <h1>Does it match?</h1>
        <p className="lead">I can misread. Please compare with the photo.</p>
        {error && <p className="error">{error}</p>}
        {text === null && !error && <div className="waiting"><Mark size={24} /><span>Reading your photo. This takes a minute or two.</span></div>}
        {text !== null && <>
          {check.length > 0 && <aside className="changed"><h2>Check these first</h2>{check.map((l, i) => <p key={i}>{l}</p>)}</aside>}
          <label>Everything I read. Correct anything that is wrong.<textarea className="copied" value={text} spellCheck={false} onChange={e => { setText(e.target.value); setSure(false) }} /></label>
          <label className="sure"><input type="checkbox" checked={sure} onChange={e => setSure(e.target.checked)} />The medicines and numbers match</label>
          <button className="btn primary" disabled={!sure || busy} onClick={() => run(async () => { try { await api.savePhoto(text); await refresh(); say('Added to your papers'); onClose() } catch (e) { say((e as Error).message) } })}>Save this paper</button>
        </>}
      </div></div>
      <div className="reader-paper"><div className="paper">{url && <img className="photo" src={url} alt="Your photo of the paper" />}</div></div>
    </div>
  )
}
