/** What someone finds who copies the disk, moves files around, guesses, or pulls the plug. */
import assert from 'node:assert/strict'
import { chmodSync, copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Ai } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'
import { openDb, VERSION } from '../src/main/db.ts'
import { lock, unlock, type Keychain } from '../src/main/vault.ts'
import { windowFrom } from '../src/main/window.ts'
import { DatabaseSync } from 'node:sqlite'
import { keychain, makeKeychain } from './app.ts'

const ai = { model: 'fake', status: async () => ({ state: 'ready', model: 'fake', vision: false, voice: false }), json: async () => { throw new Error('no AI') }, see: async () => 'Visit note\nDate: 2026-10-01\nPatient: Maya\nAssessment\nSecret-photo-words, all is well today.' } as unknown as Ai
const start = (dataDir: string, k: Keychain | null = keychain) => createBackend({ dataDir, resourcesDir: 'resources', ai, today: () => '2026-12-29', now: () => '2026-12-29T10:30', send: () => {}, keychain: k, port: 1 })
const dir = () => mkdtempSync(join(tmpdir(), 'medsis-sec-')), PASS = 'tea-shop-2026', photo = readFileSync('tests/photos/05.jpg')
const every = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(f => f.isDirectory() ? every(join(d, f.name)) : [join(d, f.name)])
type B = Awaited<ReturnType<typeof start>>
const facts = (b: B) => { const o = b.api.overview(); return JSON.stringify([o.docs, o.history, o.contacts, b.api.chats().map(c => b.api.messages(c.id)), o.reminders.own]) }
async function filled(d: string, k: Keychain | null = keychain) {
  const b = await start(d, k), code = await b.call('signUp', ['Maya', PASS, 'maya']) as string
  await b.call('saveEntry', [{ category: 'illness', data: { what: 'Secret-illness-words' } }]); await b.call('saveContact', [{ name: 'Secret-daughter', relation: '', phone: '9812345678', shares: {} }]); await b.call('ask', [null, 'Secret-question I feel dizzy'])
  await b.call('readPhoto', [new Uint8Array(photo)]); await b.call('savePhoto', ['Visit note\nDate: 2026-10-01\nAssessment\nSecret-photo-words, all is well today.'])
  assert.equal(b.api.overview().docs.length, 11)
  return { b, code }
}

