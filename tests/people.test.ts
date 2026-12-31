/** Five invented people with ten papers each, all laid out differently (tests/people). What their record should say is in the README there. */
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Ai } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'
import { readPhotoText } from '../src/main/photo.ts'
import { buildRecord, dose } from '../src/main/record.ts'

const ai = { model: 'fake', status: async () => ({ state: 'ready', model: 'fake', vision: false, voice: false }), json: async () => { throw new Error('no AI') } } as unknown as Ai
async function person(who: string) {
  const dir = join('tests/people', who), files = readdirSync(dir).filter(f => f.endsWith('.pdf')).sort().map(f => join(dir, f))
  const b = await createBackend({ dataDir: mkdtempSync(join(tmpdir(), 'medsis-people-')), resourcesDir: 'resources', ai, today: () => '2026-12-31', now: () => '2026-12-31T10:00', send: () => {}, port: 1, pickFiles: async () => files })
  await b.call('signUp', ['Someone', 'password-1-x', 'patient'])
  const { problems } = await b.api.addPapers(), o = b.api.overview(), record = b.world().record; b.close()
  const by = (s: string) => o.medicines.filter(m => m.status === s).map(m => `${m.name} ${dose(m)}`), points = (k: string) => o.series.find(s => s.key === k)?.points.map(p => `${p.date} ${p.value}${p.value2 ? '/' + p.value2 : ''}${p.flag ?? ''}`)
  return { o, problems, by, names: (s: string) => o.medicines.filter(m => m.status === s).map(m => m.name), points, allergies: record.allergies.map(a => `${a.name}${a.reaction && ` (${a.reaction})`}`), upcoming: o.upcoming.map(u => `${u.id} ${u.title} ${u.date}`), date: (f: string) => o.docs.find(d => d.file.startsWith(f))!.date }
}

