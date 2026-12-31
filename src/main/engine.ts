/** The AI engine that comes inside Medsis. The app starts it on a port of its own and stops it when it closes, so nothing else has to be installed. */
import { type ChildProcess, spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { hasModel } from './model.ts'

const OS = process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux'
const freePort = () => new Promise<number>((yes, no) => { const s = createServer().on('error', no).listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => yes(port)) }) })

export interface Engine { up(): Promise<string>; stop(): void }

/** `dir` holds the engine and may be read-only. `home` is where the engine keeps its own few files, and the model, unless that is in `dir` too. Null if the engine was not packed in. */
export function createEngine(dir: string, home: string, patience = 40000): Engine | null {
  const program = join(dir, OS, OS === 'win' ? 'ollama.exe' : OS === 'linux' ? 'bin/ollama' : 'ollama')
  if (!existsSync(program)) return null
  let child: ChildProcess | null = null, running: Promise<string> | null = null, over = false

  async function start(): Promise<string> {
    const host = `127.0.0.1:${await freePort()}`, end = Date.now() + patience
    if (over) throw new Error('Medsis is closing')
    mkdirSync(home, { recursive: true })
    // Settings meant for another Ollama on this computer must not reach this one.
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^OLLAMA_/i.test(k)))
    const p = child = spawn(program, ['serve'], { stdio: 'ignore', windowsHide: true, env: { ...env, HOME: home, USERPROFILE: home, OLLAMA_HOST: host, OLLAMA_MODELS: join(hasModel(join(dir, 'models')) ? dir : home, 'models'), OLLAMA_NOPRUNE: '1', OLLAMA_NO_CLOUD: '1' } })
    let gone = false
    const ended = () => { gone = true; if (child === p) { child = null; running = null } } // the next question starts it again
    p.on('error', ended).on('exit', ended)
    while (!gone && Date.now() < end) {
      if (await fetch(`http://${host}/api/version`, { signal: AbortSignal.timeout(1000) }).then(r => r.ok, () => false)) return `http://${host}`
      await new Promise(r => setTimeout(r, 100))
    }
    kill(p)
    throw new Error('The AI engine did not start')
  }
  // The engine runs the model in a process of its own. Windows would leave that one behind, so there the whole family is ended.
  // ponytail: if Medsis itself is killed, the engine stays until the computer restarts (small: the model leaves memory after ten minutes).
  function kill(p: ChildProcess) { if (OS === 'win' && p.pid) spawnSync('taskkill', ['/pid', String(p.pid), '/t', '/f'], { windowsHide: true }); else p.kill() }
  const stop = () => { over = true; if (child) kill(child) }
  process.on('exit', stop) // however Medsis ends
  return {
    stop,
    up: () => running ??= start().catch(e => { running = null; throw e }),
  }
}
