import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { openAccount } from '../src/main/account.ts'
import type { Ai } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'
import { fetchUpdate, isHome, openUpdate, sealUpdate } from '../src/main/family.ts'
import { keychain } from './app.ts'
import { DEFAULTS, type Notice } from '../src/main/reminders.ts'

const ai = { model: 'fake', status: async () => ({ state: 'ready', model: 'fake', vision: false, voice: false }), json: async () => ({ tool: 'medicines_now' }) } as unknown as Ai
const dir = () => mkdtempSync(join(tmpdir(), 'medsis-fam-')), PORT = 47000 + Math.floor(Math.random() * 500)
let now = '2026-12-28T12:00', file: Buffer | null = null
const told: Notice[] = [], base = { resourcesDir: 'resources', ai, today: () => now.slice(0, 10), now: () => now, send: () => {}, port: PORT }
const homeDir = dir(), awayDir = dir()
const maya = await createBackend({ ...base, dataDir: homeDir, saveFile: async b => { file = b; return true } }), asha = await createBackend({ ...base, dataDir: awayDir, notify: n => told.push(n), pickUpdate: async () => file })
const all = { warnings: true, medicines: true, reminders: true, results: true, visits: true, history: true }, none = { warnings: false, medicines: false, reminders: false, results: false, visits: false, history: false }
after(() => { maya.close(); asha.close() })
const contact = (n: string) => maya.api.overview().contacts.find(c => c.name === n)!

