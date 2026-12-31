/** A separate small process that holds the voice. The main process closes it once it has been quiet for a while. */
import { createRequire } from 'node:module'
import { join } from 'node:path'

interface Audio { samples: Float32Array; sampleRate: number }
interface Tts { generate(o: { text: string; sid: number; speed: number; enableExternalBuffer: boolean }): Audio }
const { OfflineTts } = createRequire(import.meta.url)('sherpa-onnx-node') as { OfflineTts: new (c: object) => Tts }
const dir = process.argv[2]
/** To change the voice, put another Piper voice in resources/voice and name it here. */
const VOICE = 'en_US-hfc_female-medium.onnx'
/** Livelier than Piper's defaults (0.667, 0.8, 1); chosen by ear. Tone, rhythm, pace. */
const TONE = 0.9, RHYTHM = 1, PACE = 0.95
const tts = new OfflineTts({ model: { vits: { model: join(dir, VOICE), tokens: join(dir, 'tokens.txt'), dataDir: join(dir, 'espeak-ng-data'), noiseScale: TONE, noiseScaleW: RHYTHM }, numThreads: 2, provider: 'cpu' }, maxNumSentences: 1 })

let latest = 0
process.parentPort.on('message', async ({ data }: { data: { id: number; say: string[] } }) => {
  latest = data.id
  for (const text of data.say) {
    await new Promise(r => setImmediate(r)) // lets a Stop, or a newer request, in between sentences
    if (latest !== data.id) return
    const a = tts.generate({ text, sid: 0, speed: PACE, enableExternalBuffer: false }) // Electron does not allow external buffers
    process.parentPort.postMessage({ id: data.id, samples: a.samples, rate: a.sampleRate })
  }
  process.parentPort.postMessage({ id: data.id, done: true })
})
