/**
 * Fetches the AI engine and the model into resources/ai, so they are part of Medsis. Run once, while online: npm run ai
 * To build an installer for another system, name it: npm run ai -- win (or linux, mac). With --engine it leaves the model out:
 * installers don't hold it, the installed app fetches it by itself (src/main/model.ts).
 * Both are pinned: the public "qwen3.5:2b" has changed since it was tested here, and another build may answer differently.
 */
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, createReadStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { createZstdDecompress } from 'node:zlib'
import { get } from './get.ts'
import { blob, FILES, FROM, writeManifest } from './src/main/model.ts'

const VERSION = 'v0.30.10', AI = join(import.meta.dirname, 'resources', 'ai')
const ENGINES: { [os: string]: [file: string, sha256: string] } = {
  linux: ['ollama-linux-amd64.tar.zst', '046d8f28e58d58477a49558d8d1bcb2e81ca8b287f93c44b12ff919c10d178dd'],
  win: ['ollama-windows-amd64.zip', '9606cee7501703a0969682667def313130f99ed73f44a88a7a8efe82d4b565f0'],
  mac: ['ollama-darwin.tgz', 'ad8a4d2918ed09480b8160419570602b4f49e48c9e3792efb601c0f54619e48e'],
}
const os = process.argv.slice(2).find(a => a !== '--engine') ?? (process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux')
if (!ENGINES[os]) throw new Error('Choose linux, win or mac')

// ---------- the model: the same files for every system ----------
if (!process.argv.includes('--engine')) {
  const models = join(AI, 'models'), stores = [process.env.OLLAMA_MODELS, join(homedir(), '.ollama', 'models'), '/usr/share/ollama/.ollama/models'].filter(x => !!x) as string[]
  mkdirSync(join(models, 'blobs'), { recursive: true })
  for (const { digest } of FILES) {
    const path = blob(models, digest), here = stores.map(s => blob(s, digest)).find(existsSync)
    if (here && !existsSync(path)) copyFileSync(here, path) // already on this computer; get() still checks it
    await get(FROM + digest, path, digest.slice(7))
  }
  writeManifest(models)
}

// ---------- the engine, without its graphics card files (about 2 GB): Medsis is made for laptops that have no such card ----------
const [file, sha] = ENGINES[os], done = join(AI, os)
if (existsSync(done)) console.log('already here: the engine for', os)
else {
  const archive = join(AI, file), dir = join(AI, os + '.part')
  mkdirSync(AI, { recursive: true })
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
// The engine's own file for Intel's server processors with AMX crashes on every one of them (3 of 3 tried, and 0 of 5 others). Without it, it takes the next best.
const libs = join(done, 'lib', 'ollama')
if (existsSync(libs)) for (const f of readdirSync(libs)) if (f.includes('cpu-sapphirerapids')) rmSync(join(libs, f))
console.log('The AI is in resources/ai')