test('nothing opens before signing in, and each side reaches only its own actions', async () => {
  for (const f of ['overview', 'messages', 'pdf', 'people', 'previewUpdate']) await assert.rejects(maya.call(f, [1]), /sign in/)
  await assert.rejects(maya.call('constructor', []), /Not allowed/)
  assert.match(await maya.call('signUp', ['Maya', 'tea-shop-2026', 'maya']) as string, /^(\w{4}-){3}\w{4}$/)
  await assert.rejects(maya.call('signUp', ['Thief', 'another-pass', 'maya']), /already an account/)
  assert.ok(await maya.call('overview', [])); await assert.rejects(maya.call('people', []), /Not allowed/)
  await maya.call('signOut', []); await assert.rejects(maya.call('overview', []), /sign in/); await maya.call('signIn', ['tea-shop-2026'])
  await asha.call('signUp', ['Asha', 'far-away-daughter', 'family']); await assert.rejects(asha.call('overview', []), /Not allowed/)
  assert.ok(!existsSync(join(awayDir, 'papers')), 'a family copy never holds the papers')
})
test('passwords: never stored, slow to guess, recoverable', async () => {
  let t = 0
  const f = join(dir(), 'a.json'), a = await openAccount(f, () => t, keychain), code = await a.create('M', 'correct horse', 'maya')
  assert.doesNotMatch(readFileSync(f, 'utf8'), new RegExp(`correct horse|${code}`)); await assert.rejects((await openAccount(join(dir(), 'b'))).create('M', 'short', 'maya'), /at least 8/)
  a.signOut(); for (let i = 0; i < 5; i++) await assert.rejects(a.signIn('wrong guess'), /not right/)
  await assert.rejects(a.signIn('correct horse'), /wait 30 seconds/); t += 31000; await a.signIn('correct horse'); a.signOut()
  assert.ok(!(await openAccount(f, () => t, keychain)).isOpen(), 'locked stays locked after a restart'); await a.signIn('correct horse'); assert.ok((await openAccount(f, () => t, keychain)).isOpen(), 'the password is asked once, not at every start'); a.signOut()
  const next = await a.reset(code.toLowerCase().replaceAll('-', ' '), 'a new password'); assert.ok(a.isOpen()); a.signOut(); await a.signIn('a new password')
  await assert.rejects(a.reset(code, 'yet another one'), /not right/); assert.notEqual(next, code)
})
test('each person receives only what Maya chose', () => {
  maya.api.saveContact({ name: 'Asha', relation: 'Daughter', phone: '9800000000', shares: all }); maya.api.saveContact({ name: 'Neighbour', relation: 'Friend', phone: '', shares: { ...none, visits: true } })
  maya.api.saveEntry({ category: 'medicine', data: { what: 'Amlodipine', taking: 'Yes' } }); maya.api.setReminders({ ...DEFAULTS, tablets: true })
  const u = maya.api.previewUpdate(contact('Asha').id); assert.equal(u.medicines.length, 5); assert.equal(u.results.length, 15); assert.equal(u.alerts.length, 1); assert.equal(u.alerts[0].title, 'Maya wrote that they take amlodipine, but it was stopped'); assert.doesNotMatch(JSON.stringify([u.alerts, u.disagreements, u.upcoming]), /\b[Yy]ou(r)?\b/)
  assert.deepEqual(u.allergies, ['Penicillin (skin rash)'])
  assert.deepEqual(u.doses!.map(d => d.state), ['missed', 'missed', 'later', 'later'], 'noon: the morning ones are not ticked')
  const n = JSON.stringify(maya.api.previewUpdate(contact('Neighbour').id)); assert.match(n, /9 February 2027/); assert.doesNotMatch(n, /etformin|mlodipine|HbA1c|enicillin/)
})
test('home network: off until turned on, sealed, and silent to strangers', async () => {
  const c = contact('Asha'), code = c.code.replaceAll('-', '')
  await assert.rejects(asha.api.addPerson(c.code, `127.0.0.1:${PORT}`), /can't reach/)
  await maya.api.setSharing(true)
  const raw = await fetch(`http://127.0.0.1:${PORT}/update/${'0'.repeat(32)}`); assert.equal(raw.status, 404); for (const p of ['/', '/update/', '/update/../account.json']) assert.equal((await fetch(`http://127.0.0.1:${PORT}${p}`)).status, 404)
  await assert.rejects(asha.api.addPerson('A'.repeat(32), `127.0.0.1:${PORT}`), /did not recognise/); await assert.rejects(asha.api.addPerson('ABC', ''), /has 32/)
  await assert.rejects(fetchUpdate('93.184.216.34', code), /home network/); assert.ok(!isHome('8.8.8.8') && isHome('192.168.1.4') && isHome('::ffff:10.0.0.2'))
  await asha.api.addPerson(c.code.toLowerCase(), `127.0.0.1:${PORT}`)
  const [p] = asha.api.people(); assert.equal(p.name, 'Maya'); assert.equal(p.update!.medicines.length, 5); assert.ok(contact('Asha').seenAt); assert.ok(!('code' in p))
  assert.deepEqual(told.map(n => n.title), ['Something to check with Maya', 'Maya: tablets not ticked', 'Maya: tablets not ticked']); assert.doesNotMatch(told.map(n => n.title + n.body).join(), /mlodipine|osartan/)
})
test('logging out closes her window, not the sharing: also after a restart', async () => {
  const d = dir(), port = PORT + 500, open = () => createBackend({ ...base, dataDir: d, port, keychain }), code = () => m.api.overview().contacts[0].code
  let m = await open(); await m.call('signUp', ['Maya', 'tea-shop-2026', 'maya']); m.api.saveContact({ name: 'Asha', relation: '', phone: '', shares: all }); await m.api.setSharing(true)
  const c = code(); await m.call('signOut', []); await assert.rejects(m.call('overview', []), /sign in/); assert.equal((await fetchUpdate(`127.0.0.1:${port}`, c)).from, 'Maya')
  m.close(); m = await open(); assert.equal(m.account.isOpen(), false); assert.equal((await fetchUpdate(`127.0.0.1:${port}`, c)).from, 'Maya'); m.close()
})
test('a danger sign reaches the family once, with no details on screen', async () => {
  told.length = 0; now = '2026-12-28T12:05'; await maya.api.ask(null, 'I have chest pain'); await asha.api.checkPeople(); await asha.api.checkPeople()
  assert.deepEqual(told.map(n => n.title), ['Maya may need help']); assert.doesNotMatch(told[0].body, /chest/); assert.equal(asha.api.people()[0].update!.episodes[0].said, 'I have chest pain')
})
test('the file: opens with the right code only, refuses changes and old copies', async () => {
  const c = contact('Asha'); now = '2026-12-28T13:00'; await maya.api.saveUpdateFile(c.id); assert.doesNotMatch(file!.toString('latin1'), /Maya|etformin/)
  assert.equal(await asha.api.openUpdateFile(), 'Maya'); assert.equal(asha.api.people()[0].update!.at, now)
  const good = file!, old = sealUpdate({ ...maya.api.previewUpdate(c.id), at: '2026-12-01T10:00' }, c.code)
  file = old; await assert.rejects(asha.api.openUpdateFile(), /already have a newer/)
  file = Buffer.from(good); file[100] ^= 1; await assert.rejects(asha.api.openUpdateFile(), /damaged or was changed/)
  assert.throws(() => openUpdate(good, contact('Neighbour').code), /someone else/); file = Buffer.from('hello'); await assert.rejects(asha.api.openUpdateFile(), /not a Medsis update/)
})
test('removing a contact or turning sharing off ends it at once', async () => {
  maya.api.deleteContact(contact('Asha').id); await asha.api.checkPeople(); assert.match(asha.api.people()[0].problem, /did not recognise/); assert.ok(asha.api.people()[0].update, 'what was already sent cannot be taken back')
  await maya.api.setSharing(false); await asha.api.checkPeople(); assert.match(asha.api.people()[0].problem, /can't reach/)
})
