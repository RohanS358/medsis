/** What Medsis does with a sentence, without any AI: it must understand, act, tell the truth about it, and never raise a false alarm. */
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import type { Ai } from '../src/main/ai.ts'
import { createBackend } from '../src/main/backend.ts'
import { DANGERS, isDanger, symptomsIn } from '../src/main/history.ts'
import { createHub } from '../src/main/people.ts'
import { keychain } from './app.ts'
import type { Notice } from '../src/main/reminders.ts'
import type { Account, Overview } from '../src/shared/types.ts'
import { forDoctor, story } from '../src/shared/episodes.ts'

const dir = () => mkdtempSync(join(tmpdir(), 'medsis-care-')), all = { warnings: true, medicines: true, reminders: true, results: true, visits: true, history: true }
let asked = 0, next: unknown[] = []
/** Any call to the AI that a test did not expect shows up in `asked`. */
const ai = { model: 'fake', status: async () => ({ state: 'ready', model: 'fake', vision: false, voice: false }), json: async () => { asked++; if (!next.length) throw new Error('no AI'); return next.shift() } } as unknown as Ai
const person = async (start = '2026-12-29T10:00', role: Account['role'] = 'maya') => {
  let t = start
  const seen: Notice[] = [], x = await createBackend({ dataDir: dir(), resourcesDir: 'resources', ai, today: () => t.slice(0, 10), now: () => t, send: () => {}, notify: n => seen.push(n) })
  await x.api.signUp('Maya', 'tea-shop-2026', role); after(() => x.close())
  return { ...x, seen, at: (n: string) => { t = n }, tick: () => { seen.length = 0; x.tick(); return seen.map(n => n.title) }, say: async (q: string) => { asked = 0; return x.api.messages(await x.api.ask(null, q)).at(-1)! } }
}