test('a copied disk says nothing', async () => {
  const d = dir(), { b, code } = await filled(d); b.close()
  for (const f of every(d)) { const t = readFileSync(f).toString('latin1'); assert.doesNotMatch(t, /Secret-|9812345678|SQLite format|%PDF-|JFIF|Metformin/i, f); assert.ok(!t.includes(code) && !t.includes(PASS)); assert.match(f, /account\.json$|\.sealed(\.old)?$/); if (process.platform !== 'win32') assert.equal(statSync(f).mode & 0o077, 0) } // Windows has no such bits: there her own folder keeps others out
  const thief = await start(d, makeKeychain()); assert.equal(thief.account.state().state, 'locked', 'the mark "stay signed in" is worth nothing on another computer'); assert.equal(thief.account.key(), null)
  await assert.rejects(thief.call('overview', []), /sign in/); await assert.rejects(thief.call('signIn', ['a wrong guess']), /not right/); thief.tick(); thief.close()
})
test('it opens by itself with the keychain, else by password, else by recovery code', async () => {
  const d = dir(), { b, code } = await filled(d), before = facts(b); b.close()
  const same = await start(d); assert.equal(same.account.state().state, 'open'); assert.equal(facts(same), before); same.close()
  const none = await start(d, null); assert.equal(none.account.state().state, 'locked'); assert.equal(none.account.state().keeps, false); assert.equal(await none.call('signIn', [PASS]), ''); assert.equal(facts(none), before); none.close()
  const lost = await start(d, makeKeychain()), next = await lost.call('resetPassword', [code, 'a new password']) as string; assert.equal(facts(lost), before); lost.close()
  const after = await start(d, null); await assert.rejects(after.call('signIn', [PASS]), /not right/); await assert.rejects(after.call('resetPassword', [code, 'yet another one']), /not right/); await after.call('signIn', ['a new password']); await after.call('changePassword', ['a new password', 'the third password']); after.close()
  const last = await start(d, null); await last.call('resetPassword', [next, 'the fourth one']); assert.equal(facts(last), before); last.close()
})
test('starting again does not give new guesses', async () => {
  const d = dir(), { b } = await filled(d); await b.call('signOut', []); for (let i = 0; i < 5; i++) await assert.rejects(b.call('signIn', ['wrong ' + i]), /not right/); b.close()
  const again = await start(d); await assert.rejects(again.call('signIn', [PASS]), /Please wait/); again.close()
})
test('records from before the disk was locked are taken in, also after a crash half way', async () => {
  for (const crash of [false, true]) {
    const d = dir(), { b, code } = await filled(d), before = facts(b), key = b.account.key()!; b.close()
    // Put the folder back as the last version kept it.
    const sealed = join(d, 'medsis.sealed'), papers = join(d, 'papers'); writeFileSync(join(d, 'medsis.db'), unlock(key, readFileSync(sealed), 'medsis-db-v1'))
    const keep = readdirSync(papers); for (const f of crash ? keep.slice(3) : keep) renameSync(join(papers, f), join(dir(), f)); renameSync(sealed, join(dir(), 'x')); renameSync(sealed + '.old', join(dir(), 'y'))
    for (const f of readdirSync('resources/documents')) copyFileSync(join('resources/documents', f), join(papers, f))
    const name = `photo-${JSON.parse(before)[0].find((x: { file: string }) => x.file.endsWith('.jpg')).id}.jpg`; writeFileSync(join(papers, name), photo); writeFileSync(join(papers, name + '.txt'), 'Visit note\nDate: 2026-10-01\nAssessment\nSecret-photo-words, all is well today.')
    const { keys, ...old } = JSON.parse(readFileSync(join(d, 'account.json'), 'utf8')); assert.ok(keys); writeFileSync(join(d, 'account.json'), JSON.stringify(crash ? { ...old, keys } : { ...old, stay: true }))
    const now = await start(d); let fresh = code
    if (!crash) { assert.equal(now.account.state().state, 'locked', 'asks once, as the key needs her password'); assert.ok(existsSync(join(d, 'medsis.db'))); fresh = await now.call('signIn', [PASS]) as string; assert.match(fresh, /^(\w{4}-){3}\w{4}$/) }
    assert.equal(facts(now), before); now.close(); for (const f of every(d)) { assert.match(f, /account\.json$|\.sealed(\.old)?$/); assert.doesNotMatch(readFileSync(f).toString('latin1'), /Secret-|%PDF-/) }
    const later = await start(d); assert.equal(later.account.state().state, 'open'); assert.equal(facts(later), before); later.close()
    const by = await start(d, null); await by.call('resetPassword', [fresh, 'after the change']); assert.equal(facts(by), before); by.close()
  }
})
test('damage and swapped files are noticed, and nothing is thrown away', async () => {
  const d = dir(), { b } = await filled(d); await b.call('saveEntry', [{ category: 'habit', data: { what: 'Last one' } }]); b.close()
  const papers = readdirSync(join(d, 'papers')), [x, y] = papers.map(f => join(d, 'papers', f)); copyFileSync(x, y)
  const swapped = await start(d); assert.equal(swapped.api.overview().docs.length, 10); swapped.close()
  const file = join(d, 'medsis.sealed'), spoil = (f: string) => { writeFileSync(f, readFileSync(f).fill(7, 500, 600)) }
  const good = readFileSync(file); renameSync(file, file + '.new'); writeFileSync(file + '.old', 'x'); const cut = await start(d); assert.ok(cut.api.overview().history.some(e => e.data.what === 'Last one'), 'the power went between the two steps of saving'); cut.close(); writeFileSync(file + '.old', good)
  spoil(file); const saved = await start(d); assert.ok(saved.api.overview().history.some(e => e.data.what === 'Secret-illness-words'), 'the one before is used'); saved.close()
  spoil(file); spoil(file + '.old'); const size = statSync(file).size; await assert.rejects(start(d), /damaged/); assert.equal(statSync(file).size, size)
})
test('it never says "saved" when it was not', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, async () => {
  const d = dir(), { b } = await filled(d); chmodSync(d, 0o500)
  try { await assert.rejects(b.call('saveEntry', [{ category: 'habit', data: { what: 'Tea' } }]), /EACCES/) } finally { chmodSync(d, 0o700) }
  await b.call('overview', []); b.close(); const again = await start(d); assert.ok(again.api.overview().history.some(e => e.data.what === 'Tea'), 'and it is saved as soon as it can be'); again.close()
})
test('locking the disk does not make it slow', async () => {
  const d = dir(), { b } = await filled(d); for (let i = 0; i < 400; i++) b.api.saveEntry({ category: 'habit', data: { what: `Habit ${i}`, note: 'x'.repeat(400) } })
  const t = performance.now(); for (let i = 0; i < 20; i++) await b.call('tookDose', ['morning', i % 2 === 0]); const each = (performance.now() - t) / 20
  console.log(`    ${each.toFixed(1)} ms to save one change, ${Math.round(statSync(join(d, 'medsis.sealed')).size / 1024)} KB`); assert.ok(each < 100); b.close()
})
test('records carry a version: older ones are brought up to date, newer ones are left alone', async () => {
  const d = dir(), { b } = await filled(d), before = facts(b), key = b.account.key()!, file = join(d, 'medsis.sealed'); b.close()
  const version = (to?: number) => { const x = new DatabaseSync(':memory:'); x.deserialize(unlock(key, readFileSync(file), 'medsis-db-v1')); if (to !== undefined) { x.exec(`PRAGMA user_version = ${to}`); writeFileSync(file, lock(key, Buffer.from(x.serialize()), 'medsis-db-v1')) } const n = x.prepare('PRAGMA user_version').get()!.user_version; x.close(); return n }
  assert.equal(version(), VERSION); version(0); const old = await start(d); assert.equal(facts(old), before); old.close(); assert.equal(version(), VERSION)
  version(VERSION + 1); const all = () => every(d).toSorted().map(f => [f, readFileSync(f).toString('hex')]), was = all()
  await assert.rejects(start(d), /newer Medsis/); assert.deepEqual(all(), was, 'not one byte was written')
  const none = await start(d, null); await assert.rejects(none.call('signIn', [PASS]), /newer Medsis/); await assert.rejects(none.call('overview', []), /sign in/, 'she is not let in to write things that would be lost'); none.close(); assert.deepEqual(readFileSync(file).toString('hex'), was.find(([f]) => f === file)![1])
})
test('one line that fails does not block the next save', () => {
  const db = openDb(), q = (key: string, text: string | null) => ({ key, text, why: '', ref: null }) as Parameters<typeof db.syncQuestions>[0][number]
  assert.throws(() => db.syncQuestions([q('a', 'One'), q('b', null)])); assert.equal(db.questions().length, 0, 'all or nothing'); db.syncQuestions([q('a', 'One')]); assert.equal(db.questions().length, 1); db.close()
})
test('a damaged or nonsensical window file gives the usual window', () => {
  const screens = [{ x: 0, y: 25, width: 1920, height: 1055 }, { x: 1920, y: 0, width: 1280, height: 720 }], usual = { width: 1280, height: 860 }
  for (const bad of ['', '{', '{"width":12', 'null', '7', '"x"', '[]', '{}', '{"width":"a","height":5}', '{"width":0,"height":0}', '{"width":-900,"height":700}', '{"width":1e9,"height":800}', '{"width":null,"height":800}']) assert.deepEqual(windowFrom(bad, screens), usual, bad)
  const at = (x: number, y: number, width = 1000, height = 700) => windowFrom(JSON.stringify({ x, y, width, height }), screens)
  assert.deepEqual(at(100, 100), { x: 100, y: 100, width: 1000, height: 700 }); assert.equal(at(2000, 50).x, 2000, 'on the second screen'); assert.deepEqual(at(9000, 100), { width: 1000, height: 700 }, 'that screen is gone'); assert.equal(at(100, -900).x, undefined, 'the title bar is out of reach'); assert.deepEqual(at(9000, 0, 5000, 3000), { width: 1920, height: 1055 })
  assert.deepEqual(windowFrom('{"width":900,"height":700,"x":"left"}', screens), { width: 900, height: 700 }); assert.deepEqual(windowFrom('{"width":900,"height":700,"x":1,"y":1}', []), { width: 900, height: 700 })
})
