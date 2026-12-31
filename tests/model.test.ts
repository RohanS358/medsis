import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { blob, fetchModel, hasModel, type Layer } from '../src/main/model.ts'

test('the AI is fetched by itself: a lost connection goes on where it stopped, and a wrong file is not kept', async () => {
  const big = randomBytes(3_000_000), small = randomBytes(400), wrong = randomBytes(400)
  const layer = (b: Buffer): Layer => ({ digest: 'sha256:' + createHash('sha256').update(b).digest('hex'), size: b.length, mediaType: 'x' })
  const files = [layer(small), layer(big)], ranges: string[] = []
  let smalls = 0, bigs = 0
  const server = createServer((q, r) => {
    if (q.url!.endsWith(files[0].digest)) return void r.end(smalls++ ? small : wrong)
    ranges.push(q.headers.range ?? '')
    const from = Number(q.headers.range?.match(/\d+/)?.[0] ?? 0)
    r.writeHead(from ? 206 : 200, { 'content-length': big.length - from })
    if (bigs++) r.end(big.subarray(from))
    else r.write(big.subarray(0, 1_000_000), () => setTimeout(() => r.destroy(), 200)) // the connection is lost
  }).listen(0, '127.0.0.1')
  await new Promise(r => server.once('listening', r))
  const models = mkdtempSync(join(tmpdir(), 'medsis-model-')), seen = new Set<string | undefined>()
  try {
    let done = 0
    const m = fetchModel(models, () => { done++ }, { files, from: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, wait: 100 })
    const end = Date.now() + 10000
    while (!done && Date.now() < end) { const s = m.state(); if (s) { seen.add(s.problem); assert.ok(s.percent < 100); assert.ok(!hasModel(models), 'not called ready before it is') } await new Promise(r => setTimeout(r, 10)) }
    assert.equal(done, 1); assert.equal(m.state(), undefined); assert.ok(hasModel(models))
    assert.ok(seen.has('waiting'), 'it says that it is waiting')
    assert.equal(ranges[0], ''); assert.match(ranges[1], /^bytes=[1-9]\d*-$/, 'it goes on, not from the start')
    assert.deepEqual(readFileSync(blob(models, files[1].digest)), big); assert.deepEqual(readFileSync(blob(models, files[0].digest)), small)
  } finally { server.close(); server.closeAllConnections() }
})
