/** Speech in and out, both on this laptop. */
import { api, onStream } from './api.ts'
import { quietFor } from './sound.ts'

/** Chromium hands over the microphone's sound piece by piece; TypeScript does not know this yet. */
declare const MediaStreamTrackProcessor: new (o: { track: MediaStreamTrack }) => { readable: ReadableStream<AudioData> }

/** Listen until she goes quiet, or stopListening(). `heard` gets everything said so far, each time there is more. Nothing is recorded. */
export async function listen(heard: (text: string) => void, gone: AbortSignal): Promise<string> {
  const me = {}
  quietFor(me, true) // or it would write down an alert
  try { return await hear(heard, gone) } finally { quietFor(me, false) }
}
async function hear(heard: (text: string) => void, gone: AbortSignal): Promise<string> {
  hush() // or it would write down its own voice
  const mic = await navigator.mediaDevices.getUserMedia({ audio: true }), close = () => mic.getTracks().forEach(t => t.stop())
  if (gone.aborted) { close(); return '' }
  let off = () => {}
  try {
    const all = new Promise<string>((ok, no) => {
      off = onStream(s => { if (s.type !== 'heard') return; if (s.failed) return no(new Error('I could not listen just now')); if (s.text) heard(s.text); if (s.done) ok(s.text) })
      gone.addEventListener('abort', () => { stopListening(); ok('') })
    })
    await api.listen(true)
    void pour(new MediaStreamTrackProcessor({ track: mic.getAudioTracks()[0] }).readable)
    return await all
  } finally { off(); close() }
}
export const stopListening = () => void api.listen(false).catch(() => {})

/** How loud it is right now, 0 to 1: her voice while it listens, or Medsis's own. For the bars, and for nothing else. */
let heardNow = 0, meter: AnalyserNode | null = null
const strength = (part: Float32Array) => { let sum = 0; for (const x of part) sum += x * x; return Math.min(1, Math.sqrt(sum / (part.length || 1)) * 6) }
export function loudness() { if (!meter) return heardNow; const part = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(part); return strength(part) }

/** A tenth of a second at a time. */
async function pour(sound: ReadableStream<AudioData>) {
  const reader = sound.getReader()
  let some: Float32Array[] = [], n = 0
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    const a = r.value, part = new Float32Array(a.numberOfFrames), rate = a.sampleRate
    a.copyTo(part, { planeIndex: 0, format: 'f32-planar' }); a.close(); some.push(part); n += part.length; heardNow = Math.max(strength(part), heardNow * .8)
    if (n < rate / 10) continue
    const piece = new Float32Array(n); let at = 0
    for (const p of some) { piece.set(p, at); at += p.length }
    window.medsis.sound(piece, rate); some = []; n = 0
  }
  heardNow = 0
}

let player: AudioContext | null = null, onDone: (() => void) | null = null, at = 0
/** Medsis's own voice, made on this laptop one sentence at a time. */
export function speak(lines: string[], done: (failed: boolean) => void) {
  onDone?.() // these lines replace the ones being said; a separate stop would come back late and end the new ones
  const ctx = player = new AudioContext()
  const loud = meter = new AnalyserNode(ctx, { fftSize: 1024 }); loud.connect(ctx.destination)
  quietFor(ctx, true)
  at = 0
  const off = onStream(s => {
    if (s.type !== 'speech' || player !== ctx) return
    if (s.samples && s.rate) {
      const sound = ctx.createBuffer(1, s.samples.length, s.rate), node = ctx.createBufferSource()
      sound.copyToChannel(new Float32Array(s.samples), 0); node.buffer = sound; node.connect(loud)
      at = Math.max(at, ctx.currentTime + 0.05); node.start(at); at += sound.duration + 0.35 // a breath between sentences
    }
    if (s.done) setTimeout(() => { if (player === ctx) { finish(); done(!!s.failed) } }, Math.max(0, at - ctx.currentTime) * 1000)
  })
  const finish = () => { off(); void ctx.close(); quietFor(ctx, false); if (meter === loud) meter = null; if (player === ctx) { player = null; onDone = null } }
  onDone = finish
  api.speak(lines).catch(() => { finish(); done(true) })
}
export function hush() { if (onDone) { onDone(); void api.speak([]) } }
