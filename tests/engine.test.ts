import assert from 'node:assert/strict'
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createAi } from '../src/main/ai.ts'
import { createEngine } from '../src/main/engine.ts'

const home = () => mkdtempSync(join(tmpdir(), 'medsis-engine-'))
test('without the AI packed in, there is no engine to start', () => assert.equal(createEngine('/nowhere', home()), null))
test('Medsis runs its own AI engine, and nothing stays behind', { skip: !existsSync('resources/ai/models/manifests') && 'needs npm run ai' }, async () => {
  process.env.OLLAMA_HOST = '127.0.0.1:1' // settings for another Ollama must not matter
  const engine = createEngine('resources/ai', home())!
  try {
    const [a, b] = await Promise.all([engine.up(), engine.up()])
    assert.equal(a, b, 'started once'); assert.ok(!a.endsWith(':11434'), 'not the port of an installed Ollama')
    assert.deepEqual(await createAi('qwen3.5:2b', undefined, undefined, engine).status(), { state: 'ready', model: 'qwen3.5:2b', vision: true })
    engine.stop(); await new Promise(r => setTimeout(r, 1500))
    await assert.rejects(fetch(a + '/api/version'))
  } finally { engine.stop(); delete process.env.OLLAMA_HOST }
})
