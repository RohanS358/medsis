/** The online half, with a real Postgres in a throwaway container and a stand-in for Google. Needs Docker. */
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import type { Ai } from '../src/main/ai.ts'
import { createHub } from '../src/main/people.ts'
import { createBackend, type Setup } from '../src/main/backend.ts'
import { serverUrl } from '../src/main/online.ts'
import { keychain } from './app.ts'
import { cloud, pickAccount } from './cloud.ts'
import type { Notice } from '../src/main/reminders.ts'

const step = (t: string) => console.log('ok  ' + t)
const ai = { model: 'fake', status: async () => ({ state: 'ready', model: 'fake', vision: false, voice: false }), json: async () => { throw new Error('no AI') } } as unknown as Ai
const all = { warnings: true, medicines: true, reminders: true, results: true, visits: true, history: true }
const net = await cloud()
let server: Awaited<ReturnType<typeof net.up>> | null = null, now = '2026-12-29T10:30'
const open: { close(): void }[] = []
try {
  const up = async (port = 0) => server = await net.up(port)
  await up(); const port = server!.port
  const laptop = async (who: { is: string }, extra: Partial<Setup> = {}, dataDir = mkdtempSync(join(tmpdir(), 'medsis-online-'))) => {
    const b = await createBackend({ keychain, dataDir, resourcesDir: 'resources', ai, today: () => now.slice(0, 10), now: () => now, send: () => {}, port: 1, near: () => [], server: `http://127.0.0.1:${port}/some/folder`, ...extra, openUrl: u => void pickAccount(u, who.is) })
    open.push(b); return b
  }
  const facts = (b: Awaited<ReturnType<typeof laptop>>) => { const o = b.api.overview(); return { name: b.account.state().name, docs: o.docs.map(d => d.id), history: o.history, questions: o.questions.filter(q => q.source === 'you').map(q => q.text), contacts: o.contacts.map(c => [c.id, c.name, c.code]), episodes: o.episodes.map(e => [e.id, e.what]), chats: b.api.chats().map(c => [c, b.api.messages(c.id)]), taken: o.reminders.taken, own: o.reminders.own } }

  assert.equal(serverUrl('http://example.com'), null); assert.equal(serverUrl('https://example.com/medsis/'), 'https://example.com/medsis'); assert.equal(serverUrl(''), null); step('refuses a server without an encrypted connection')

  const me = { is: 'maya' }, a = await laptop(me)
  await a.call('signUp', ['Maya', 'tea-shop-2026', 'maya']); await a.call('saveEntry', [{ category: 'allergy', data: { what: 'Pollen-secret-word' } }]); await a.call('addQuestion', ['May I swim?']); await a.call('ask', [null, 'I feel dizzy'])
  assert.equal(a.api.online().linked, false); await a.sync(); assert.equal((await server!.query('SELECT count(*)::int AS n FROM users')).rows[0].n, 0); step('nothing is sent until she links Google')
  const away = a.call('linkGoogle', []); await a.call('signOut', []); await assert.rejects(away, /was locked/); assert.equal(a.api.online().linked, false); await a.call('signIn', ['tea-shop-2026']); step('locked while the browser is open: nothing is linked')
  let code = await a.call('linkGoogle', []) as string; assert.match(code, /^(\w{4}-){3}\w{4}$/); await a.sync(); assert.equal(a.api.online().state, 'synced')
  const everything = JSON.stringify((await server!.query("SELECT id, encode(data, 'escape') AS d FROM items")).rows) + JSON.stringify((await server!.query('SELECT wrapped FROM users')).rows)
  assert.ok(everything.length > 10000); assert.doesNotMatch(everything, /Pollen-secret-word|I feel dizzy|May I swim|@example|"history"|%PDF-1/i); assert.ok(!everything.includes(code.replaceAll('-', ''))); step('the database holds nothing readable')

  const b = await laptop(me); assert.deepEqual(await b.call('google', []), { next: 'restore', name: 'Maya' })
  await assert.rejects(b.call('restore', ['AAAA-BBBB-CCCC-DDDD']), /recovery code is not right/); assert.equal(b.account.state().state, 'new')
  await b.call('restore', [code]); assert.deepEqual(facts(b), facts(a)); assert.equal(facts(b).docs.length, 10); step('a new laptop gets everything back with Google and her code')

  await a.call('removePaper', [facts(a).docs[0]]); await b.call('saveEntry', [{ category: 'habit', data: { what: 'Walks' } }]); await b.call('rename', ['Maya R']); await b.call('tookDose', ['morning', true])
  await a.sync(); await b.sync(); await a.sync(); assert.deepEqual(facts(a), facts(b)); assert.equal(facts(a).docs.length, 9); assert.equal(facts(a).name, 'Maya R'); assert.equal(a.api.online().state, 'synced'); step('changes go both ways, deletions too')

  await server!.close(); server = null
  const t0 = performance.now()
  await a.call('saveEntry', [{ category: 'habit', data: { what: 'Tea' } }]); await a.call('ask', [null, 'I took my tablets']); a.api.overview(); const took = performance.now() - t0
  const e = facts(a).history[0]; await a.call('saveEntry', [{ ...e, data: { what: 'Pollen, older edit' } }]); await wait(20); await b.call('saveEntry', [{ ...e, data: { what: 'Pollen, newer edit' } }]); await b.call('saveEntry', [{ category: 'habit', data: { what: 'Reads' } }])
  await a.sync(); await b.sync(); assert.equal(a.api.online().state, 'offline'); assert.equal(b.api.online().state, 'offline'); assert.ok(took < 1500, `${took} ms`); step(`offline: everything still works (${Math.round(took)} ms for three things), and waits`)
  await up(port); await b.sync(); await a.sync(); await b.sync(); await a.sync(); assert.deepEqual(facts(a).history, facts(b).history); const said = JSON.stringify(facts(a).history); assert.match(said, /newer edit/); assert.match(said, /Tea/); assert.match(said, /Reads/); assert.doesNotMatch(said, /older edit/)
  assert.deepEqual(facts(a).chats, facts(b).chats); assert.equal((await server!.query('SELECT count(*)::int AS n FROM old_items')).rows[0].n, 1); step('back online: both laptops match, the newest edit wins, the older one is kept')
  const seq = async () => (await server!.query('SELECT sum(seq)::int AS n FROM users')).rows[0].n, quiet = await seq(); for (let i = 0; i < 3; i++) { a.api.overview(); await a.sync(); b.api.overview(); await b.sync() } assert.equal(await seq(), quiet); step('laptops at rest send nothing back and forth')

  // Family, over the internet only.
  const heard: Notice[] = [], hers: string[] = [], asha = await laptop({ is: 'asha' }, { notify: n => heard.push(n) })
  assert.deepEqual(await asha.call('google', []), { next: 'new', name: 'Asha' }); assert.match(await asha.call('signUp', ['Asha', '', 'patient']) as string, /-/); assert.equal(asha.account.state().password, false)
  await a.call('saveContact', [{ name: 'Asha', relation: 'Daughter', phone: '', shares: all }]); await a.sync(); const invite = facts(a).contacts[0][2] as string
  await a.call('ask', [null, 'I have chest pain']); const told = () => a.api.overview().episodes.find(x => x.urgent)!.told[0]; assert.equal(told().state, 'waiting'); await a.sync(); await a.sync(); assert.equal(told().state, 'waiting', 'on the server is not yet with her')
  await asha.call('addPerson', [invite, '']); assert.equal(asha.api.people()[0].update!.from, 'Maya R'); assert.ok(heard.some(n => n.title === 'Maya R may need help'))
  await a.sync(); assert.equal(told().state, 'reached'); const danger = a.api.overview().episodes.find(x => x.urgent)!
  await asha.call('replyTo', [asha.api.people()[0].id, `e${danger.id}`, 'I am calling you now']); await a.sync(); assert.equal(told().reply, 'I am calling you now'); assert.equal((await server!.query('SELECT count(*)::int AS n FROM replies')).rows[0].n, 0)
  await wait(2500); await b.sync(); assert.equal(b.api.overview().episodes.find(x => x.urgent)!.told[0].reply, 'I am calling you now'); void hers; step('a warning reaches family over the internet, and the answer comes back')
  const sealed = JSON.stringify((await server!.query("SELECT encode(data, 'escape') AS d FROM relay")).rows); assert.doesNotMatch(sealed, /chest pain|Maya R/i)
  await a.call('setOnlineFamily', [false]); await a.sync(); assert.equal((await server!.query('SELECT count(*)::int AS n FROM relay')).rows[0].n, 0); await asha.call('checkPeople', []); assert.match(asha.api.people()[0].problem, /Nothing has arrived/); assert.ok(asha.api.people()[0].update); step('turned off, nothing for family is left online')

  await a.call('signOut', []); await assert.rejects(a.call('overview', []), /sign in/); me.is = 'thief'; await assert.rejects(a.call('google', []), /not the Google account/); assert.equal(a.account.state().state, 'locked'); me.is = 'forged'; await assert.rejects(a.call('google', []), /did not accept/); me.is = 'maya'
  assert.equal((await a.call('google', []) as { next: string }).next, 'open'); await asha.call('signOut', []); await assert.rejects(asha.call('signIn', ['']), /not right/); step('only her own Google account unlocks it')

  const old = code; code = await a.call('newRecovery', ['tea-shop-2026']) as string; await a.sync()
  const c = await laptop(me); await c.call('google', []); await assert.rejects(c.call('restore', [old]), /not right/); await c.call('restore', [code]); assert.deepEqual(facts(c).history, facts(a).history); await c.call('signOut', []); await c.call('signIn', [code.toLowerCase()]); step('a new recovery code replaces the old one, and also unlocks without internet')
  const other = await laptop(me); await other.call('signUp', ['Hari', 'password-1-x', 'patient']); await assert.rejects(other.call('linkGoogle', []), /different Medsis record/); assert.equal(other.api.online().linked, false); step('two different records are never mixed')

  await assert.rejects(a.call('signOutOthers', ['wrong']), /not right/); await a.call('signOutOthers', ['tea-shop-2026']); await a.sync(); assert.equal(a.api.online().state, 'synced'); await b.sync(); assert.equal(b.api.online().linked, false); assert.equal(facts(b).docs.length, 9); await b.call('linkGoogle', []); step('a lost laptop can be cut off')
  await c.call('unlinkGoogle', []); await c.call('saveEntry', [{ category: 'habit', data: { what: 'Written while unlinked' } }]); await c.call('linkGoogle', []); await c.sync(); await a.sync(); assert.match(JSON.stringify(facts(a).history), /Written while unlinked/); step('unlinked for a while, then linked again: nothing is lost')
  await a.call('deleteOnline', ['tea-shop-2026']); assert.equal((await server!.query('SELECT (SELECT count(*) FROM items)::int AS n')).rows[0].n, (await server!.query("SELECT count(*)::int AS n FROM items JOIN users u ON u.id = user_id WHERE google_sub = 'asha'")).rows[0].n)
  await b.sync(); assert.equal(b.api.online().state, 'signed-out'); assert.equal(facts(b).docs.length, 9); assert.equal(facts(a).docs.length, 9); step('the online copy can be deleted; the laptops keep theirs')

  const dir = mkdtempSync(join(tmpdir(), 'medsis-online-')), hub = await createHub({ dataDir: dir, resourcesDir: 'resources', ai, today: () => now.slice(0, 10), now: () => now, send: () => {}, server: null }); open.push(hub)
  await assert.rejects(hub.call('google', []), /no online server/); await hub.call('signUp', ['Maya', 'tea-shop-2026', 'maya']); assert.equal((readdirSync(join(dir, 'papers'))).length, 10); assert.ok(readFileSync(join(dir, 'account.json'))); step('without any server, Medsis is complete')
  for (const [m, p, body] of [['POST', '/sync', '{}'], ['GET', '/relay', undefined], ['DELETE', '/me', undefined]] as const) assert.equal((await fetch(`http://127.0.0.1:${port}${p}`, { method: m === 'GET' ? m : 'POST', headers: { 'x-medsis-do': m }, body })).status, 401)
  let status = 0; for (let i = 0; i < 70 && status !== 429; i++) status = (await fetch(`http://127.0.0.1:${port}/login`, { method: 'POST', body: '{}' })).status; assert.equal(status, 429)
  step('the server gives nothing to someone who is not signed in'); console.log('all good')
} finally { for (const x of open) x.close(); await (server as { close(): Promise<void> } | null)?.close(); net.down() }
