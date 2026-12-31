import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { createAi, chooseLines, type Ai } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'
import { buildRecord } from '../src/main/record.ts'
import { readPhotoText, tidy } from '../src/main/photo.ts'
import { loadCore } from '../src/main/core.ts'
import { sentences, spellMedicines } from '../src/main/speech.ts'
import { TOOLS, available } from '../src/main/tools.ts'
import { pieces, readOwnWords } from '../src/main/answer.ts'
import { humanise } from '../src/shared/dates.ts'
import type { Category } from '../src/shared/types.ts'

/** Stands in for the model: replies with whatever the test sets. */
let reply: unknown = { tool: 'medicines_now' }, next: unknown[] = []
const ai: Ai = {
  model: 'fake', status: async () => ({ state: 'ready', model: 'fake', vision: true }),
  async json<T>() { const r = next.length ? next.shift() : reply; if (r === 'down') throw new Error('connection refused'); return (Array.isArray(r) ? { lines: r } : r) as T },
  see: async () => readFileSync('tests/photos/05-copied.md', 'utf8'),
}
const dataDir = mkdtempSync(join(tmpdir(), 'medsis-test-'))
let picked: string[] = []
const b = await createBackend({ dataDir, resourcesDir: 'resources', ai, today: () => '2026-12-28', send: () => {}, pickFiles: async () => picked })
await b.api.signUp('Maya', 'tea-shop-2026', 'maya')
const { api } = b
after(() => b.close())
const med = (n: string) => api.overview().medicines.find(m => m.name === n)!
const add = (category: Category, data: Record<string, string>) => api.saveEntry({ category, data })
const alerts = () => api.overview().alerts
const clear = () => api.overview().history.forEach(e => api.deleteEntry(e.id))
const ask = async (q: string) => api.messages(await api.ask(null, q)).at(-1)!

