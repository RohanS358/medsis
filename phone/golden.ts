/** Writes down what the laptop's rules make of the sample papers. The phone's rules must give exactly the same.
 *  Run after changing a rule on the laptop: node phone/golden.ts */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { readAdvice } from '../src/main/advice.ts'
import qrcode from 'qrcode-generator'
import { readPaper, together } from '../src/main/pdf.ts'
import { readPhotoText } from '../src/main/photo.ts'
import { buildRecord } from '../src/main/record.ts'
import { DEFAULTS, slots } from '../src/main/reminders.ts'
import { goalsFor } from '../src/main/game.ts'
import { suggest } from '../src/main/history.ts'
import { datesIn } from '../src/shared/dates.ts'
import { translator } from '../src/shared/nepali.ts'
import { mark, summary } from '../src/shared/summary.ts'
import type { Doc, Overview } from '../src/shared/types.ts'

const root = join(import.meta.dirname, '..'), out = join(import.meta.dirname, 'rules/src/test/resources/golden'), today = '2026-12-29'
mkdirSync(out, { recursive: true })
const sorted = (v: any): any => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => [k, sorted(v[k])])) : v
const write = (name: string, v: unknown) => writeFileSync(join(out, name + '.json'), JSON.stringify(sorted(v), null, 1) + '\n')

for (const [who, dir] of [['maya', 'resources/documents'], ['hari', 'tests/papers'], ...['aarav_child_asthma', 'bikram_heart_kidney', 'kamala_breast_cancer', 'sita_pregnancy', 'tenzin_tb_remote'].map(p => [p.split('_')[0], 'tests/people/' + p])] as const) {
  const read: Doc[] = []
  for (const f of readdirSync(join(root, dir)).filter(f => f.endsWith('.pdf') && !f.includes('scanned')).sort()) { const b = readFileSync(join(root, dir, f)); read.push(await readPaper(new Uint8Array(b), createHash('sha256').update(b).digest('hex').slice(0, 12), f)) }
  const docs = together(read), r = buildRecord(docs, today), advice = readAdvice(r, docs, today, new Map())
  write(`${who}.docs`, docs); write(`${who}.record`, r); write(`${who}.advice`, advice); write(`${who}.slots`, slots(r, DEFAULTS))
  write(`${who}.goals`, goalsFor(r, advice, docs, slots(r, DEFAULTS).slots).map(({ icon: _, ...g }) => g))
  const o = { today, docs, medicines: r.medicines, disagreements: [], series: r.series, upcoming: r.upcoming, history: [], alerts: [], suggestions: suggest([], r, docs), questions: [], advice, episodes: [], contacts: [] } as unknown as Overview
  write(`${who}.spots`, summary(o).spots.map(s => ({ ...s, mark: s.series ? mark(s.series) : null })))
}
// Photos of papers, as copied and checked.
const copied = ['05', '07', '10'].map(n => readFileSync(join(root, `tests/photos/${n}-copied.md`), 'utf8')).concat(
  "# Marigold Women's Clinic\nSita Example, 28 F 27/2/2026\n## RX\n1. Tab. Levothyroxine 50 mcg OD empty stomach\n2. Tab. Ferrous sulphate 200 mg BD\nTSH again in 4 weeks\nP. Pretend",
  '# Test report\nTenzin Example\nDate: 06 May 2026\n\n| Test | Result | |\n| ALT | 246 | |\n| | (liver) | |\n- Phoned at 14:10\n\n\n## Allergies\nLatex (itching and rash)\nPlease keep this card')
write('photos', copied.map((text, i) => ({ text, doc: readPhotoText(text, `p${i}`, `p${i}.jpg`) })))
// The QR code of an invitation, as the laptop draws it. The phone must be able to read it.
const drawn = qrcode(0, 'M'); drawn.addData('medsis://join/ABCD-EFGH-JKMN-PQRS-TVWX-YZ23-4567-8923'); drawn.make()
write('qr', Array.from({ length: drawn.getModuleCount() }, (_, y) => Array.from({ length: drawn.getModuleCount() }, (_, x) => drawn.isDark(y, x) ? '#' : ' ').join('')))
const texts = ['14/03/2026', '03/14/2026', '14 Mar 2026', 'March 14, 2026', '2026-03-14', '5/6/26', '31/02/2026', 'on 12.11.2026 and 1-2-2027', '14th of March 2026', 'BP 142/90', '12/11']
write('dates', texts.map(text => ({ text, found: datesIn(text) })))