test('a greeting is greeted, and nothing friendly ever needs the AI', async () => {
  const m = await person()
  for (const q of ['hi', 'Hello!', 'namaste', 'good morning', 'how are you?', 'thank you', 'good night', 'ok', 'what can you do?', 'help', 'I feel good', 'I feel so-so', "I'm not feeling well", "I don't feel well", 'I feel lonely today', 'what should I do today?', 'make the letters bigger', 'open settings']) {
    const r = await m.say(q); assert.equal(r.kind, 'rule', q); assert.equal(asked, 0, q); assert.doesNotMatch(r.text, /outside what I know|only help/, q); assert.ok(r.text, q)
  }
  assert.equal(m.api.overview().history.length, 0); assert.equal(m.api.overview().episodes.length, 0)
  assert.ok((await m.say("I don't feel well")).quick!.length >= 6)
})
test('chest pain: help first, and everything else follows by itself', async () => {
  const m = await person(); m.api.saveContact({ name: 'Asha', relation: 'Daughter', phone: '9800000000', shares: all }); m.api.saveContact({ name: 'Ram', relation: 'Neighbour', phone: '', shares: { ...all, warnings: false } })
  const r = await m.say('I have pain in my chest since this morning'); assert.equal(r.kind, 'urgent'); assert.equal(asked, 0); assert.match(r.lines![0].text, /chest pain/i)
  let e = m.api.overview().episodes[0]; assert.equal(e.id, r.care); assert.deepEqual([e.what, e.urgent, e.since, e.at, e.times], ['Chest pain', true, 'this morning', '2026-12-29T10:00', 1])
  assert.deepEqual(e.told.map(t => [t.name, t.state]), [['Asha', 'off']], 'never says someone knows when they do not, and respects what she shares')
  m.api.answerEpisode(e.id, 'help', 'alone'); assert.equal(m.api.overview().episodes[0].next!.id, 'help', 'asked again while nobody answers')
  const order: string[] = []; while ((e = m.api.overview().episodes[0]).next) { order.push(e.next!.id); m.api.answerEpisode(e.id, e.next!.id, e.next!.answers[0].id) }
  assert.deepEqual(order, ['help', 'strength', 'length', 'doing', 'before'], 'help is first, and what she already said is not asked again')
  assert.equal(story(e), 'Started this morning. Mild. Lasts a moment. Came while resting. First time. Called for help.')
  assert.ok(m.api.overview().questions.some(q => /chest pain/.test(q.text)), 'on the list for the doctor'); assert.equal(m.api.overview().history[0].data.what, 'Chest pain')

  await m.say('my chest hurts'); assert.equal(m.api.overview().episodes.length, 1, 'said twice is still once')
  m.at('2026-12-29T10:09'); assert.deepEqual(m.tick(), []); m.at('2026-12-29T10:10'); assert.deepEqual(m.tick(), ['How are you now?']); assert.doesNotMatch(m.seen[0].body, /chest/); assert.deepEqual(m.tick(), [])
  const asha = () => m.api.previewUpdate(1).episodes[0]
  assert.equal(asha().quiet, false); m.at('2026-12-29T10:15'); assert.deepEqual(m.tick(), ['Are you all right?']); assert.equal(asha().quiet, true, 'her daughter sees that she did not answer')
  const top = () => m.api.overview().cards[0]
  assert.match(top().key, /^check:/); assert.ok(top().emergency); assert.equal(m.api.overview().cards.filter(c => c.level === 'urgent').length, 1, 'one warning, not two')
  assert.match(m.api.answerCard(top().key, 'still'), /call for help now/); assert.equal(m.api.overview().episodes[0].checkAt, '2026-12-29T10:35'); assert.match(top().key, /^alert:/)
  m.at('2026-12-29T10:35'); assert.match(m.api.answerCard(top().key, 'gone'), /tell a doctor/); assert.equal(m.api.overview().history[0].data.ongoing, 'No')
  assert.match(top().key, /^doctor:/); m.api.answerCard(top().key, 'notyet'); assert.ok(!top().key.startsWith('doctor:')); m.at('2026-12-29T13:36'); m.api.answerCard(top().key, 'yes'); assert.equal(m.api.overview().episodes[0].answers.doctor, 'yes')

  m.at('2026-12-31T20:00'); await m.say('chest pain again'); const again = m.api.overview().episodes; assert.equal(again.length, 2); assert.equal(again[1].times, 2); assert.equal(forDoctor(again, '2026-12-31')[0].often, '2 times since 29 December')
  assert.equal(m.api.overview().history.length, 1, 'one trouble, seen twice'); m.at('2026-12-31T20:05'); await m.say('the chest pain is gone'); assert.ok(m.api.overview().episodes[1].over)
})
test('words for danger, and words that are not', async () => {
  const m = await person()
  for (const [q, what] of [['I fainted in the shop', 'Fainted'], ['my face is drooping and my speech is slurred', 'Weakness on one side or slurred speech'], ["I can't move my left arm", null], ['I took too many tablets', 'Took too many tablets'], ['I fell and I cannot get up', 'Bad fall'], ['the bleeding will not stop, I am bleeding a lot', 'Heavy bleeding'], ['मेरो छाती दुख्यो', 'Chest pain'], ['help me!', 'Asked for help']] as const) {
    const r = await m.say(q); if (what) { assert.equal(r.kind, 'urgent', q); assert.equal(m.api.overview().episodes.at(-1)!.what, what, q) }
  }
  const n = m.api.overview().episodes.length
  for (const q of ['is chest pain dangerous?', 'my father has chest pain', 'What should I do if I have chest pain?']) { const r = await m.say(q); assert.equal(r.kind, 'urgent', q); assert.equal(r.care, undefined, q) }
  assert.equal(m.api.overview().episodes.length, n, 'a question, or someone else, is never written down as hers')
  for (const q of ['I had chest pain in July', 'no chest pain today', 'I fell asleep early', 'I took my tablets', 'my daughter fell in love', 'I am confused about my tablets', 'I am tired of cooking']) assert.notEqual((await m.say(q)).kind, 'urgent', q)
  assert.equal(m.api.overview().episodes.length, n)
  for (const d of DANGERS) { assert.ok(isDanger(d)); assert.equal(symptomsIn(`I have it now: ${d.toLowerCase()}`, [], [])[0]?.name, d, 'the button for it must set it off') }
})
test('dark thoughts are met with people, not with a form, and are kept private', async () => {
  const m = await person()
  for (const q of ['I want to die', "I don't want to live any more", 'I am going to kill myself']) { const r = await m.say(q); assert.equal(r.kind, 'urgent', q); assert.equal(r.call, 'talk'); assert.equal(r.care, undefined) }
  assert.equal(m.api.overview().episodes.length, 0); assert.equal((await m.say('will my cough die down')).call, undefined)
})
test('smaller troubles are written down, asked about again, and noticed when they return', async () => {
  const m = await person(), r = await m.say('I feel dizzy'); assert.equal(asked, 0); assert.equal(r.kind, 'rule'); assert.match(r.lines![0].text, /losartan can cause dizziness/i)
  assert.equal(m.api.overview().episodes[0].checkAt, '2026-12-29T18:00'); m.at('2026-12-29T18:00'); m.api.answerCard(m.api.overview().cards.find(c => c.key.startsWith('check:'))!.key, 'gone')
  for (const d of ['30', '31']) { m.at(`2026-12-${d}T09:00`); await m.say('dizzy again'); m.at(`2026-12-${d}T18:00`); m.api.answerCard(m.api.overview().cards.find(c => c.key.startsWith('check:'))!.key, 'gone') }
  assert.equal(m.api.overview().cards.find(c => c.key.startsWith('often:'))?.title, 'Dizziness: 3 times this week')
  assert.equal((await m.say('my knee hurts')).care, 4); assert.equal(m.api.overview().episodes.at(-1)!.what, 'Knee pain')
  assert.throws(() => m.api.answerEpisode(4, 'strength', 'made up'), /No such/); m.api.dropEpisode(4); assert.ok(!m.api.overview().history.some(e => e.data.what === 'Knee pain')); assert.equal(forDoctor(m.api.overview().episodes, '2026-12-31').length, 1)
})
test('tablets, numbers and several things in one breath, each with a way back', async () => {
  const m = await person('2026-12-29T08:40'); let r = await m.say('I took my tablets but my head hurts'); assert.equal(asked, 0)
  assert.deepEqual(m.api.overview().reminders.taken.toSorted(), ['meal1', 'morning']); assert.equal(r.done!.length, 2); assert.equal(m.api.overview().episodes[0].what, 'Headache')
  m.api.undo(r.id, 0); assert.equal(m.api.overview().reminders.taken.length, 1); assert.throws(() => m.api.undo(r.id, 0), /already/)
  r = await m.say('my pressure was 172/98 this morning'); assert.deepEqual([m.api.overview().history.at(-1)!.data.value, m.api.overview().history.at(-1)!.data.kind], ['172/98', 'Blood pressure']); assert.match(r.text, /higher than any reading in your papers/)
  await m.say('my sugar is 7.2'); assert.equal(m.api.overview().history.at(-1)!.data.value, '7.2'); await m.say('I weigh 66 kg'); assert.equal(m.api.overview().history.at(-1)!.data.kind, 'Weight')
  const n = m.api.overview().history.length; for (const q of ['I put 2 spoons of sugar in 10 cups of tea', 'What was my blood pressure on 12/11?', 'I take metformin 500 mg']) await m.say(q); assert.equal(m.api.overview().history.length, n)
  assert.match((await m.say('I forgot my morning tablet')).text, /Don't take double/); m.at('2026-12-29T08:59')
  r = await m.say('my tablets are running out'); m.api.confirm(r.id, true); assert.match(m.api.overview().reminders.own[0].text, /Get more/)
  r = await m.say('stop reminding me about tablets'); assert.equal(m.api.overview().reminders.settings.tablets, false)
  next = [{ tool: 'save_to_history' }, { category: 'habit', what: 'walk to the temple', detail: 'every day', when: '' }]; r = await m.say('I took my morning tablet, and I walk to the temple every day'); assert.equal(r.action?.state, 'waiting', 'the part rules did not know still reaches the AI'); assert.equal(r.done!.length, 1); next = []
})
test('the AI may suspect a danger, but only she makes it one', async () => {
  const m = await person(); next = [{ tool: 'how_i_feel' }, { category: 'symptom', what: 'standing on my upper body', detail: '', when: '' }, { like: 'Chest pain' }]
  const r = await m.say('someone is standing on my upper body'); assert.equal(r.kind, 'rule'); assert.equal(m.api.overview().episodes[0].urgent, false); assert.match(r.quick![0].ask, /chest pain/); next = []
  assert.equal((await m.say(r.quick![0].ask)).kind, 'urgent')
})
test('family by talking: added, told, and answered', async () => {
  const port = 26000 + Math.floor(Math.random() * 900), m = await person(); let r = await m.say("my daughter Asha's number is 9800000000"); assert.equal(m.api.overview().contacts.length, 0); m.api.confirm(r.id, true)
  const c = m.api.overview().contacts[0]; assert.deepEqual([c.name, c.relation, c.phone, c.shares.history], ['Asha', 'Daughter', '9800000000', false])
  r = await m.say('ask Asha to call me'); assert.equal(r.action!.after[0], '"Please call me"'); assert.equal(m.api.overview().notes.length, 0, 'nothing is sent without a yes'); m.api.confirm(r.id, true); assert.equal(m.api.overview().notes[0].told.state, 'off')
  assert.equal((await m.say('call my daughter')).call, 'family'); assert.match((await m.say('tell my son I am fine')).text, /don't know how to reach/)
  void port
})
test('an answer from the family comes back, and only a real one', async () => {
  const port = 26000 + Math.floor(Math.random() * 900), told: string[] = [], hers: string[] = [], base = { resourcesDir: 'resources', ai, today: () => '2026-12-29', now: () => '2026-12-29T10:00', send: () => {}, port }
  const m = await createBackend({ ...base, dataDir: dir(), notify: n => hers.push(`${n.title}: ${n.body}`) }), a = await createBackend({ ...base, dataDir: dir(), notify: n => told.push(n.title) }); after(() => { m.close(); a.close() })
  await m.api.signUp('Maya', 'tea-shop-2026', 'maya'); await a.api.signUp('Asha', 'far-away-daughter', 'patient'); m.api.saveContact({ name: 'Asha', relation: 'Daughter', phone: '1', shares: all }); await m.api.setSharing(true)
  await a.api.addPerson(m.api.overview().contacts[0].code, `127.0.0.1:${port}`); await m.api.ask(null, 'I have chest pain'); assert.equal(m.api.overview().episodes[0].told[0].state, 'waiting')
  await a.api.checkPeople(); assert.deepEqual(told, ['Maya may need help']); assert.equal(m.api.overview().episodes[0].told[0].state, 'reached')
  const id = a.api.people()[0].id; await assert.rejects(a.api.replyTo(id, 'e1', 'Send me money'), /No such reply/); await assert.rejects(a.api.replyTo(id, 'e99', 'I have seen it'), /did not take/)
  await a.api.replyTo(id, 'e1', 'I am calling you now'); assert.deepEqual(hers, ['Asha answered: I am calling you now']); assert.equal(m.api.overview().episodes[0].told[0].reply, 'I am calling you now'); assert.equal(a.api.people()[0].update!.episodes[0].reply, 'I am calling you now')
  assert.equal((await fetch(`http://127.0.0.1:${port}/reply/${'0'.repeat(32)}`, { method: 'POST', body: 'x' })).status, 404)
  told.length = 0; m.api.dropEpisode(1); await a.api.checkPeople(); assert.deepEqual(told, ['Maya: it was a mistake'])
})
test('one person per laptop, until they delete everything', async () => {
  const data = dir(), make = () => createHub({ keychain, dataDir: data, resourcesDir: 'resources', ai, today: () => '2026-12-29', now: () => '2026-12-29T10:30', send: () => {} })
  let h = await make(); const view = async () => await h.call('overview', []) as Overview, account = async () => await h.call('account', []) as Account
  assert.equal((await account()).state, 'new'); assert.equal(h.stayAwake(), false); await assert.rejects(h.call('signUp', ['Weak', 'short', 'patient']), /at least 8/)
  await h.call('signUp', ['Maya', 'tea-shop-2026', 'maya']); assert.equal((await view()).docs.length, 10); await assert.rejects(h.call('signUp', ['Hari', 'password-1-x', 'patient']), /already an account/)
  h.close(); h = await make(); assert.deepEqual([(await account()).state, (await account()).name], ['open', 'Maya'], 'still signed in after a restart')
  await h.call('signOut', []); await assert.rejects(h.call('deleteAccount', ['tea-shop-2026']), /sign in/); h.close(); h = await make(); assert.equal((await account()).state, 'locked')
  await h.call('signIn', ['tea-shop-2026']); await assert.rejects(h.call('deleteAccount', ['wrong-password']), /not right/); assert.equal((await view()).docs.length, 10)
  await h.call('deleteAccount', ['tea-shop-2026']); assert.equal((await account()).state, 'new'); await assert.rejects(h.call('overview', []), /sign in/); assert.ok(!existsSync(join(data, 'account.json')))
  await h.call('signUp', ['Hari', 'password-1-x', 'patient']); const o = await view(); assert.equal(o.docs.length, 0, 'nothing of hers is left'); assert.equal(o.history.length, 0); assert.equal(o.cards[0].key, 'setup:papers')
  await h.call('ask', [null, 'I have chest pain']); assert.equal((await view()).episodes[0].urgent, true, 'help does not depend on having papers'); assert.match((await view()).alerts[0].body, /not from your papers/)
  h.close()
})
test('questions about her tablets are answered from her tablets, never from her visit', async () => {
  const m = await person('2026-12-29T19:01'), said = async (q: string) => { const r = await m.say(q); assert.equal(asked, 0, `no AI: ${q}`); const t = [r.text, ...(r.lines ?? []).map(l => l.text)].join(' '); assert.doesNotMatch(t, /visit|Eat regular|Is it /i, q); return { ...r, t } }
  for (const q of ['what medicines do i have to eat?', 'what are my medicines', 'list my medicines', 'show my tablets', 'my medicines', 'medicines?', 'which pills do i need to eat today', 'what tablets am I on', 'Which tablets should I take now?', 'which medicines do i take']) {
    const r = await said(q); assert.match(r.t, /Atorvastatin 20 mg.*Losartan 50 mg.*Metformin 1000 mg/, q); assert.ok(r.lines![0].refs.length, q)
  }
  for (const q of ['when is my next medicine?', 'when is my next tablet', 'what is my next dose', 'which tablet is next']) { const r = await said(q); assert.match(r.t, /now.*7:00 pm: Metformin 1000 mg/i, q); assert.doesNotMatch(r.t, /Atorva|Losartan/, q); assert.ok(r.lines![0].refs.length, q) }
  assert.match((await said('when is my next losartan')).t, /tomorrow.*8:00 am: Losartan 50 mg/i)
  await m.say('I took my metformin'); assert.match((await said('when is my next medicine?')).t, /9:00 pm: Atorvastatin 20 mg/)
  const taken = (await said('have i taken my tablets?')).t; assert.match(taken, /7:00 pm: Metformin 1000 mg, ticked/); assert.match(taken, /8:00 am: Losartan 50 mg, not ticked/); assert.match(taken, /don't take it again/i)
  assert.match((await said('which tablets have i taken today')).t, /ticked/); m.at('2026-12-29T21:05'); assert.match((await m.say('ive taken my tablets')).text, /Well done/)
  m.at('2026-12-29T23:30'); assert.match((await said('when is my next medicine?')).t, /tomorrow.*8:00 am: Losartan/i, 'one from hours ago is never called next')
  for (const q of ['when should I eat my medicine', 'what time should i take my tablets?', 'when do i take my medicines']) assert.match((await said(q)).t, /8:00 am: Losartan.*8:30 am: Metformin.*7:00 pm: Metformin.*9:00 pm: Atorvastatin/, q)
  for (const q of ['which tablets are for the night?', 'what medicine do i eat at night']) { const r = await said(q); assert.match(r.t, /Atorvastatin/, q); assert.doesNotMatch(r.t, /Losartan|Metformin/, q) }
  assert.match((await said('do i have any medicine tonight?')).t, /Metformin.*Atorvastatin/); assert.match((await said('what medicine do i eat in the afternoon')).t, /no tablets/i)
  assert.match((await m.say('what if i miss a tablet')).text, /Don't take double/); assert.equal(asked, 0)
  const why = async (q: string) => { const r = await said(q); return r.lines!.map(l => l.text.split(' ')[1]).join() }
  assert.equal(await why('which medicine is for my blood pressure'), 'losartan'); assert.equal(await why('what tablet is for sugar?'), 'metformin'); assert.equal(await why('which tablet do I take for cholesterol'), 'atorvastatin')
  const old = (await said('what medicine did i stop')).t; assert.match(old, /Amlodipine \(stopped/); assert.doesNotMatch(old, /Metformin/i)
  // Not plain questions about the list: these must not be caught by it.
  assert.match((await m.say('When is my next appointment?')).lines![0].text, /9 February/)
  for (const q of ['do i have to take my medicines?', 'should I stop my medicines', 'can i eat my medicines with milk', 'what medicines should i stop', 'I take medicines', 'which tablets does my mother take']) { const r = await m.say(q); assert.ok(asked > 0, `left to the AI: ${q}: ${r.text}`) }
})
test('someone with no papers is told so when they ask about tablets', async () => {
  const m = await person('2026-12-29T10:00', 'patient')
  for (const q of ['when is my next medicine?', 'what are my medicines', 'have i taken my tablets?']) assert.match((await m.say(q)).text, /None of your papers lists a medicine/, q)
})
