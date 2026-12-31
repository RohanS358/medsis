/**
 * Fetches the AI engine and the model into resources/ai, so they are part of Medsis. Run once, while online: npm run ai
 * To build an installer for another system, name it: npm run ai -- win (or linux, mac).
 * Both are pinned: the public "qwen3.5:2b" has changed since it was tested here, and another build may answer differently.
 */
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { createZstdDecompress } from 'node:zlib'
import { get } from './get.ts'

const VERSION = 'v0.30.10', AI = join(import.meta.dirname, 'resources', 'ai')
const ENGINES: { [os: string]: [file: string, sha256: string] } = {
  linux: ['ollama-linux-amd64.tar.zst', '046d8f28e58d58477a49558d8d1bcb2e81ca8b287f93c44b12ff919c10d178dd'],
  win: ['ollama-windows-amd64.zip', '9606cee7501703a0969682667def313130f99ed73f44a88a7a8efe82d4b565f0'],
  mac: ['ollama-darwin.tgz', 'ad8a4d2918ed09480b8160419570602b4f49e48c9e3792efb601c0f54619e48e'],
}
const CONFIG = { digest: 'sha256:ee043a99abe5e8317272712ed08ee2993af1f7930d69aefa3eba562cdc2822bd', size: 473, mediaType: 'application/vnd.docker.container.image.v1+json' }
const LAYERS = [
  { digest: 'sha256:b709d81508a078a686961de6ca07a953b895d9b286c46e17f00fb267f4f2d297', size: 2741180928, mediaType: 'application/vnd.ollama.image.model' },
  { digest: 'sha256:9be69ef463066202c1b1bd299aaf42bad370a01ba4b40d293617859720776c17', size: 11354, mediaType: 'application/vnd.ollama.image.license' },
  { digest: 'sha256:9371364b27a52acac9d87f88bd93c9db1174d8d6ec57f6888925cdc1788871ff', size: 65, mediaType: 'application/vnd.ollama.image.params' },
]

const os = process.argv[2] ?? (process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux')
if (!ENGINES[os]) throw new Error('Choose linux, win or mac')

// ---------- the model: the same files for every system ----------
const stores = [process.env.OLLAMA_MODELS, join(homedir(), '.ollama', 'models'), '/usr/share/ollama/.ollama/models'].filter(x => !!x) as string[]
for (const { digest } of [CONFIG, ...LAYERS]) {
  const name = digest.replace(':', '-'), path = join(AI, 'models', 'blobs', name), here = stores.map(s => join(s, 'blobs', name)).find(existsSync)
  mkdirSync(join(AI, 'models', 'blobs'), { recursive: true })
  if (here && !existsSync(path)) copyFileSync(here, path) // already on this computer; get() still checks it
  await get(`https://registry.ollama.ai/v2/library/qwen3.5/blobs/${digest}`, path, digest.slice(7))
}
const manifest = join(AI, 'models', 'manifests', 'registry.ollama.ai', 'library', 'qwen3.5')
mkdirSync(manifest, { recursive: true })
writeFileSync(join(manifest, '2b'), JSON.stringify({ schemaVersion: 2, mediaType: 'application/vnd.docker.distribution.manifest.v2+json', config: CONFIG, layers: LAYERS }))

// ---------- the engine, without its graphics card files (about 2 GB): Medsis is made for laptops that have no such card ----------
const [file, sha] = ENGINES[os], done = join(AI, os)
if (existsSync(done)) console.log('already here: the engine for', os)
else {
  const archive = join(AI, file), dir = join(AI, os + '.part')
  await get(`https://github.com/ollama/ollama/releases/download/${VERSION}/${file}`, archive, sha)
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir)
  if (file.endsWith('.zst')) {
    const tar = spawn('tar', ['-x', '-C', dir], { stdio: ['pipe', 'inherit', 'inherit'] }), ended = new Promise<number | null>(r => tar.on('exit', r))
    await pipeline(createReadStream(archive), createZstdDecompress(), tar.stdin)
    if (await ended) throw new Error('The engine could not be unpacked')
  } else if (file.endsWith('.zip') && process.platform !== 'win32') execFileSync('unzip', ['-q', archive, '-d', dir]) // only the tar of Windows and macOS opens a zip
  else execFileSync(process.platform === 'win32' ? join(process.env.SystemRoot!, 'System32', 'tar.exe') : 'tar', ['-xf', archive, '-C', dir]) // in Git's shell, "tar" is another one
  const lib = join(dir, 'lib', 'ollama')
  if (existsSync(lib)) for (const d of readdirSync(lib, { withFileTypes: true })) if (d.isDirectory()) rmSync(join(lib, d.name), { recursive: true }) // one folder for each kind of card
  renameSync(dir, done); rmSync(archive)
}
console.log('The AI is in resources/ai')
