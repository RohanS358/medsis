/**
 * The AI's model, 2.7 GB. No installer can hold it, so the installed app fetches it by itself, once, and checks that it is exactly the one tested here.
 * Nothing about her is sent: it is a plain download. After a lost connection it goes on where it stopped.
 */
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { statfs } from 'node:fs/promises'
import { join } from 'node:path'
import { get } from '../../get.ts'
import type { AiStatus } from '../shared/types.ts'

export interface Layer { digest: string; size: number; mediaType: string }
const CONFIG: Layer = { digest: 'sha256:ee043a99abe5e8317272712ed08ee2993af1f7930d69aefa3eba562cdc2822bd', size: 473, mediaType: 'application/vnd.docker.container.image.v1+json' }
const LAYERS: Layer[] = [
  { digest: 'sha256:b709d81508a078a686961de6ca07a953b895d9b286c46e17f00fb267f4f2d297', size: 2741180928, mediaType: 'application/vnd.ollama.image.model' },
  { digest: 'sha256:9be69ef463066202c1b1bd299aaf42bad370a01ba4b40d293617859720776c17', size: 11354, mediaType: 'application/vnd.ollama.image.license' },
  { digest: 'sha256:9371364b27a52acac9d87f88bd93c9db1174d8d6ec57f6888925cdc1788871ff', size: 65, mediaType: 'application/vnd.ollama.image.params' },
]
export const FILES = [CONFIG, ...LAYERS], FROM = 'https://registry.ollama.ai/v2/library/qwen3.5/blobs/'
const ROOM = 300e6 // left free beside the model

const manifest = (models: string) => join(models, 'manifests', 'registry.ollama.ai', 'library', 'qwen3.5', '2b')
export const blob = (models: string, digest: string) => join(models, 'blobs', digest.replace(':', '-'))
/** The list is written last, so where it is, everything is. */
export const hasModel = (models: string) => existsSync(manifest(models))
export function writeManifest(models: string, [config, ...layers]: Layer[] = FILES) {
  mkdirSync(join(manifest(models), '..'), { recursive: true })
  writeFileSync(manifest(models), JSON.stringify({ schemaVersion: 2, mediaType: 'application/vnd.docker.distribution.manifest.v2+json', config, layers }))
}

/** Fetches the model into `models`, trying again until it is there. `state` is null once it is. */
export function fetchModel(models: string, done: () => void, { files = FILES, from = FROM, wait = 30000 } = {}) {
  const all = files.reduce((n, f) => n + f.size, 0), size = (p: string) => existsSync(p) ? statSync(p).size : 0
  const have = () => files.reduce((n, f) => n + (size(blob(models, f.digest)) || size(blob(models, f.digest) + '.part')), 0)
  let problem: 'waiting' | 'full' | undefined, over = hasModel(models)
  async function run() {
    while (!over) {
      try {
        mkdirSync(join(models, 'blobs'), { recursive: true })
        const disk = await statfs(models)
        if (disk.bavail * disk.bsize < all - have() + ROOM) throw Object.assign(new Error('The disk is full'), { code: 'ENOSPC' })
        for (const f of files) if (!existsSync(blob(models, f.digest))) await get(from + f.digest, blob(models, f.digest), f.digest.slice(7), () => { problem = undefined })
        writeManifest(models, files)
        over = true; done()
      } catch (e) {
        problem = (e as NodeJS.ErrnoException).code === 'ENOSPC' ? 'full' : 'waiting'
        console.error('the AI is not here yet:', (e as Error).message)
        await new Promise(r => setTimeout(r, wait).unref())
      }
    }
  }
  void run()
  return { state: (): AiStatus['coming'] => over ? undefined : { percent: Math.min(99, Math.floor(have() / all * 100)), problem } }
}