test('Kamala: her allergy is found, and American dates are read as American', async () => {
  const p = await person('kamala_breast_cancer')
  assert.deepEqual(p.allergies, ['Penicillin (hives and throat swelling)'], 'one hospital wrote NKDA; a signature is no allergy')
  assert.deepEqual([p.date('03'), p.date('05'), p.date('09')], ['2026-02-07', '2026-03-09', '2026-09-01'])
  assert.deepEqual(p.by('current'), ['Calcium carbonate 500 mg twice daily with food', 'Letrozole 2.5 mg once daily, 5 years', 'Vitamin D3 50 mcg, once daily'])
  assert.deepEqual(p.names('finished'), ['Acetaminophen', 'Dexamethasone', 'Ondansetron', 'Tramadol'])
  assert.deepEqual(p.points('hb'), ['2026-03-09 12.4', '2026-03-26 9.3L'])
})
test('Bikram: "stop it if you vomit" is no stop, tight tables are read, and two clinics expect him', async () => {
  const p = await person('bikram_heart_kidney')
  assert.deepEqual(p.names('current'), ['Apixaban', 'Bisoprolol', 'Dapagliflozin', 'Furosemide']); assert.deepEqual(p.names('stopped'), ['Ramipril', 'Warfarin'])
  assert.deepEqual(p.points('potassium'), ['2026-02-12 5.6H', '2026-07-15 4.9']); assert.deepEqual(p.points('egfr'), ['2026-02-12 37L', '2026-07-15 35L']); assert.deepEqual(p.points('creatinine')![0], '2026-02-12 1.9H')
  assert.deepEqual(p.upcoming, ['visit Visit to Dr. N. Unreal 2027-01-20', 'visit:2027-03-10 Visit to Dr. K. Notreal 2027-03-10'])
  assert.deepEqual(p.o.disagreements.map(d => [d.medicine, d.b.text]), [['Ramipril', 'Stopped']])
})
test('Aarav: what was given once in hospital is nothing to take at home, and doses per 5 ml stay whole', async () => {
  const p = await person('aarav_child_asthma')
  assert.deepEqual(p.by('current'), ['Adrenaline auto-injector 0.15 mg into the outer thigh in an emergency', 'Budesonide inhaler 100 mcg, 2 puffs twice daily with spacer', 'Paracetamol 250 mg/5 ml, 6 ml only when needed', 'Salbutamol inhaler 100 mcg, 2 puffs only when needed'])
  assert.ok(p.by('finished').includes('Amoxicillin 250 mg/5 ml, 10 ml twice daily x 7 days')); assert.deepEqual(p.allergies, ['Peanut (anaphylaxis)', 'house dust mite'])
  assert.ok(p.upcoming.includes('vaccine-Influenza Flu vaccine 2026-09-01'), 'a card says "Child\'s name"')
})
test('Tenzin: a high result is high, old TB tablets are over, and results without units or headings count', async () => {
  const p = await person('tenzin_tb_remote')
  assert.deepEqual(p.points('alt'), ['2026-03-18 28', '2026-05-06 246', '2026-05-19 74H']); assert.equal(p.o.series.find(s => s.key === 'alt')!.unit, 'U/L')
  assert.deepEqual(p.names('current'), ['Isoniazid', 'Pyridoxine', 'Rifampicin']); assert.ok(p.names('finished').includes('Ethambutol'), 'only until the end of July')
  assert.deepEqual(p.names('stopped'), ['Rifampicin + isoniazid', 'Rifampicin + isoniazid + pyrazinamide + ethambutol'])
  assert.match(p.by('stopped')[0], /150\/75 mg/)
})
test('Sita: her doses follow the newest paper, and a slip with only her name on it is hers', async () => {
  const p = await person('sita_pregnancy')
  assert.deepEqual(p.names('current'), ['Ferrous sulphate', 'Levothyroxine']); assert.match(p.by('current')[1], /50 mcg/)
  assert.equal(p.o.medicines.find(m => m.name === 'Levothyroxine')!.events.length, 2); assert.ok(p.names('stopped').includes('Metformin'))
  assert.deepEqual(p.points('tsh'), ['2026-02-22 6.8H', '2026-06-29 4.4H', '2026-11-16 2.1']); assert.deepEqual(p.points('glucose'), ['2026-06-29 5.4H', '2026-11-16 4.8']); assert.deepEqual(p.allergies, [])
  assert.ok(p.o.docs.find(d => d.file.startsWith('05'))!.personal)
})
test('each rule by itself', () => {
  const rec = (...body: string[]) => buildRecord(body.map((b, i) => readPhotoText(`# Clinic\nOPD Card\nPatient Name: Hari\nDate: 1${i} Mar 2026\n${b}`, `${i}`, `${i}.jpg`)), '2026-04-01'), start = '## Rx\n1. Tab. Metformin 500 mg BD'
  const is = (b: string) => rec(start, b).medicines[0].status
  for (const t of ['Stop metformin if you vomit', 'Stop metformin for 2 days before the scan', 'Stop metformin when the packet is empty', 'Metformin stopped only if sugar is low']) assert.equal(is(`## Advice\n${t}`), 'current', t)
  for (const t of ['Stop metformin', 'Please stop taking metformin.', 'Metformin was stopped because of diarrhoea', 'Stop metformin until the kidney test is back']) assert.equal(is(`## Advice\n${t}`), 'stopped', t)
  assert.equal(is('## Hospital stay\nAll medicines were stopped on admission and restarted at discharge.'), 'current'); assert.equal(is('## Hospital stay\nAll medicines were stopped.'), 'stopped'); assert.equal(is('## Hospital stay\nAll TB medicines were stopped.'), 'current')
  assert.deepEqual(rec('## Treatment given in hospital\nCeftriaxone 1000 mg by drip').medicines, []); assert.equal(rec('## Treatment given\n1. Tab. Cefixime 200 mg BD x 5 days').medicines.length, 1)
  const allergy = (t: string) => rec(`## Allergies\n${t}`).allergies.map(a => a.name)
  assert.deepEqual(allergy('Penicillin and aspirin'), ['Penicillin', 'aspirin']); assert.deepEqual(allergy('Latex (itching and rash), eggs\nDr. A. Invented, MD\nPlease always carry this card with you'), ['Latex', 'eggs'])
})
