/** Where the AI may speak for itself, and what it may never say. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import type { Ai } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'
import { isGeneral, unfit } from '../src/main/free.ts'

let next: unknown[] = [], seen: string[] = []
const ai = { model: 'fake', status: async () => ({ state: 'ready', model: 'fake', vision: false }), json: async (m: { content: string }[], schema: object) => { seen.push(m.map(x => x.content).join('\n')); const want = JSON.stringify(schema); if (want.includes('"lines"')) return { lines: [0] }; if (want.includes('"like"')) return { like: 'none' }; if (!next.length) throw new Error('no AI'); return next.shift() } } as unknown as Ai
const b = await createBackend({ dataDir: mkdtempSync(join(tmpdir(), 'medsis-free-')), resourcesDir: 'resources', ai, today: () => '2026-12-29', now: () => '2026-12-29T10:00', send: () => {} })
await b.api.signUp('Maya', 'tea-shop-2026', 'maya'); after(() => b.close())
const say = async (q: string, ...replies: unknown[]) => { next = replies; seen = []; return b.api.messages(await b.api.ask(null, q)).at(-1)! }

test('a greeting and small talk are in its own words', async () => {
  let m = await say('hello how are you', { say: 'I am doing well, Maya! How are you feeling today?' }); assert.equal(m.kind, 'free'); assert.match(m.text, /doing well/); assert.ok(m.quick?.length, 'the faces stay')
  m = await say('tell me a joke', { tool: 'not_health' }, { say: 'Why did the tea bag blush? It saw the hot water.' }); assert.equal(m.kind, 'free'); assert.match(m.text, /tea bag/)
  assert.doesNotMatch(seen[1], /metformin|6\.8|126\/78/i, 'nothing of her record is in what it is given')
  m = await say('thank you'); assert.equal(m.kind, 'rule', 'without the AI the fixed sentence stands'); assert.match(m.text, /Always/)
})
test('what it may not say is never shown', async () => {
  for (const bad of ['Take 500 mg of metformin.', 'Your blood sugar is fine.', 'You have a mild infection.', 'It is safe to stop it.', 'I have called your daughter.', 'I saved that for you.', 'Ginger cures it.', 'No need to see a doctor.', 'Try taking a tablet.', 'The nurse said she hopes you feel better.', 'You should try some honey in it.']) { const m = await say('tell me a joke', { tool: 'not_health' }, { say: bad }, { say: bad }); assert.equal(m.kind, 'unknown', bad); assert.match(m.text, /outside what I know/) }
})
test('her own record is never in its words', async () => {
  for (const q of ['how much metformin should I take', 'is my sugar better', 'when do I see the doctor', 'what am I allergic to', 'should I stop taking losartan', 'I have chest pain', 'what did the nurse say about pneumonia', 'what will happen to me in ten years', 'did they take an x-ray']) { const m = await say(q, { tool: 'not_health' }, { say: 'Sure, whatever you like.' }); assert.notEqual(m.kind, 'free', q) }
})
test('general health is explained, and says that it is general', async () => {
  const m = await say('why do people snore', { tool: 'search_papers' }, { say: 'Snoring happens when air makes the soft parts of the throat shake.' }); assert.equal(m.kind, 'free'); assert.match(m.text, /throat shake\. That is general, not from your papers\.$/)
  for (const q of ['how can I sleep better', 'why is walking good', 'what is cholesterol', 'tell me about sleep']) assert.ok(isGeneral(q), q)
  for (const q of ['do I need an operation', 'is it safe to get pregnant', 'do I have cancer', 'what will happen to me', 'why am I tired', 'can I stop metformin', 'what dose of losartan is normal', 'why does my mother cough', 'what did the nurse say about pneumonia', 'what did the doctor write about walking', 'what does the hospital paper say about sleep']) assert.ok(!isGeneral(q), q)
})
test('what a small model gets wrong about her illness is left to the leaflets', async () => { for (const q of ['what does the pancreas do', 'why is high blood pressure bad', 'what is insulin']) { const m = await say(q, { tool: 'search_papers' }, { say: 'It makes sugar.' }); assert.notEqual(m.kind, 'free', q) } })
test('a greeting always asks back', async () => { assert.match((await say('hello', { say: 'Hello Maya, lovely to see you.' })).text, /How are you feeling today\?$/) })
test('the house and the shop are no illness', async () => { for (const q of ['what is the price of sugar', 'how do I wash a blood stain out of a shirt']) assert.equal((await say(q, { tool: 'not_health' }, { say: 'Cold water and soap, or a look in the shop.' })).kind, 'free', q) })
test('ordinary sentences pass the check', () => {
  const w = { record: { medicines: [] } } as unknown as Parameters<typeof unfit>[1]
  for (const s of ['I am well, thank you! How are you feeling today?', 'Wash the rice, add twice as much water, and cook it for 15 minutes.', '2 plus 2 is 4.', 'I can\'t look up the weather here, but I hope it is sunny.', 'Hold the onion still and cut it in half first.']) assert.equal(unfit(s, w), null, s)
})
