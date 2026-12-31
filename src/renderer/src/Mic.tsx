import { Mic, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api } from './api.ts'
import { useShell } from './ui.tsx'
import { listen, stopListening } from './voice.ts'

/** Speak instead of typing. Her words appear in the box as she says them, and it stops when she goes quiet. She reads them first; they are never sent by themselves. */
export type MicState = 'off' | 'on' | 'ending'
export const micWords = (m: MicState, else_: string) => m === 'off' ? else_ : 'Listening...'
export function MicButton({ text, setText, mic, setMic }: { text: string; setText(t: string): void; mic: MicState; setMic(m: MicState): void }) {
  const { say } = useShell()
  const [has, setHas] = useState(false), gone = useRef<AbortController>(null)
  useEffect(() => { api.aiStatus().then(s => setHas(s.voice)) }, [])
  useEffect(() => () => { if (gone.current) { gone.current.abort(); setMic('off') } }, [])
  async function press() {
    if (mic === 'on') { setMic('ending'); return stopListening() }
    const before = text.trim(), here = gone.current = new AbortController() // what is there already stays, so she can go on after a pause
    try {
      setMic('on')
      const all = await listen(t => { if (!here.signal.aborted) setText(`${before} ${t}`.trim()) }, here.signal)
      if (!here.signal.aborted) say(all ? 'Is this right? Then press the arrow' : 'I did not hear anything')
    } catch (e) { say(/Permission|NotFound|device/i.test(String(e)) ? "I can't find a microphone" : (e as Error).message) }
    finally { if (gone.current === here) { gone.current = null; setMic('off') } }
  }
  if (!has) return null
  return <button type="button" className={`mic ${mic === 'off' ? '' : 'on'}`} disabled={mic === 'ending'} aria-label={mic === 'off' ? 'Speak' : 'Stop listening'} title={mic === 'off' ? 'Speak' : 'Stop'} aria-pressed={mic !== 'off'} onClick={press}>{mic === 'off' ? <Mic size={22} /> : <Square size={16} fill="currentColor" />}</button>
}