// ---------- what follows from things typed: the real backend, with made-up entries ----------
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createBackend } from '../src/main/backend.ts'
import type { Ai } from '../src/main/ai.ts'
import { dark, tooMany } from '../src/main/harm.ts'
import { judgeStrip, symptomsIn } from '../src/main/history.ts'
import { loadCore } from '../src/main/core.ts'
import { story } from '../src/shared/episodes.ts'
import { dayItems } from '../src/shared/days.ts'
import { KINDS, painSentence, PARTS } from '../src/shared/places.ts'
import type { Category, Episode } from '../src/shared/types.ts'

const E = (category: Category, data: Record<string, string>) => ({ category, data })
const typed = [
  E('medicine', { what: 'Amoxicillin' }), E('medicine', { what: 'Amlodipine', taking: 'Yes' }), E('medicine', { what: 'Tulsi tea', often: 'Every day', dose: '1 cup' }), E('medicine', { what: 'metfornin', dose: '500 mg', often: 'Twice a day' }), E('medicine', { what: 'Azithromycin' }), E('medicine', { what: 'Losartan', taking: 'No' }), E('medicine', { what: 'Atorvastatin', often: 'twice' }),
  E('allergy', { what: 'none' }), E('allergy', { what: 'Peanuts', reaction: 'Rash' }), E('symptom', { what: 'Chest pain', when: 'yesterday' }), E('symptom', { what: 'Muscle ache', when: 'last week', strength: 'Mild' }), E('symptom', { what: 'Itchy nose' }), E('symptom', { what: 'Dizziness', ongoing: 'No' }), E('symptom', { what: 'Fainted' }),
  E('habit', { what: 'Smoking', note: 'two a day' }), E('habit', { what: 'Tea with sugar' }), E('habit', { what: 'Stopped smoking' }), E('illness', { what: 'Jaundice', when: '1998' }), E('illness', { what: 'Diabetes' }), E('family', { who: 'Brother', what: 'Stroke' }), E('family', { who: 'Mother', what: 'Type 2 diabetes' }),
  E('reading', { kind: 'Blood pressure', value: '172/98', when: '2026-12-20' }), E('reading', { kind: 'Blood pressure', value: '120/76', when: '2026-12-22', note: 'after a walk' }), E('reading', { kind: 'Weight', value: '66.5', when: '2026-12-21' }),
  ...[['Blood sugar', '45'], ['Blood sugar', '65'], ['Blood sugar', '110'], ['Blood sugar', '200'], ['Blood sugar', '450'], ['Blood sugar', '2.5'], ['Blood sugar', '25'], ['Blood sugar', '25', 'mmol/L'], ['Blood sugar', '7.2'], ['Blood pressure', '80/50'], ['Blood pressure', '112/58'], ['Blood pressure', '118/74'], ['Blood pressure', '210/125']].map(([kind, value, note]) => E('reading', { kind, value, when: today, ...(note ? { note } : {}) })),
  E('symptom', { what: 'I took 3 losartan tablets' }),
]
/** Too many tablets, not wanting to live, and what only sounds like it. */
const harm = `I took all the tablets in the strip|I took my tablets twice|I swallowed the whole box|I took two metformin by mistake|I forgot I had already taken it and took it again|I took 3 losartan tablets|I took two metformin instead of one|I took too many|I took more than the doctor said|I missed one yesterday so I took two tablets today|I took an extra losartan|I took one losartan at 8 and another at 9|I took the whole week's tablets|I took my tablets a second time|I swallowed the strip
I took my tablets|I took all my tablets today|I took both my morning tablets|I take metformin twice a day|I took a photo of the whole strip|I took my tablets and walked twice around the house|I had a full bottle of water with my tablets|I didn't take too many tablets|I had double vision after my tablets|I took losartan 50 mg|my pressure was 150/90, I took it twice|I had my second dose of the covid vaccine|I took my tablets and another cup of tea|I took my tablets on time
I feel like ending it all|I can't go on|they would be better off without me|I don't want to wake up|no point in living|I wish I had never been born|I am tired of living|I can't take it any more|I want to disappear|bachna man chaina|malai marna man lagyo|मलाई मर्न मन लाग्छ|मरे हुन्थ्यो
I am dying for tea|my phone died|my father died|I want to end my walk|this headache is killing me|I don't want to wake up early|I can't go on holiday|I can't take it any more, the tablet hurts my stomach|I am tired of living alone|I want to know why my phone is dead`.split(/[|\n]/)
const quiet = { model: 'none', status: async () => ({ state: 'no-ollama', model: 'none', vision: false, voice: false }), json: async () => { throw new Error('no AI') } } as unknown as Ai
const dir = mkdtempSync(join(tmpdir(), 'medsis-golden-'))
const x = await createBackend({ dataDir: dir, resourcesDir: join(root, 'resources'), ai: quiet, today: () => today, now: () => today + 'T10:00', send: () => {}, notify: () => {} })
await x.api.signUp('Maya', 'only-for-this', 'maya')
for (const e of typed) x.api.saveEntry(e)
const o2 = x.api.overview(), steady = (e: any) => ({ ...e, createdAt: today + 'T00:00:00.000Z', updatedAt: today + 'T00:00:00.000Z' })
const episodes: Episode[] = [
  { id: 1, entryId: 10, what: 'Chest pain', urgent: true, at: '2026-12-28T09:10', said: 'I have a pressing pain in my chest', since: '', answers: { help: 'called', since: 'just now', strength: 'mild', length: 'skip', doing: 'walking or working', before: 'first time' }, checks: [{ at: '2026-12-28T09:20', answer: 'still' }, { at: '2026-12-28T09:40', answer: 'gone' }], checkAt: null, over: '2026-12-28T09:40' },
  { id: 2, entryId: null, what: 'Dizziness', urgent: false, at: '2026-12-24T18:00', said: 'I feel dizzy', since: 'yesterday', answers: { stop: 'yes' }, checks: [{ at: '2026-12-25T10:00', answer: 'worse' }], checkAt: '2026-12-26T10:00', over: null },
  { id: 3, entryId: null, what: 'Dizziness', urgent: false, at: '2026-12-26T08:00', said: 'I feel dizzy', since: '', answers: {}, checks: [], checkAt: null, over: null },
  { id: 4, entryId: null, what: 'Left knee pain', urgent: false, at: '2026-12-01T08:00', said: 'I have a burning pain in my left knee', since: '', answers: { mistake: 'yes' }, checks: [], checkAt: null, over: '2026-12-01T08:01' },
]
const full: Overview = { ...o2, history: o2.history.map(steady), episodes: episodes.map(e => ({ ...e, next: null, told: [], times: 1 })), questions: [], reminders: { ...o2.reminders, own: [{ id: 1, text: 'Call the clinic', date: '2027-01-05', time: '10:00' }] } }
const strips = ['Amlodipine 5 mg', 'Metformin 500mg', 'METFORMIN 1000 mg', 'Metformin', 'Atorvastatin 10 mg', 'Atorvastatn 20 mg', 'Augmentin 625', 'Azithromycin 500 mg', 'Losartan 25 mg', 'Crocin', 'Losar']
const watches = x.world().record.watches, passages = o2.docs.flatMap(d => d.sections.flatMap(s => s.passages)), core = loadCore(join(root, 'resources/core.wasm'))
const said = [...PARTS.flatMap(p => KINDS.flatMap(k => ['', 'left '].map(side => painSentence(side + p, k.id)))), 'I have chest pain', 'I have trouble breathing', 'I feel dizzy', 'I feel very tired', 'I have a fever', 'I have an upset stomach', 'My legs are aching', 'My feet are swollen', 'No fever today', 'I fell and can\'t get up', 'my left calf hurts', 'I took too many tablets', 'I fainted', 'can not sleep', 'सास फेर्न गाह्रो छ', 'nothing at all']
write('harm', harm.map(text => ({ text, many: tooMany(text), dark: dark(text) })))
write('typed', {
  entries: full.history, alerts: o2.alerts.map(({ say: _, ...a }) => a), suggestions: o2.suggestions, episodes, stories: episodes.map(story),
  questions: o2.questions.filter(q => q.key).map(q => ({ key: q.key, text: q.text, why: q.why })).sort((a, b) => a.key! < b.key! ? -1 : 1),
  strips: strips.map(s => { const j = judgeStrip(core, s, x.world().record); return { ...j, refs: j.refs } }), signs: said.map(text => ({ text, found: symptomsIn(text, watches, passages).map(s => ({ name: s.name, urgent: s.urgent, advice: s.watch?.text ?? '' })) })),
})
const s2 = summary(full), F = (f: any) => ({ text: f.text, more: f.more ?? '', refs: f.refs, own: !!f.own, urgent: !!f.urgent })
write('report', {
  about: s2.about, papers: s2.papers, saidBy: s2.assessment!.by, said: s2.assessment!.facts.map(F), allergies: s2.allergies.map(F), attention: s2.attention.map(F), conditions: s2.conditions.map(F), takes: s2.medicines.filter(m => !m.past).map(F), past: s2.medicines.filter(m => m.past).map(F),
  remedies: s2.remedies.map(F), checks: s2.checks.map(F), family: s2.family.map(F), habits: s2.habits.map(F), home: s2.home.map(F), advice: s2.advice.map(a => ({ ...F(a), job: a.job ?? '', done: !!a.done })),
  days: Object.fromEntries([...dayItems(full)].map(([d, l]) => [d, l.map(i => ({ kind: i.kind, title: i.title, more: i.more, refs: i.refs }))])),
})
for (const all of [true, false]) { x.api.saveContact({ name: all ? 'Asha' : 'Ram', relation: 'Daughter', phone: '1', shares: { warnings: all, medicines: all, reminders: true, results: all, visits: true, history: all } }) }
x.api.setReminders({ ...o2.reminders.settings, tablets: true }); x.api.tookDose('morning', true)
write('updates', x.api.overview().contacts.map(c => ({ shares: c.shares, update: x.api.previewUpdate(c.id) })))
await x.close(); rmSync(dir, { recursive: true, force: true })

