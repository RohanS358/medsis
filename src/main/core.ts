import { readFileSync } from 'node:fs'

export interface SearchDoc { id: string; text: string; boost?: number }
export interface Hit { id: string; score: number; coverage: number }
interface Exports { memory: WebAssembly.Memory; reserve(n: number): number; release(p: number, n: number): void; call(p: number, n: number): bigint }

/** The Rust core, loaded from resources/core.wasm. */
export function loadCore(path: string) {
  const wasm = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(path))).exports as unknown as Exports
  const send = <T>(request: object): T => {
    const bytes = new TextEncoder().encode(JSON.stringify(request))
    const p = wasm.reserve(bytes.length)
    new Uint8Array(wasm.memory.buffer, p, bytes.length).set(bytes)
    const out = BigInt.asUintN(64, wasm.call(p, bytes.length))
    const at = Number(out >> 32n), len = Number(out & 0xffffffffn)
    const reply = JSON.parse(new TextDecoder().decode(new Uint8Array(wasm.memory.buffer, at, len)))
    wasm.release(at, len)
    if (reply?.error) throw new Error('core: ' + reply.error)
    return reply
  }
  return {
    search: (docs: SearchDoc[], query: string, limit: number) => send<Hit[]>({ op: 'search', docs, query, limit }),
    closest: (word: string, candidates: string[]) => send<string | null>({ op: 'closest', word, candidates }),
  }
}
export type Core = ReturnType<typeof loadCore>
