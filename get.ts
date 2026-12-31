/** Fetches one big file and checks that it is exactly the expected one. After a lost connection, running it again goes on where it stopped. */
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { basename, dirname } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'

export const sum = async (path: string) => { const h = createHash('sha256'); await pipeline(createReadStream(path), h); return h.digest('hex') }
/** `arrived` is called for each piece. */
export async function get(url: string, path: string, want: string, arrived = () => {}) {
  const name = basename(path), part = path + '.part'
  if (existsSync(path) && await sum(path) === want) { console.log('already here:', name); return }
  mkdirSync(dirname(path), { recursive: true })
  const have = existsSync(part) ? statSync(part).size : 0
  console.log(have ? 'going on with' : 'fetching', name)
  const r = await fetch(url, have ? { headers: { range: `bytes=${have}-` } } : {})
  if (r.status !== 416) { // 416: all of it is here already
    if (!r.ok || !r.body) throw new Error(`${name}: the site replied ${r.status}`)
    await pipeline(Readable.fromWeb(r.body as import('node:stream/web').ReadableStream), new Transform({ transform(piece, _enc, next) { arrived(); next(null, piece) } }), createWriteStream(part, { flags: r.status === 206 ? 'a' : 'w' }))
  }
  if (await sum(part) !== want) { rmSync(part); throw new Error(`${name} did not arrive as expected. Please try again.`) }
  renameSync(part, path)
}