// ---------- sealed by the laptop, to be opened on the phone ----------
import { sealItem, wrapKey } from '../src/main/online.ts'
import { addressee, sealUpdate } from '../src/main/family.ts'
if (!process.argv.includes('--keep-seals')) {
  const key = '00112233445566778899aabbccddeeff'.repeat(2), code = 'ABCD-EFGH-JKMN-PQRS', invite = 'ABCDEFGHJKMNPQRSTVWXYZ2345678923'
  write('seals', { key, code, invite, wrapped: await wrapKey(key, code, { name: 'Maya', role: 'maya' }), item: sealItem(key, { tbl: 'care', key: '["feel:2026-12-29"]', row: { key: 'feel:2026-12-29', answer: 'good', at: '2026-12-29T10:00' } }), addressee: addressee(invite), update: sealUpdate({ hello: 'Asha' }, invite).toString('base64'), seen: sealUpdate({ version: 'abc' }, invite, 'seen').toString('base64') })
}

// The same sentence must come out the same on both: every phrase, with something in each of its holes, and a few whole answers.
const phrases = JSON.parse(readFileSync(join(root, 'resources/nepali/phrases.json'), 'utf8')) as { [en: string]: string }, inNepali = translator(phrases)
const fill = (s: string) => s.replace(/\{([ndqx])\d?\}/g, (_, k) => ({ n: '12.5', d: '8 November 2026', q: 'Dr. A. Sample', x: 'blood pressure' })[k as 'n']!)
write('nepali', [...Object.keys(phrases).map(fill), 'Your Metformin now is 1000 mg twice daily with meals. Dr. A. Sample set this dose on 8 November 2026.', 'You have 3 medicines to take now: Metformin 1000 mg twice daily with meals, Losartan 50 mg once daily in the morning and Atorvastatin 20 mg once daily at night.', 'These are no longer on your list: Amlodipine (stopped May 2026) and Azithromycin (short course, finished July 2026).', 'The note says "Do not take. Ever."', 'Take half of it. Not yet', ' Tablets at 8:00 am, 1:30 pm and 9:00 pm ', '10 Feb', 'Price $5 \\ each'].map(en => ({ en, ne: inNepali(en) })))
