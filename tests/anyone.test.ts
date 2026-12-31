/** Medsis is for anyone. Hari is invented, and his papers are laid out like other clinics', not like the samples. */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Ai } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'
import { readPhotoText } from '../src/main/photo.ts'
import { buildRecord, dose, inWords, plainRange } from '../src/main/record.ts'
import { datesIn } from '../src/shared/dates.ts'
import { mark } from '../src/shared/summary.ts'

const paper = (n: string) => `tests/papers/${n}.pdf`, all = ['1_prescription', '2_lab', '3_letter', '4_leaflet'].map(paper)
const ai = { model: 'fake', status: async () => ({ state: 'ready', model: 'fake', vision: false, voice: false }), json: async () => { throw new Error('no AI') } } as unknown as Ai

test('papers from other clinics: medicines, results, allergy and the next visit', async () => {
  let picked = all
  const b = await createBackend({ dataDir: mkdtempSync(join(tmpdir(), 'medsis-any-')), resourcesDir: 'resources', ai, today: () => '2026-07-01', now: () => '2026-07-01T10:00', send: () => {}, port: 1, pickFiles: async () => picked })
  await b.call('signUp', ['Hari', 'password-1-x', 'patient']); assert.equal(b.api.overview().docs.length, 0)
  const { added, problems } = await b.api.addPapers(); assert.equal(added, 4); assert.equal(problems.length, 1); assert.match(problems[0], /4_leaflet.*general reading/)
  const o = b.api.overview(), meds = Object.fromEntries(o.medicines.map(m => [m.name, `${m.status} ${dose(m)}`]))
  assert.deepEqual(meds, { Telmisartan: 'current 80 mg once daily, morning, 3 months', Metformin: 'current 500 mg twice daily, morning and night after food, 3 months', Glimepiride: 'stopped 1 mg once daily before breakfast', Azithromycin: 'finished 500 mg once daily, 3 days', Omeprazole: 'finished 20 mg twice daily x 7 days' })
  assert.deepEqual(o.medicines.find(m => m.name === 'Telmisartan')!.oldDoses.map(x => [x.mg, x.until]), [[40, '2026-06-15']])
  const s = (k: string) => o.series.find(x => x.key === k)!.points.map(p => [p.date, p.value, p.value2 ?? p.flag])
  assert.deepEqual(s('bp'), [['2026-03-14', 156, 94], ['2026-06-15', 138, 86]]); assert.deepEqual(s('hba1c'), [['2026-06-12', 7.9, 'H']]); assert.equal(o.series.find(x => x.key === 'glucose')!.unit, 'mmol/L')
  assert.match(JSON.stringify(b.world().record.allergies), /Sulfa drugs/); assert.deepEqual(o.upcoming.map(u => [u.title, u.date]), [['Visit to Dr. D. Invented', '2026-09-21']])
  assert.ok(!o.medicines.some(m => m.name === 'Amlodipine'), 'a leaflet never prescribes'); assert.doesNotMatch(JSON.stringify(o), /Maya/)
  await b.api.ask(null, 'what tablets do I take now'); const said = JSON.stringify(b.api.messages(b.api.chats()[0].id)); assert.match(said, /80 mg/); assert.doesNotMatch(said, /Maya|40 mg/)
  picked = [paper('1_prescription')]; assert.match((await b.api.addPapers()).problems[0], /already here/); b.close()
})
test('any one paper alone, and any common question: no crash, no words nobody wrote', async () => {
  for (const one of [...all, null]) {
    const b = await createBackend({ dataDir: mkdtempSync(join(tmpdir(), 'medsis-any-')), resourcesDir: 'resources', ai, today: () => '2026-07-01', now: () => '2026-07-01T10:00', send: () => {}, port: 1, pickFiles: async () => one ? [one] : [] })
    await b.call('signUp', ['Hari', 'password-1-x', 'patient']); await b.api.addPapers()
    for (const q of ['what tablets do I take', 'when is my next visit', 'who is my doctor', 'do my papers disagree', 'what am I allergic to', 'is my blood pressure better', 'why was glimepiride stopped', 'what is my target', 'did I get a flu vaccine', 'tell me about telmisartan', 'I feel dizzy', 'I have chest pain', 'what does hba1c mean', 'can I eat before my blood test', 'how am I doing']) await b.api.ask(null, q)
    for (const d of b.api.overview().docs) await b.api.explain(d.id).catch(() => {})
    const everything = JSON.stringify([b.world().facts, b.api.overview(), b.api.chats().map(c => b.api.messages(c.id))])
    assert.doesNotMatch(everything, /undefined|NaN|\[object|not checked against|as told by|Do not take|Maya|Sample/, one ?? 'no papers'); b.close()
  }
})
test('dates: many ways to write one, and no guessing', () => {
  const d = (t: string) => datesIn(t).map(x => x.iso + (x.unsure ? '?' : '')).join()
  for (const t of ['14/03/2026', '14-03-2026', '14.3.2026', '14 Mar 2026', '14th March 2026', '14-Mar-2026', 'March 14, 2026', '2026/03/14', '03/14/2026']) assert.equal(d(t), '2026-03-14', t)
  assert.equal(d('04/03/2026'), '2026-03-04?'); assert.equal(d('2083-09-14'), '', 'a Nepali year is not one of these'); assert.equal(d('31/02/2026'), ''); assert.equal(d('120/80 on 5 tablets'), '')
})
test("doctors' shorthand in plain words", () => {
  for (const [a, b] of [['1-0-1', 'twice daily, morning and night'], ['1-1-1', 'three times daily, morning and midday and night'], ['0-0-1', 'once daily, night'], ['BD', 'twice daily'], ['TDS', 'three times daily'], ['HS', 'at night'], ['SOS', 'only when needed']]) assert.equal(inWords(a), b)
  assert.equal(inWords('1 drop OD'), '1 drop OD', 'OD may be the right eye'); assert.equal(inWords('0-0-0'), '0-0-0')
})
test('a high result is never ticked as fine, however the laboratory writes its range', async () => {
  for (const [a, b] of [['< 100', 'below 100'], ['<100 mg/dL', 'below 100'], ['Up to 40', 'below 40'], ['Desirable: < 200', 'below 200'], ['> 60', 'above 60'], ['70-99', '70 - 99'], ['4.0 – 5.6 %', '4.0 - 5.6'], ['M: 13-17 F: 12-15', ''], ['13-17 (men), 12-15 (women)', ''], ['Negative', ''], ['', '']]) assert.equal(plainRange(a), b, a)
  const { readPaper } = await import('../src/main/pdf.ts'), { readFileSync } = await import('node:fs'), lab = buildRecord([await readPaper(new Uint8Array(readFileSync(paper('2_lab'))), 'x', 'x.pdf')]).series, is = (k: string) => mark(lab.find(s => s.key === k)!)?.is
  assert.deepEqual([is('ldl'), is('hba1c'), is('glucose'), is('creatinine')], ['Higher', 'Higher', 'Higher', 'Inside'])
})
test('it holds back when it can not be sure', () => {
  const doc = (t: string) => readPhotoText(t, 'x', 'x.jpg'), rec = (...t: string[]) => buildRecord(t.map(doc)), head = '# Clinic\nOPD Card\nPatient Name: Hari\nDate: 14 Mar 2026\n'
  const old = rec(head + '## Medication on admission\n- Tab Amlodipine 5 mg OD'); assert.deepEqual([old.medicines.length, old.listed.map(x => `${x.name} ${x.text}`)], [0, ['Amlodipine 5 mg once daily']], 'an old list is not a decision, and is not lost either')
  assert.deepEqual(rec(head + '## Medicines\nTake your tablet of 5 mg with water').medicines, []); assert.deepEqual(rec(head + '## Allergies\nNKDA').allergies, []); assert.deepEqual(rec(head + '## Allergy\nPenicillin (rash), aspirin').allergies.map(a => [a.name, a.reaction]), [['Penicillin', 'rash'], ['aspirin', '']])
  assert.equal(doc('# Clinic\nOPD Card\nPatient Name: Hari\nDate of birth: 2 Jan 1965\nNext visit: 3 May 2026').date, '', 'neither a birthday nor a coming visit is its date')
  assert.equal(rec(head + '## Rx\n1. Tab. Thyroxine 50 mcg OD x 30 days').medicines[0].status, 'current', '30 days is only how much was handed out')
  const two = rec(head + '## Investigations\n| Test | Result | Unit |\n| Fasting blood sugar | 162 | mg/dL |', head.replace('14 Mar', '14 Apr') + '## Investigations\n| Test | Result | Unit |\n| Fasting blood sugar | 8.4 | mmol/L |').series
  assert.deepEqual(two.map(s => [s.unit, s.points.length]), [['mg/dL', 1], ['mmol/L', 1]], 'two units never share a chart')
})
test('papers that disagree: any tablet, and only while it is true', () => {
  const on = (d: string, body: string) => readPhotoText(`# Clinic\nOPD Card\nPatient Name: Hari\nDate: ${d} 2026\n${body}`, d, d + '.jpg'), found = (...docs: ReturnType<typeof on>[]) => buildRecord(docs).disagreements
  const start = on('14 Mar', '## Rx\n1. Tab. Telmisartan 40 mg OD'), list = on('14 May', '## Medication on admission\n- Tab Telmisartan 20 mg OD')
  const [d] = found(start, list); assert.deepEqual([d.medicine, d.a.text, d.b.text], ['Telmisartan', '20 mg once daily', '40 mg once daily']); assert.match(d.ask, /as 20 mg\. Can you confirm my dose is 40 mg/)
  assert.deepEqual(found(start, on('14 May', '## Medication on admission\n- Tab Telmisartan 40 mg OD')), [], 'the same dose is no disagreement')
  assert.deepEqual(found(start, list, on('14 Jun', '## Rx\n1. Tab. Telmisartan 80 mg OD')), [], 'a newer dose settles it: neither old paper is the one to go by')
  assert.equal(found(start, list, on('14 Jun', '## Rx\n1. Tab. Telmisartan 40 mg OD')).length, 1, 'the same dose again does not correct the wrong list')
  const [gone] = found(start, on('14 Apr', '## Plan\nStop Telmisartan'), list); assert.equal(gone.b.text, 'Stopped'); assert.match(gone.ask, /was stopped\. Can you confirm I should not take it/); assert.doesNotMatch(gone.ask, /null|my dose/)
})