test('reads all ten papers', () => {
  const { docs } = api.overview()
  assert.equal(docs.length, 10)
  assert.ok(docs.every(d => d.date && d.sections.length))
  assert.equal(docs.filter(d => !d.personal).length, 1)
})
test('current medicines: the prescriber outranks the list copied from memory', () => {
  assert.deepEqual(api.overview().medicines.filter(m => m.status === 'current').map(m => [m.name, m.mg, m.how]), [
    ['Atorvastatin', 20, 'once daily, at night'], ['Losartan', 50, 'once daily, morning'], ['Metformin', 1000, 'twice daily, with meals']])
  assert.equal(med('Amlodipine').status, 'stopped')
  assert.equal(med('Azithromycin').status, 'finished')
})
test('finds the one real disagreement, and how it was settled', () => {
  const { disagreements: [d, ...more] } = api.overview()
  assert.equal(more.length, 0)
  assert.match(d.a.text, /500 mg/); assert.match(d.b.text, /1000 mg/); assert.match(d.settled, /not checked against records.*10 November 2026/)
})
test('a disagreement follows its question on the list for the doctor', () => {
  const d = () => api.overview().disagreements[0], card = () => api.overview().cards.find(c => c.key.startsWith('conflict:')), id = d().question!.id
  assert.match(card()!.detail, /on your list for the doctor/)
  api.updateQuestion(id, { done: true }); assert.equal(d().question!.done, true); assert.equal(card(), undefined, 'asked, so no longer a warning'); api.updateQuestion(id, { done: false }); assert.ok(card())
  api.deleteQuestion(id); assert.equal(d().question, null); assert.doesNotMatch(card()!.detail, /on your list/, 'never says it is on a list she took it off')
  api.addQuestion(d().ask, d().title, d().a.ref); assert.equal(d().question!.source, 'you')
})
test('results match the papers', () => {
  const s = (k: string) => api.overview().series.find(x => x.key === k)!
  assert.deepEqual(s('hba1c').points.map(p => p.value), [8.1, 7.2, 6.8])
  assert.deepEqual(s('ldl').points.map(p => p.value), [148, 112, 109])
  assert.deepEqual(s('bp').points.map(p => `${p.value}/${p.value2}`), ['148/92', '142/90', '138/86', '128/80', '126/78'])
  assert.deepEqual(s('weight').points.map(p => p.value), [71, 71, 69, 67])
  assert.match(s('ldl').doctorSays!.text, /still above target/)
})
test('every citation points at the printed line it quotes', () => {
  const { docs } = api.overview(), split = (s: string) => s.toLowerCase().split(/[^a-z0-9.]+/).filter(Boolean)
  let n = 0
  for (const f of b.world().facts) for (const l of f.lines) for (const r of l.refs) if (r.kind === 'paper') {
    const printed = new Set(split(r.lines.map(i => humanise(docs.find(d => d.id === r.docId)!.lines[i].text)).join(' ')))
    const said = split(humanise(r.quote).split('; ').map((c, i) => i ? c.replace(/^[^:]+: /, '') : c).join(' ')).filter(w => !printed.has(w)) // column names are above the row
    assert.deepEqual(said, [], r.quote); n++
  }
  assert.ok(n > 100)
})
test('upcoming: visit, urine test, eyes, vaccines', () => {
  assert.deepEqual(api.overview().upcoming.map(u => [u.id, u.date]), [['visit', '2027-02-09'], ['pneumonia', '2027-02-09'], ['urine', '2027-02-10'], ['eyes', '2027-08-02'], ['vaccine-Influenza (seasonal)', '2027-09-01']])
})
test('strips', () => {
  const v = (s: string) => api.checkStrip(s).verdict
  assert.equal(v('Amlodipine 5 mg'), 'stopped'); assert.equal(v('amlodipin 5mg'), 'stopped')
  assert.equal(v('Metformin 500 mg'), 'old-dose'); assert.equal(v('METFORMIN 1000 MG'), 'current')
  assert.equal(v('atorvastatin 10'), 'old-dose'); assert.equal(v('Atorvastatin 20mg'), 'current'); assert.equal(v('Atorvastatin 40 mg'), 'old-dose')
  assert.equal(v('Azithromycin 500'), 'finished'); assert.equal(v('Losartan'), 'unknown'); assert.equal(v('Glycomet'), 'unknown')
  assert.match(api.checkStrip('Augmentin 625').body, /penicillin/); assert.equal(v('Valsartan 50 mg'), 'unknown')
})
test('history is saved, changed, removed, and compared with the papers', () => {
  add('medicine', { what: 'Amlodipine', taking: 'Yes' }); assert.equal(alerts()[0].level, 'urgent')
  const e = api.overview().history[0]
  api.saveEntry({ id: e.id, category: 'medicine', data: { what: 'Amlodipine', taking: 'No' } }); assert.equal(alerts().length, 0)
  clear(); assert.equal(api.overview().history.length, 0)
  const cases: [Category, Record<string, string>, RegExp | null][] = [
    ['medicine', { what: 'Metformin', dose: '500 mg', often: 'Twice a day', taking: 'Yes' }, /doesn't match/], ['medicine', { what: 'Metformin', dose: '1000 mg', often: 'twice a day', taking: 'Yes' }, null],
    ['medicine', { what: 'Metformin', dose: '1000 mg', often: 'once a day', taking: 'Yes' }, /doesn't match/], ['medicine', { what: 'Losartan', taking: 'No' }, /no longer take/], ['medicine', { what: 'Karela juice', taking: 'Yes' }, /not in your papers/],
    ['medicine', { what: 'Amoxicillin', taking: 'Yes' }, /penicillin allergy/], ['allergy', { what: 'None' }, /list an allergy to penicillin/], ['allergy', { what: 'Penicillin' }, null], ['allergy', { what: 'Peanuts' }, /not in your papers/],
    ['symptom', { what: 'Calves aching', when: 'last week' }, /your papers say to report this/], ['symptom', { what: 'Chest pain' }, /Get help/], ['symptom', { what: 'Chest pain', ongoing: 'No' }, null], ['symptom', { what: 'Itchy scalp' }, /New for your doctor/],
    ['habit', { what: 'I smoke 5 cigarettes a day' }, /different from your papers/], ['habit', { what: 'No smoking' }, null], ['habit', { what: 'Tea without sugar' }, null], ['habit', { what: 'Six cups of sweet tea' }, /different/],
    ['illness', { what: 'Asthma', when: '1990' }, /not in your papers/], ['illness', { what: 'Type 2 diabetes' }, null], ['family', { who: 'Mother', what: 'Diabetes' }, null], ['family', { who: 'Father', what: 'Heart attack' }, /not in your papers/],
    ['reading', { kind: 'Blood pressure', value: '170/100' }, /higher than any/], ['reading', { kind: 'Blood pressure', value: '124/78' }, null],
  ]
  for (const [c, d, want] of cases) { add(c, d); const got = alerts().map(a => a.title).join('; '); if (want) assert.match(got, want, JSON.stringify(d)); else assert.equal(got, '', JSON.stringify(d)); clear() }
})
test('bad input is refused', () => {
  assert.throws(() => add('reading', { kind: 'Blood pressure', value: 'high' })); assert.throws(() => add('symptom', { what: '   ' })); assert.throws(() => add('nonsense' as Category, { what: 'x' })); assert.throws(() => api.pdf('../../etc/passwd'))
})
test('questions follow the history, but keep her edits and removals', () => {
  add('symptom', { what: 'Itchy scalp' })
  const q = api.overview().questions.find(x => /itchy scalp/.test(x.text))!
  assert.ok(q); assert.equal(api.overview().questions[0].id, q.id)
  api.updateQuestion(q.id, { answer: 'Use a mild shampoo' }); clear()
  assert.ok(api.overview().questions.some(x => x.id === q.id), 'an answered question stays')
  const p = api.overview().questions.find(x => /pneumonia/.test(x.text))!
  api.deleteQuestion(p.id); assert.ok(!api.overview().questions.some(x => /pneumonia/.test(x.text)), 'a removed suggestion stays removed')
})
test('danger signs answer at once, by rule, and are written down', async () => {
  for (const q of ['I have chest pain', "I can't breathe properly", 'my face is swollen', 'I suddenly lost vision in one eye', 'I am shaking and sweating', 'my fever came back', 'my chest hurts', 'there is a tightness in my chest', 'it is hard to breathe', 'I cannot catch my breath', 'my lips are swelling', 'swelling on my face', 'I have a rash all over', 'my vision has gone', 'I see flashes of light', 'my sugar is too low']) assert.equal((await ask(q)).kind, 'urgent', q)
  for (const q of ['No fever today, is that good?', 'Why did I have chest pain in July?', 'I am confused about my tablets', 'What was the chest infection?', 'Is my sight ok?', 'When can I see the doctor?', 'What does my heart medicine do?', 'Was my sugar low in May?']) assert.notEqual((await ask(q)).kind, 'urgent', q)
  assert.equal(api.overview().history.length, 7, 'each trouble once, however often she says it'); clear()
})
test('every tool answers only with lines from the record, whatever the model picks', async () => {
  add('allergy', { what: 'Eggs' })
  const known = new Set(b.world().facts.flatMap(f => f.lines.map(l => l.text)))
  let n = 0
  for (const t of available(b.world())) if (!['check_strip', 'how_i_feel'].includes(t.name) && TOOLS[t.name].fits?.('Why did it change, is it still ok and what was it before?', b.world()) !== false) for (const item of t.items ?? [undefined]) for (const q of ['Why did it change, is it still ok and what was it before?', 'metformin']) {
    next = [{ tool: t.name, item }, t.name === 'search_papers' ? [2, 5, 1] : { category: 'symptom', what: 'made up words', detail: 'also made up', when: '' }]
    const m = await ask(q); n++
    for (const l of m.lines ?? []) assert.ok(known.has(l.text), `${t.name}: ${l.text}`)
    assert.doesNotMatch(JSON.stringify(m), /made up/); next = []
  }
  assert.ok(n > 30); assert.equal(api.overview().history.length, 1, 'nothing is stored without a yes'); clear()
})
test('a broken or invented tool call falls back to search, and says so', async () => {
  for (const bad of [{ tool: 'prescribe', item: 'Aspirin' }, { tool: 'about_medicine', item: 'Aspirin' }, { text: 'You can stop taking metformin' }, 'down']) { reply = bad; const m = await ask('my next appointment'); assert.equal(m.kind, 'matched'); assert.match(m.lines![0].text, /9 February 2027/) }
})
test('rules decide which tools are offered', () => {
  const offered = (q: string) => available(b.world(), q).map(t => t.name)
  assert.ok(!offered('What happened in hospital?').includes('papers_disagree')); assert.ok(offered('do my papers disagree').includes('papers_disagree'))
  assert.ok(!offered('What did my mother have?').includes('save_to_history')); assert.ok(offered('my mother had diabetes').includes('save_to_history'))
  assert.ok(!offered('Can I take ibuprofen?').includes('medicines_now'))
})
test('common questions never wait for the AI', async () => {
  reply = 'down'
  for (const [q, want] of [['What is my blood type?', /papers don't say/], ['How much metformin should I take?', /1000 mg/], ['When is my next appointment?', /9 February 2027/], ['Is my sugar getting better?', /6\.8/], ['Why was amlodipine stopped?', /swelling/i], ['What does HbA1c mean?', /three months|average/i], ['Did I get the pneumonia vaccine?', /not/i], ['What happened when I was in hospital?', /infection/i], ['Do I have cancer?', /papers don't say/], ['What am I allergic to?', /penicillin/i]] as const) { const m = await ask(q), t = performance.now(); assert.notEqual(m.kind, 'matched', q); assert.match([m.text, ...(m.lines ?? []).map(l => l.text)].join(' '), want, q); assert.ok(performance.now() - t < 500) }
  reply = [1]
})
test('a stalled AI does not leave her waiting', async () => {
  const real = globalThis.fetch
  globalThis.fetch = ((_u: string, i: RequestInit) => new Promise((_, no) => i.signal!.addEventListener('abort', () => no(i.signal!.reason)))) as typeof fetch
  try { await assert.rejects(createAi('qwen3.5:2b', 50).json([], {}, new AbortController().signal), /timeout/i) } finally { globalThis.fetch = real }
})
test('the AI is loaded afresh once its engine has kept many prompts, but never while she waits', async () => {
  const real = globalThis.fetch, seen: string[] = [], wait = (ms: number) => new Promise(r => setTimeout(r, ms))
  globalThis.fetch = (async (_u: string, i: RequestInit) => { const b = JSON.parse(String(i.body)); seen.push(b.keep_alive === 0 ? 'rest' : b.prompt ? 'ask' : 'warm'); return new Response('{"response":"{}"}') }) as typeof fetch
  try {
    const ai = createAi('qwen3.5:2b', 1000, 30), ask = () => ai.json([], {}, new AbortController().signal)
    for (let n = 0; n < 11; n++) await ask()
    await wait(80); assert.ok(!seen.includes('rest'), 'too early')
    await ask(); await ask(); assert.ok(!seen.includes('rest'), 'not between two steps of an answer')
    await wait(80); assert.deepEqual(seen.slice(-2), ['rest', 'warm'])
    await ask(); await wait(80); assert.equal(seen.at(-1), 'ask', 'the count starts again')
    await ai.see('', new Uint8Array(), new AbortController().signal); await wait(80); assert.equal(seen.at(-1), 'warm', 'after a photo, back to the small size')
  } finally { globalThis.fetch = real }
})
test('if she names a medicine, her word beats the model', async () => {
  reply = { tool: 'about_medicine', item: 'Losartan' }; assert.match((await ask('how much metformin')).lines![0].text, /^Your metformin now is 1000 mg/)
})
test('an old dose never appears without the current one', async () => {
  reply = { tool: 'about_medicine', item: 'Metformin' }
  for (const q of ['What was my metformin before?', 'why does the hospital say metformin 500', 'is metformin 500 mg right']) { const t = (await ask(q)).lines!.map(l => l.text); assert.match(t[0], /now is 1000 mg/); assert.ok(t.some(x => /500 mg/.test(x)), q) }
})
test('off-topic questions get no medical line and are not offered to the doctor', async () => {
  reply = { tool: 'not_health' }; const m = await ask('tell me how to cut onions'); assert.equal(m.kind, 'unknown'); assert.equal(m.lines, undefined); assert.equal(m.ask, undefined)
})
test('the assistant stores, changes and removes only after a yes', async () => {
  const say = async (q: string, ...replies: unknown[]) => { next = replies; const m = await ask(q); assert.equal(m.kind, 'action', q); return m }
  const hist = () => api.overview().history.map(e => e.data)
  let m = await say('I drink tulsi tea every evening', { category: 'medicine', what: 'tulsi tea', detail: 'every evening', when: '' })
  api.confirm(m.id, false); assert.equal(hist().length, 0); assert.throws(() => api.confirm(m.id, true), /already answered/)
  m = await say('I drink tulsi tea every evening', { category: 'medicine', what: 'tulsi tea', detail: 'every evening', when: '' })
  api.confirm(m.id, true); assert.deepEqual(hist(), [{ what: 'Tulsi tea', often: 'every evening', taking: 'Yes' }])
  const item = available(b.world()).find(t => t.name === 'change_history')!.items![0]
  m = await say('I drink tulsi tea twice a day now', { tool: 'change_history', item }); api.confirm(m.id, true); assert.equal(hist()[0].often, 'twice a day')
  const item2 = available(b.world()).find(t => t.name === 'remove_history')!.items![0]
  m = await say('I no longer drink tulsi tea', { tool: 'remove_history', item: item2 }); assert.equal(m.action!.do, 'change'); api.confirm(m.id, true); assert.equal(hist()[0].taking, 'No')
  m = await say('delete the tulsi tea', { tool: 'remove_history', item: available(b.world()).find(t => t.name === 'remove_history')!.items![0] }); api.confirm(m.id, true); assert.equal(hist().length, 0)
  m = await say('remind me to ask the doctor about my knee', { tool: 'add_question' }); api.confirm(m.id, true); assert.ok(api.overview().questions.some(q => q.text === 'My knee'))
})
test('a photographed paper gives the same record as its PDF, and nothing is kept unchecked', async () => {
  const { docs } = api.overview(), swap = (date: string, f: string) => docs.map(d => d.date === date && /visit|discharge/i.test(d.title) ? readPhotoText(tidy(readFileSync(f, 'utf8')), d.id, 'photo.jpg') : d)
  const flat = (r: ReturnType<typeof buildRecord>) => JSON.stringify([r.medicines.map(m => [m.name, m.status, m.mg, m.how, m.since, m.events.map(e => [e.date, e.action, e.mg])]), r.series.map(s => [s.key, s.unit, s.points.map(p => [p.date, p.value, p.value2])]), r.disagreements.map(d => d.settled), r.allergies.map(a => a.name)])
  for (const [date, f] of [['2026-05-12', 'tests/photos/05-copied.md'], ['2026-07-19', 'tests/photos/07-copied.md'], ['2026-11-10', 'tests/photos/10-copied.md']]) assert.equal(flat(buildRecord(swap(date, f))), flat(buildRecord(docs)))
  const jpg = new Uint8Array(readFileSync('tests/photos/05.jpg')), copied = await api.readPhoto(jpg)
  assert.equal(api.overview().docs.length, 10); await assert.rejects(async () => api.savePhoto(copied), /already have this paper/)
  api.removePaper(docs.find(d => d.date === '2026-05-12' && /visit/i.test(d.title))!.id); api.savePhoto(copied); assert.equal(api.overview().docs.length, 10); assert.equal(med('Metformin').mg, 1000); assert.equal(med('Amlodipine').status, 'stopped')
  const d = api.overview().docs.find(x => x.photo)!; assert.equal(d.title, 'Outpatient visit note'); assert.deepEqual(api.pdf(d.id), jpg); api.removePaper(d.id)
  picked = ['resources/documents/05_visit_note_2026-05-12.pdf']; await api.addPapers(); assert.equal(api.overview().docs.length, 10)
  await assert.rejects(async () => api.savePhoto('x'), /Read a photo first/); await assert.rejects(api.readPhoto(new Uint8Array(100)))
})
test('a photo keeps its real title however the model marks it', () => {
  for (const head of ['# Sample Valley Hospital\nDischarge summary\n\nDate: 2026-07-19', '# Sample Valley Hospital\n## Discharge summary\nDate: 2026-07-19', '# Discharge summary\nDate: 2026-07-19']) { const d = readPhotoText(head + '\nPatient: Maya\n\n## Diagnosis\nChest infection.', 'x', 'x.jpg'); assert.equal(d.title, 'Discharge summary', head); assert.equal(d.date, '2026-07-19'); assert.equal(d.sections[0].title, 'Diagnosis') }
})
test('reads aloud as a person would, and never changes a dose', () => {
  const say = (t: string) => sentences([t]).join(' | ')
  assert.equal(say('Your metformin now is 1000 mg twice daily, with meals. Dr. A. Sample set this dose on 12 May 2026.'), 'Your metformin now is 1000 milligrams twice daily, with meals. | Doctor Sample set this dose on the twelfth of May, twenty twenty-six.')
  assert.equal(say('Blood pressure: 138/86 mmHg on 10 November, and 105/78 mmHg.'), 'Blood pressure: one thirty-eight over eighty-six on the tenth of November, and one oh five over seventy-eight.')
  assert.equal(say('HbA1c 6.8% and LDL 109 mg/dL.'), 'H B A one C 6.8 percent and L D L 109.'); assert.equal(say('Walk, every day at 18:05.'), 'Walk, every day at 6 oh five P M.'); assert.equal(say('You are allergic to penicillin (skin rash).'), 'You are allergic to penicillin, skin rash.')
  // Every dose in every line she can be shown is still there when spoken.
  for (const l of b.world().facts.flatMap(f => f.lines)) for (const m of l.text.matchAll(/(\d+(?:\.\d+)?) ?mg\b(?!\/)/g)) assert.ok(sentences([l.text]).join(' ').includes(`${m[1]} milligrams`), l.text)
})
test('puts the names of her medicines right in what it heard, and nothing else', () => {
  const core = loadCore('resources/core.wasm'), names = [...b.world().record.medicines.map(m => m.name), 'Penicillin'], put = (t: string) => spellMedicines(core, t, names)
  assert.equal(put('I took my Metformin and my loss artin this morning'), 'I took my Metformin and my losartan this morning')
  assert.equal(put('take ibuprofen with amylidipine?'), 'take ibuprofen with amlodipine?')
  assert.equal(put('stop taking out orvestatin'), 'stop taking out orvestatin', 'too far off to be sure, so she sees it as it was heard')
  assert.equal(spellMedicines(core, 'omeprazole and prednisone', ['Esomeprazole', 'Prednisolone']), 'omeprazole and prednisone')
  // Other real medicines, and ordinary words, stay as she said them.
  for (const t of ['I take rosuvastatin and simvastatin', 'valsartan or telmisartan', 'azathioprine', 'gliclazide and glimepiride', 'amoxicillin and ampicillin', 'nifedipine felodipine', 'I have chest pain and I feel dizzy', 'My daughter will take me to the clinic on Tuesday', 'My blood pressure was 138 over 86', 'Losing weight at last and starting again', 'when is my next appointment with the doctor at the hospital', 'I started having a headache in the morning after breakfast', 'penicillin']) assert.equal(put(t), t)
})
test('works without the AI', async () => {
  reply = 'down'; const x = await api.explain(api.overview().docs.at(-1)!.id); assert.ok(x.asks.some(l => /20 mg/.test(l.text))); reply = [1]
})
test('explanations always carry the essentials', async () => {
  const { docs } = api.overview(), x = async (re: RegExp, date: string) => api.explain(docs.find(d => re.test(d.title) && d.date === date)!.id)
  const may = await x(/visit/i, '2026-05-12'); assert.ok(may.asks.some(l => /Amlodipine: Stopped/.test(l.text))); assert.match(may.changed.join(), /Atorvastatin is now 20 mg/)
  assert.ok((await x(/eye/i, '2026-08-02')).found.some(l => /No signs of diabetic eye disease/.test(l.text)))
  assert.match((await x(/discharge/i, '2026-07-19')).changed.join(), /Metformin is now 1000 mg/)
})
test('her own words: relatives are never recorded as her, and nothing is invented or lost', async () => {
  const words = (r: object, t: string) => { reply = { detail: '', when: '', ...r }; return readOwnWords(ai, t, new AbortController().signal) }
  assert.deepEqual(await words({ category: 'illness', what: 'Heart attack' }, 'my father had a heart attack'), [{ category: 'family', data: { who: 'Father', what: 'heart attack' } }])
  assert.deepEqual(await words({ category: 'medicine', what: 'Warfarin', detail: '5 mg' }, 'I drink karela juice'), [{ category: 'medicine', data: { what: 'I drink karela juice', taking: 'Yes' } }])
  assert.deepEqual(pieces('my father had a heart attack, my calves have been aching since last week and I sleep badly. eggs make me itch'), ['my father had a heart attack', 'my calves have been aching since last week', 'I sleep badly', 'eggs make me itch'])
  assert.deepEqual(pieces('my mother and my sister have thyroid problems. I am allergic to eggs, they make me itch'), ['my mother and my sister have thyroid problems', 'I am allergic to eggs, they make me itch'])
  reply = [1]
})
test('the model can only give line numbers, and never runs in the cloud', async () => {
  reply = { answer: 'Sure! 1 and 2' }; await assert.rejects(chooseLines(ai, [], 5, 3, new AbortController().signal)); assert.ok(Object.keys(TOOLS).length > 10); reply = [1]
  assert.throws(() => createAi('minimax-m3:cloud'))
})
test('adding papers: duplicates and non-PDFs are refused politely', async () => {
  const bad = join(dataDir, 'notes.pdf'); writeFileSync(bad, 'not a pdf'); const copy = join(dataDir, 'copy.pdf'); cpSync('resources/documents/01_visit_note_2026-02-10.pdf', copy)
  picked = [bad, copy]; const r = await api.addPapers(); assert.equal(r.added, 0); assert.equal(r.problems.length, 2); assert.equal(api.overview().docs.length, 10)
})
