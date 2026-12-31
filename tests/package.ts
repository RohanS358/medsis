/** Does an installed or unpacked Medsis open, and does its own AI answer? Run: npm run test:package -- <folder it is in> */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createAi } from '../src/main/ai.ts'
import { createEngine } from '../src/main/engine.ts'

const dir = process.argv[2], mac = process.platform === 'darwin', data = mkdtempSync(join(tmpdir(), 'medsis-package-'))
const program = mac ? join(dir, 'Medsis.app/Contents/MacOS/Medsis') : join(dir, process.platform === 'win32' ? 'Medsis.exe' : 'medsis')
const resources = mac ? join(dir, 'Medsis.app/Contents/Resources/resources') : join(dir, 'resources/resources')

const app = spawn(program, process.env.MEDSIS_NO_SANDBOX ? ['--no-sandbox'] : [], { env: { ...process.env, MEDSIS_DATA: data }, stdio: 'inherit' })
let ended = ''
app.on('error', e => { ended = e.message }).on('exit', (code, signal) => { ended ||= `code ${code}, signal ${signal}` })
await new Promise(r => setTimeout(r, 20000))
assert.equal(ended, '', `Medsis closed by itself: ${ended}`)
assert.ok(existsSync(join(data, 'Local State')), 'it uses the folder it was given')
app.kill(); console.log('ok  it opens and stays open')

const engine = createEngine(join(resources, 'ai'), join(data, 'engine'))
assert.ok(engine, 'the AI engine is inside')
const ai = createAi('qwen3.5:2b', 300000, undefined, engine)
assert.equal((await ai.status()).state, 'ready', 'the model is inside')
const { tool } = await ai.json<{ tool: string }>([{ role: 'user', content: 'Which tool answers "which tablets do I take now?": medicines or weather?' }], { type: 'object', required: ['tool'], properties: { tool: { enum: ['medicines', 'weather'] } } }, new AbortController().signal)
assert.equal(tool, 'medicines'); engine.stop(); console.log('ok  its own AI answers')
process.exit(0)
