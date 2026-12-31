import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import type { Ai } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'
import { ago, fromToday } from '../src/shared/dates.ts'
import { against, mark, moved, summary, who } from '../src/shared/summary.ts'
import type { Series } from '../src/shared/types.ts'
import { keychain } from './app.ts'

const ai = { model: 'fake', status: async () => ({ state: 'no-model', model: 'fake', vision: false, voice: false }), json: async () => { throw new Error('no AI') } } as unknown as Ai
const open = async (role: string) => { const b = await createBackend({ keychain, dataDir: mkdtempSync(join(tmpdir(), 'medsis-summary-')), resourcesDir: 'resources', ai, today: () => '2026-12-29', now: () => '2026-12-29T10:30', send: () => {}, port: 1 }); await b.call('signUp', ['Maya', 'tea-shop-2026', role]); return b }

test('the summary holds what a doctor asks first, each with its source', async () => {
  const b = await open('maya')
  await b.call('saveEntry', [{ category: 'reading', data: { kind: 'Blood pressure', value: '172/98', when: '2026-12-28' } }]); await b.call('saveEntry', [{ category: 'allergy', data: { what: 'Shrimp', reaction: 'Swelling' } }])
  const s = summary(b.api.overview()), text = (x: { text: string; more?: string }[]) => x.map(f => `${f.text} ${f.more ?? ''}`).join('\n')
  assert.deepEqual(s.about, ['52 years', 'Female', 'Patient no. SV-0001'])
  assert.deepEqual(s.allergies.map(a => [a.text, !!a.own]), [['Penicillin (skin rash)', false], ['Shrimp (swelling)', true]])
  assert.match(text(s.conditions), /Type 2 diabetes[\s\S]*High blood pressure/)
  assert.deepEqual(s.medicines.map(m => [m.text.split(' ')[0], m.past]), [['Atorvastatin', false], ['Losartan', false], ['Metformin', false], ['Amlodipine', true], ['Azithromycin', true]])
  assert.match(text(s.medicines), /Metformin 1000 mg, twice daily, with meals raised from 500 mg 7 months ago/); assert.match(text(s.medicines), /Amlodipine 5 mg stopped 7 months ago\. "Ankle swelling is likely a side effect of amlodipine\."/)
  assert.match(text(s.attention), /disagree about metformin/); assert.match(text(s.home), /172\/98 yesterday/); assert.equal(s.home[0].own, true)
  assert.deepEqual(s.numbers.map(x => x.key), ['hba1c', 'bp', 'ldl', 'weight', 'glucose', 'hdl', 'trig']); assert.equal(s.numbers.length + s.fine.length, b.api.overview().series.length, 'no test is left out')
  assert.match(text(s.assessment!.facts), /LDL cholesterol is still above target/); assert.match(text(s.checks), /Eye screening 4 months ago, next in 7 months/); assert.match(text(s.checks), /Pneumonia vaccine not given yet/); assert.equal(s.questions.length, b.api.overview().questions.length); assert.ok(s.questions.length >= 5); assert.doesNotMatch(text(s.attention), /\byour\b/)
  assert.deepEqual(s.spots.map(x => x.id), ['eyes', 'lungs', 'heart', 'sugar', 'fats', 'kidneys', 'feet']); assert.match(s.spots[0].value, /No signs of diabetic eye disease/); assert.equal(s.spots.at(-1)!.value, 'Skin intact, sensation normal'); assert.match(text(s.conditions), /Type 2 diabetes found 10 months ago/)
  for (const f of [...s.allergies, ...s.conditions, ...s.medicines, ...s.family, ...s.habits, ...s.checks, ...s.assessment!.facts]) assert.ok(f.refs.length, f.text)
  b.close()
})
test('someone with no papers gets an empty sheet, not a wrong one', async () => { const b = await open('patient'), s = summary(b.api.overview()); assert.deepEqual([s.about, s.allergies, s.medicines, s.numbers, s.fine, s.assessment, s.papers], [[], [], [], [], [], null, '']); assert.deepEqual(s.spots, []); b.close() })
test('times are counted from today', () => {
  const at = (d: string) => ago(d, '2026-12-29')
  assert.deepEqual(['2026-12-29', '2026-12-28', '2026-12-30', '2026-12-19', '2026-11-10', '2026-05-12', '2023-01-02', '2027-02-09', '2026-02', '2026-12', '2027-09'].map(at), ['today', 'yesterday', 'tomorrow', '10 days ago', '7 weeks ago', '7 months ago', '3 years ago', 'in 6 weeks', '10 months ago', 'this month', 'in 9 months'])
  assert.equal(fromToday('found February 2026, seen 10 November 2026, ward 2026', '2026-12-29'), 'found 10 months ago, seen 7 weeks ago, ward 2026')
})
test('two arrows only past an alert limit, and only in the unit it is meant for', () => {
  const at = (key: string, unit: string, range: string, value: number, value2?: number) => { const m = mark({ key, unit, range, points: [{ value, value2 }] } as unknown as Series); return m && `${m.is}${m.critical ? '!' : ''}` }
  assert.deepEqual([at('potassium', 'mmol/L', '3.5 - 5.1', 5.4), at('potassium', 'mmol/L', '3.5 - 5.1', 6.2), at('potassium', 'mmol/L', '3.5 - 5.1', 2.4), at('glucose', 'mmol/L', '3.9 - 5.5', 7), at('glucose', 'mg/dL', '70 - 99', 45), at('bp', 'mmHg', '', 126, 78), at('bp', 'mmHg', '', 170, 124), at('ldl', 'mg/dL', 'below 100', 900)], ['Higher', 'Higher!', 'Lower!', 'Higher', 'Lower!', null, 'Higher!', 'Higher'])
})
test('a value is compared with the laboratory\'s range only when there is one', () => {
  const at = (range: string, value: number) => against({ range, points: [{ value }] } as unknown as Series)
  assert.deepEqual([at('below 100', 109), at('below 100', 90), at('above 50', 46), at('0.6 - 1.1', 0.8), at('0.6 - 1.1', 0.5), at('70 - 99', 131), at('', 126)], ['Higher', 'Inside', 'Lower', 'Inside', 'Lower', 'Higher', null])
})

