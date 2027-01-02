/** Does an installed or unpacked Medsis open, fetch the AI's model by itself, and does its own AI answer? Needs the internet, and fetches 2.7 GB. Run: npm run test:package -- <folder it is in> */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync } from 'node:fs'
import { cpus, freemem, tmpdir } from 'node:os'
import { join } from 'node:path'
import { createAi } from '../src/main/ai.ts'
import { createEngine } from '../src/main/engine.ts'
import { hasModel } from '../src/main/model.ts'

const dir = process.argv[2], mac = process.platform === 'darwin', data = mkdtempSync(join(tmpdir(), 'medsis-package-'))
const program = mac ? join(dir, 'Medsis.app/Contents/MacOS/Medsis') : join(dir, process.platform === 'win32' ? 'Medsis.exe' : 'medsis')
const resources = mac ? join(dir, 'Medsis.app/Contents/Resources/resources') : join(dir, 'resources/resources')

const app = spawn(program, process.env.MEDSIS_NO_SANDBOX ? ['--no-sandbox'] : [], { env: { ...process.env, MEDSIS_DATA: data }, stdio: 'inherit' })
let ended = ''
app.on('error', e => { ended = e.message }).on('exit', (code, signal) => { ended ||= `code ${code}, signal ${signal}` })
await new Promise(r => setTimeout(r, 20000))
assert.equal(ended, '', `Medsis closed by itself: ${ended}`)
assert.ok(existsSync(join(data, 'Local State')), 'it uses the folder it was given')
console.log('ok  it opens and stays open')
for (const end = Date.now() + 40 * 60000; !hasModel(join(data, 'ai', 'models'));) {
  assert.equal(ended, '', `Medsis closed by itself: ${ended}`); assert.ok(Date.now() < end, 'the model arrives within 40 minutes')
  await new Promise(r => setTimeout(r, 2000))
}
console.log('ok  it fetched its AI by itself')
app.kill(); await new Promise(r => setTimeout(r, 3000))

// On some of GitHub's Linux computers the engine crashed ("segmentation fault"), on most it did not. This is to find out on which.
console.log(`    ${cpus().length} x ${cpus()[0]?.model}, ${(freemem() / 1e9).toFixed(1)} GB of memory free`)
const engine = createEngine(join(resources, 'ai'), join(data, 'ai'))
assert.ok(engine, 'the AI engine is inside')
const ai = createAi('qwen3.5:2b', 300000, undefined, engine)
assert.equal((await ai.status()).state, 'ready', 'the model is inside')
const { tool } = await ai.json<{ tool: string }>([{ role: 'user', content: 'Which tool answers "which tablets do I take now?": medicines or weather?' }], { type: 'object', required: ['tool'], properties: { tool: { enum: ['medicines', 'weather'] } } }, new AbortController().signal)
assert.equal(tool, 'medicines'); engine.stop(); console.log('ok  its own AI answers')
process.exit(0)
