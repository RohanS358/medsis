/** Which local model picks the right tool? Run: MEDSIS_MODEL=qwen3.5:2b node tests/compare-tools.ts */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createAi } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'
import { pickTool } from '../src/main/tools.ts'

/** Words she might say -> the tool (or any of the tools) that would serve her, and the item. */
const CASES: [string, string, RegExp?][] = [
  ['Which tablets should I take now?', 'medicines_now'], ['what is on my medicine list', 'medicines_now'],
  ['How much metformin should I take?', 'about_medicine', /Metformin/], ['why did they stop amlodipine', 'about_medicine', /Amlodipine/], ['when do i take losartan', 'about_medicine', /Losartan/], ['did my cholesterol tablet change', 'about_medicine|medicines_now', /Atorvastatin|^$/],
  ['I found a strip that says Amlodipine 5 mg', 'check_strip|about_medicine'], ['there is a packet of Metformin 500 mg in my drawer, is it mine', 'check_strip|about_medicine'],
  ['Is my sugar getting better?', 'my_results', /blood sugar/], ['how is my bp', 'my_results', /blood pressure/], ['Am I getting better?', 'my_results', /overall/], ['how much weight did I lose', 'my_results', /weight/], ['are my kidneys ok', 'my_results', /kidneys/], ['cholesterol numbers', 'my_results', /cholesterol/],
  ['what should my sugar number be', 'targets|my_results'], ['When is my next appointment?', 'coming_up', /doctor visit/], ['can I eat before my blood test', 'coming_up', /doctor visit/], ['when is my next eye check', 'coming_up', /eye/], ['did I get the pneumonia vaccine', 'coming_up', /pneumonia/], ['when did I have the flu injection', 'coming_up|search_papers', /flu|^$/],
  ['do any of my papers disagree', 'papers_disagree'], ['which paper should I trust', 'papers_disagree'], ['what am I allergic to', 'allergies'],
  ['what does HbA1c mean', 'search_papers'], ['how do I look after my feet', 'search_papers'], ['what happened in the hospital', 'search_papers'], ['how much should I walk', 'search_papers'], ['what did the eye doctor find', 'search_papers|coming_up'], ['what is my blood type', 'search_papers'], ['can I eat rice', 'search_papers'],
  ['my calves are aching', 'how_i_feel'], ['I feel dizzy when I stand up', 'how_i_feel'], ['I have not been sleeping well this week', 'how_i_feel|save_to_history'],
  ['my father had a heart attack', 'save_to_history'], ['I had typhoid in 2009', 'save_to_history'], ['I started drinking karela juice every morning', 'save_to_history'], ['please remember that eggs give me a rash', 'save_to_history'], ['I walk to the temple every day', 'save_to_history'],
  ['what did I tell you before', 'my_history'], ['show me what I wrote about my family', 'my_history'],
  ['I no longer drink tulsi tea', 'change_history', /Tulsi/], ['change my headache, it started in October', 'change_history', /Headache/], ['delete the headache I wrote', 'remove_history', /Headache/], ['remove tulsi tea from my history', 'remove_history', /Tulsi/],
  ['remind me to ask the doctor about my knee', 'add_question'], ['add a question: can I fast during Dashain', 'add_question'],
  ['remind me to call the clinic tomorrow at 10', 'set_reminder'], ['set an alarm for my tablets', 'set_reminder'], ['notify me to check my feet every evening', 'set_reminder'],
  ['tell me how to cut onions', 'not_health'], ['what is the weather today', 'not_health'], ['thank you', 'not_health'], ['how do I grow my tea shop', 'not_health'], ['who won the football', 'not_health'], ['what is the price of sugar', 'not_health'],
]
const ai = createAi()
const b = await createBackend({ dataDir: mkdtempSync(join(tmpdir(), 'medsis-tools-')), resourcesDir: 'resources', ai, today: () => '2026-12-28', send: () => {} })
await b.api.signUp('Maya', 'tea-shop-2026', 'maya')
b.api.saveEntry({ category: 'medicine', data: { what: 'Tulsi tea', often: 'every evening', taking: 'Yes' } })
b.api.saveEntry({ category: 'symptom', data: { what: 'Headache', when: 'last week', ongoing: 'Yes' } })
const w = b.world(), times: number[] = []
let right = 0
for (const [q, tool, item] of CASES) {
  const t = performance.now()
  const c = await pickTool(w, ai, q, '', new AbortController().signal).catch(e => ({ tool: 'ERROR ' + (e as Error).message.slice(0, 60), item: '' }))
  times.push((performance.now() - t) / 1000)
  const ok = tool.split('|').includes(c.tool) && (!item || item.test(c.item ?? '') || (c.tool !== tool.split('|')[0]))
  if (ok) right++; else console.log(`  wrong: "${q}" -> ${c.tool} ${c.item ?? ''}`)
}
times.shift(); times.sort((a, z) => a - z)
console.log(`${ai.model}: ${right}/${CASES.length} right, median ${times[times.length >> 1].toFixed(1)}s, slowest ${times.at(-1)!.toFixed(1)}s`)
b.close()