const base = { today: '2026-12-29', docs: [], series: [], medicines: [], suggestions: [], history: [], alerts: [], episodes: [], disagreements: [], upcoming: [], watches: [], allergies: [], advice: [], questions: [], contacts: [], listed: [] }
const paper = (top: string, ...said: string[]) => ({ id: 'p', file: 'p.pdf', title: 'Visit note', org: '', date: '2026-12-01', author: '', personal: true, pages: [], lines: [{ page: 1, x: 0, y: 0, w: 0, h: 0, text: top, cells: [] }], sections: [{ title: 'Diagnosis', lines: [], tables: [], passages: said.map((text, i) => ({ id: `${i}`, docId: 'p', section: 'Diagnosis', text, lines: [0] })) }] })
const organs = (o: object) => summary({ ...base, ...o } as never).spots
test('later papers light up other organs, and what they rule out does not', () => {
  const named = (...said: string[]) => organs({ docs: [paper('', ...said)] }).map(x => x.id).sort()
  assert.deepEqual(named('Gastritis. No peptic ulcer.', 'Iron deficiency anaemia', 'Osteoarthritis of the right knee'), ['blood', 'joints', 'stomach'])
  assert.deepEqual(named('Uterine fibroid', 'Eczema, both hands', 'Gallstones'), ['gall', 'skin', 'womb'])
  assert.deepEqual(named('No diabetic retinopathy.', 'Risk of stroke discussed', 'Family history of glaucoma', 'Asthma?'), [])
  const hb = (value: number) => organs({ series: [{ key: 'hb', label: 'Haemoglobin', unit: 'g/dL', range: '12 - 15', points: [{ date: '2026-12-01', value, where: 'Laboratory', ref: { kind: 'paper', docId: 'p', lines: [0], quote: '' } }] }] }).map(x => `${x.id}: ${x.label}`)
  assert.deepEqual([hb(9.8), hb(13)], [['blood: Blood, haemoglobin'], []])
})
test('the figure follows the sex on the papers', () => {
  const sex = (top: string) => who([paper(top)] as never).sex
  assert.deepEqual(['Age: 52 Sex: F', 'Age/Sex : 61 Y / M', 'Age / Sex : 33 Yrs / Female', 'Age/Sex: 40/M', 'Age/Sex : 61 Y', 'Sexual health clinic'].map(sex), ['Female', 'Male', 'Female', 'Male', '', ''])
})
test('falling sugar is said to fall, also when it is still above the range', async () => {
  const { spots } = summary({ today: '2026-12-29', docs: [], medicines: [], disagreements: [], upcoming: [], history: [], alerts: [], suggestions: [], questions: [], advice: [], episodes: [], contacts: [], series: [{ key: 'hba1c', label: 'Blood sugar (HbA1c)', unit: '%', range: 'below 5.7', points: [{ date: '2026-02-10', value: 8.1 }, { date: '2026-11-10', value: 6.8 }] }] } as unknown as Parameters<typeof summary>[0])
  assert.match(spots[0].more, /^down from 8\.1, /); assert.equal(moved({ value: 5 }, { value: 6 }), 'up from'); assert.equal(moved({ value: 126, value2: 80 }, { value: 126, value2: 78 }), 'down from')
})
