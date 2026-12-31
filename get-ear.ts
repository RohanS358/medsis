/** Fetches the model that writes down speech into resources/ear. It is too big to keep with the code. Run once, while online: npm run ear */
import { join } from 'node:path'
import { get } from './get.ts'

const FROM = 'https://huggingface.co/csukuangfj/sherpa-onnx-nemotron-speech-streaming-en-0.6b-int8-2026-01-14/resolve/main/'
const FILES = {
  'decoder.int8.onnx': '1fb1795cb46e7d0e99b2e096eae83f7e324294e895975a1a894b0384cbbe37f6',
  'joiner.int8.onnx': 'a3f41dccc0f67f37e4210051d1c39a29d473c841cfc32fe574135bac890db91d',
  'encoder.int8.onnx': '2f6ae81fe4ccd69ef04cdf048ecd49628e2d3148a6195e152a91b4d2497952dc',
}
for (const [name, want] of Object.entries(FILES)) await get(FROM + name, join(import.meta.dirname, 'resources', 'ear', name), want)
