/** The local model. Talks only to the engine on this laptop, and refuses models that would run elsewhere. */
import { spawn } from 'node:child_process'
import type { AiStatus } from '../shared/types.ts'
import type { Engine } from './engine.ts'

/** Only when running from the code without `npm run ai`: an Ollama that is installed on this computer. */
const HOST = 'http://127.0.0.1:11434'
export interface AiMessage { role: 'system' | 'user' | 'assistant'; content: string }

/** `patience`: on a very busy laptop the AI can stall. After this she gets the closest match from her papers instead. */
/** The engine's own words go to the log: "500" alone does not say whether memory, the disk or the model was the trouble. The message stays short, because a photo that can't be read shows it. */
const refusal = async (res: Response) => { console.error('ai engine:', res.status, (await res.text().catch(() => '')).slice(0, 300)); return new Error(`The local AI replied ${res.status}`) }

export function createAi(model = process.env.MEDSIS_MODEL || 'qwen3.5:2b', patience = 90000, pause = 20000, engine: Engine | null = null) {
  const call = async (path: string, init?: RequestInit) => fetch((engine ? await engine.up() : HOST) + path, init)
  // Ollama can also route names ending in "cloud" to a remote server. Health data must never go there.
  if (/cloud/i.test(model)) throw new Error('Cloud models are not allowed. Health information stays on this laptop.')
  let tried = false, vision: boolean | null = null
  // MEDSIS_CPU=1 ignores any graphics card, to test as an ordinary laptop.
  const options = { num_ctx: 4096, temperature: 0, num_predict: 400, repeat_penalty: 1.05, ...(process.env.MEDSIS_CPU ? { num_gpu: 0, num_thread: 4 } : {}) }

  async function status(): Promise<Omit<AiStatus, 'voice'>> {
    const tags = await (engine ? engine.up() : Promise.resolve()).then(() => call('/api/tags', { signal: AbortSignal.timeout(2000) })).then(r => r.json()).catch(() => null) as { models: { name: string }[] } | null
    if (!tags) {
      if (!tried && !engine) {
        tried = true
        spawn('ollama', ['serve'], { env: { ...process.env, OLLAMA_HOST: '127.0.0.1:11434' }, stdio: 'ignore', detached: false, windowsHide: true }).on('error', () => {})
        await new Promise(r => setTimeout(r, 1500))
        return status()
      }
      return { state: 'no-ollama', model, vision: false }
    }
    const ready = tags.models.some(m => m.name === model || m.name === model + ':latest')
    if (ready && vision === null) vision = await call('/api/show', { method: 'POST', body: JSON.stringify({ model }) }).then(async r => ((await r.json()) as { capabilities?: string[] }).capabilities?.includes('vision') ?? false).catch(() => null)
    return { state: ready ? 'ready' : 'no-model', model, vision: ready && !!vision }
  }

  /**
   * Ask for JSON that fits a schema, so the model cannot produce anything else.
   * Ollama's chat endpoint silently ignores schemas for qwen3.5 when thinking is off, so for Qwen the prompt is
   * written out in the model's own format (ChatML), where the schema is enforced.
   */
  async function json<T>(messages: AiMessage[], schema: object, signal: AbortSignal, /** 0: always the same. More: livelier words, for talking. */ temperature = 0): Promise<T> {
    used(1)
    const base = { model, stream: false, format: schema, keep_alive: '10m', options: { ...options, temperature } } // memory is freed after ten quiet minutes
    const raw = /qwen/i.test(model)
    const prompt = () => messages.map(m => `<|im_start|>${m.role}\n${m.content.replaceAll('<|', '< |')}<|im_end|>\n`).join('') + '<|im_start|>assistant\n<think>\n\n</think>\n\n'
    const res = await call((raw ? '/api/generate' : '/api/chat'), { method: 'POST', signal: AbortSignal.any([signal, AbortSignal.timeout(patience)]), body: JSON.stringify(raw ? { ...base, prompt: prompt(), raw: true } : { ...base, messages, think: false }) })
    if (!res.ok) throw await refusal(res)
    const r = await res.json() as { response?: string; message?: { content: string } }
    return JSON.parse(r.response ?? r.message!.content)
  }
  async function media(name: string, prompt: string, bytes: Uint8Array, extra: object, keep: string, signal: AbortSignal): Promise<string> {
    const res = await call('/api/chat', { method: 'POST', signal, body: JSON.stringify({ model: name, stream: false, think: false, keep_alive: keep, options: { ...options, repeat_penalty: 1, ...extra }, messages: [{ role: 'user', content: prompt, images: [Buffer.from(bytes).toString('base64')] }] }) })
    if (!res.ok) throw await refusal(res)
    return (await res.json() as { message: { content: string } }).message.content
  }
  /** Copy the print in a photo of a paper. */
  async function see(prompt: string, jpeg: Uint8Array, signal: AbortSignal): Promise<string> {
    used(FULL) // a photo needs twice the working memory, which questions don't
    const more = { num_ctx: 8192, num_predict: 2000 }
    if (!/qwen/i.test(model)) return media(model, prompt, jpeg, more, '10m', signal)
    // Left to choose, it sometimes answers with a whole web page. Starting the reply with "# " holds it to the plain layout.
    const res = await call('/api/generate', { method: 'POST', signal, body: JSON.stringify({ model, raw: true, stream: false, keep_alive: '10m', images: [Buffer.from(jpeg).toString('base64')], options: { ...options, repeat_penalty: 1, ...more }, prompt: `<|im_start|>user\n[img-0]${prompt}<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n# ` }) })
    if (!res.ok) throw await refusal(res)
    return '# ' + (await res.json() as { response: string }).response.trim()
  }
  /** Loading the model is the slowest part, so it begins when she opens the app, not when she asks. */
  const warm = () => call('/api/generate', { method: 'POST', body: JSON.stringify({ model, keep_alive: '10m', options }) }).then(() => {}, () => {})
  /** Take the model out of memory now. */
  const rest = () => { clearTimeout(quiet); kept = 0; return call('/api/generate', { method: 'POST', body: JSON.stringify({ model, keep_alive: 0 }) }).then(() => {}, () => {}) }
  /**
   * Ollama's engine keeps a copy of every prompt, about 25 MB each and up to 8 GB, which is a whole small laptop.
   * It has no setting for this in a request, so once enough has piled up the model is loaded afresh while she reads.
   */
  const FULL = 12
  let kept = 0, asking = 0, quiet: NodeJS.Timeout | undefined
  const used = (n: number) => { kept += n; clearTimeout(quiet) }
  const busy = <A extends unknown[], R>(f: (...a: A) => Promise<R>) => async (...a: A): Promise<R> => {
    asking++
    try { return await f(...a) } finally { if (!--asking && kept >= FULL) quiet = setTimeout(() => { void rest().then(warm) }, pause).unref() }
  }
  return { status, json: busy(json) as typeof json, see: busy(see), warm, rest, model }
}
export type Ai = Pick<ReturnType<typeof createAi>, 'status' | 'json' | 'see' | 'model'> & { warm?(): Promise<void>; rest?(): Promise<void> }

/** Ask for line numbers and nothing else. 0 means "none of these". */
export async function chooseLines(ai: Ai, messages: AiMessage[], count: number, max: number, signal: AbortSignal): Promise<number[]> {
  const { lines } = await ai.json<{ lines: number[] }>(messages, { type: 'object', required: ['lines'], properties: { lines: { type: 'array', minItems: 1, maxItems: max, items: { type: 'integer', enum: [...Array(count + 1).keys()] } } } }, signal)
  if (!Array.isArray(lines)) throw new Error('The AI did not reply with line numbers')
  return [...new Set(lines)].filter(n => Number.isInteger(n) && n > 0 && n <= count)
}
