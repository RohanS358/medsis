import type { Api, Stream } from '../../shared/types.ts'

type Bridge = { call(name: string, args: unknown[]): Promise<{ ok?: unknown; error?: string }>; sound(samples: Float32Array, rate: number): void; language(l: string): void; /** How the window comes up: with the opening, still hidden, or at once. */ arrival(): Promise<'open' | 'wait' | 'now'>; /** The newer version that waits, or ''. */ update(): Promise<string>; install(): void; /** Goodbye is said. */ gone(): void; onStream(fn: (s: Stream) => void): () => void; platform: string }
declare global { interface Window { medsis: Bridge } }

type Remote = { [K in keyof Api]: (...a: Parameters<Api[K]>) => Promise<Awaited<ReturnType<Api[K]>>> }
export const api = new Proxy({} as Remote, {
  get: (_t, name: string) => async (...args: unknown[]) => {
    const r = await window.medsis.call(name, args)
    if (r.error) throw new Error(r.error)
    return r.ok
  },
})
export const onStream = (fn: (s: Stream) => void) => window.medsis.onStream(fn)
/** Missing only while the app is being rebuilt; the window then opens again by itself. */
export const platform = window.medsis?.platform ?? ''
