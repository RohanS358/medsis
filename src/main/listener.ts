/** A separate small process that writes down speech while it is being said. The main process closes it once it has been quiet for a while. */
import { createRequire } from 'node:module'
import { join } from 'node:path'

interface Stream { acceptWaveform(o: { samples: Float32Array; sampleRate: number }): void }
interface Recognizer { createStream(): Stream; isReady(s: Stream): boolean; decode(s: Stream): void; isEndpoint(s: Stream): boolean; getResult(s: Stream): { text: string } }
const { OnlineRecognizer } = createRequire(import.meta.url)('sherpa-onnx-node') as { OnlineRecognizer: new (c: object) => Recognizer }
const file = (name: string) => join(process.argv[2], name)
/** Seconds of quiet that mean she has finished. Long on purpose: people who are unwell stop to think. The model listens in steps of about a second, so it can take one more. */
const FINISHED = 2, NOTHING_SAID = 8, LONGEST = 60
const ear = new OnlineRecognizer({
  featConfig: { sampleRate: 16000, featureDim: 80 },
  modelConfig: { transducer: { encoder: file('encoder.int8.onnx'), decoder: file('decoder.int8.onnx'), joiner: file('joiner.int8.onnx') }, tokens: file('tokens.txt'), numThreads: 2, provider: 'cpu' },
  decodingMethod: 'greedy_search', enableEndpoint: true, rule1MinTrailingSilence: NOTHING_SAID, rule2MinTrailingSilence: FINISHED, rule3MinUtteranceLength: LONGEST,
})
/** At the microphone's own rate: the engine ends the whole process if the rate changes part way. */
const quiet = (seconds: number, sampleRate: number) => ({ samples: new Float32Array(sampleRate * seconds), sampleRate })

let id = 0, now: Stream | null = null, said = '', rate = 0
function write(done: boolean) {
  while (ear.isReady(now!)) ear.decode(now!)
  const text = ear.getResult(now!).text.trim(), over = done || ear.isEndpoint(now!)
  if (over || text !== said) process.parentPort.postMessage({ id, text, done: over })
  said = text
  if (over) now = null
}
process.parentPort.on('message', ({ data }: { data: { id: number; samples?: Float32Array; rate?: number; stop?: boolean } }) => {
  if (data.id < id) return
  if (data.id > id) { id = data.id; said = ''; rate = data.rate ?? 16000; now = ear.createStream(); now.acceptWaveform(quiet(0.5, rate)) } // without a moment of quiet first, it misses the first word
  if (!now) return
  if (data.samples && data.rate === rate) now.acceptWaveform({ samples: data.samples, sampleRate: rate })
  if (data.stop) now.acceptWaveform(quiet(2, rate)) // pushes the last words through
  write(!!data.stop)
})
