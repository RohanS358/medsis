/** Everything behind the interface. Plain Node, so it can be tested without opening a window. */
import { createHash } from 'node:crypto'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { Alert, Api, CareView, Category, Contact, Doc, Done, Message, Overview, Ref, ReminderSettings, Shares, Stream, Told, Update } from '../shared/types.ts'
import { addDays, human, localMinute, sign } from '../shared/dates.ts'
import { isLook } from '../shared/looks.ts'
import { alertKey, isQuiet, minutesBetween, nextCheck, nextQuestion, plusMinutes, validAnswer } from '../shared/episodes.ts'
import { answer, doctor, explainPaper, readOwnWords, type Reply, type World } from './answer.ts'
import { suspect, toBeSure } from './tools.ts'
import { inEnglish, isNepali } from './asked.ts'
import type { Ai } from './ai.ts'
import { danger, DARK_WORDS, type Act, type Felt } from './companion.ts'
import { loadCore } from './core.ts'
import { openDb } from './db.ts'
import { dark } from './harm.ts'
import { buildFacts, changedSince } from './facts.ts'
import { findAlerts, judgeStrip, suggest, summary } from './history.ts'
import { openAccount, inviteCode, plainCode, readable } from './account.ts'
import { addressee, buildUpdate, CODE_LENGTH, find, homeAddress, openUpdate, PORT, REPLIES, sealUpdate, sendReply, sendSeen, startSharing } from './family.ts'
import { Answer, createOnline, unwrapKey, wrapKey, type Login } from './online.ts'
import { readPaper, together } from './pdf.ts'
import { COPY_PROMPT, readPhotoText, tidy } from './photo.ts'
import { buildRecord } from './record.ts'
import { progress } from './game.ts'
import { fasting, habitFor, readAdvice } from './advice.ts'
import { list } from './saying.ts'
import { sentences, spellMedicines } from './speech.ts'
import { lock, nameFor, unlock, writeSafely, type Keychain } from './vault.ts'
import { cards, feelingsFor, type Moment } from './care.ts'
import { DEFAULTS, due, slots, withDefaults, type Notice } from './reminders.ts'

export interface Setup { dataDir: string; resourcesDir: string; ai: Ai; today: () => string; send: (s: Stream) => void; /** True while nobody can see the window: the AI is not loaded then. */ hidden?: () => boolean; now?: () => string; notify?: (n: Notice) => void; atLogin?: { can?: boolean; get(): boolean; set(on: boolean): void }; pickFiles?: () => Promise<string[]>; savePdf?: Api['savePdf']; saveFile?: (bytes: Buffer, name: string) => Promise<boolean>; pickUpdate?: () => Promise<Buffer | null>; port?: number; /** This laptop's own addresses at home. Tests give their own. */ near?: () => string[]; speak?: (sentences: string[]) => void; /** Missing when the speech model is not there. */ listen?: { start(heard: (text: string, done: boolean, failed?: boolean) => void): void; stop(): void }; /** Address of the online server, if there is one. */ server?: string | null; openUrl?: (url: string) => void; comeBack?: () => void; /** Without one, the password is asked at every start. */ keychain?: Keychain | null }

/** Everything except deleting the account, which is the job of people.ts. */
export type Own = Omit<Api, 'deleteAccount'>

/** Raise it when explainPaper changes, so that what was saved before is worked out again. 2: abnormal results were called usual, and papers without headings came out empty. */
const EXPLAINED = 2
const MAX_PAPER = 30e6, TOO_LARGE = 'This file is too large or empty'
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const CATEGORIES: Category[] = ['illness', 'allergy', 'medicine', 'family', 'symptom', 'habit', 'reading']
const text = (v: unknown, max = 2000) => { if (typeof v !== 'string') throw new Error('Expected text'); return v.trim().slice(0, max) }

export async function createBackend(o: Setup) {
  const papersDir = join(o.dataDir, 'papers')
  mkdirSync(o.dataDir, { recursive: true, mode: 0o700 })
  const account = await openAccount(join(o.dataDir, 'account.json'), Date.now, o.keychain)

  const core = loadCore(join(o.resourcesDir, 'core.wasm'))
  const db = openDb()
  /** As each paper reads by itself, and as they read together. */
  let kept: Doc[] = [], docs: Doc[] = []
  /** Each paper is one locked file whose name says nothing. */
  const files = new Map<string, { file: string; path: string }>()
  const paperId = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex').slice(0, 12)
  const freeName = (name: string) => { const used = new Set([...files.values()].map(f => f.file)); let target = name; for (let n = 2; used.has(target); n++) target = name.replace(/(\.\w+)?$/, ` (${n})$1`); return target }
  function readKept(path: string): { file: string; bytes: Buffer; text: string | null } {
    const b = unlock(account.key()!, readFileSync(path), 'medsis-paper-v1:' + basename(path)), head = b.readUInt32BE(0)
    return { ...JSON.parse(b.subarray(4, 4 + head).toString('utf8')), bytes: b.subarray(4 + head) }
  }
  /** What she should know when a new paper could not be used fully. Silence would look like "all is well". */
  function unsureOf(d: Doc): string {
    if (!d.personal) return 'I saw no patient name on it, so I keep it as general reading. Nothing in it changes your medicines or results.'
    if (!d.date) return "I couldn't find a date I am sure of, so I added it to your papers but not to your medicines or results."
    const r = buildRecord([d], o.today()), sure = d.unsure ? `I read its date as ${human(d.date)}. If that is wrong, please remove it, as the newest dose is the one I show. ` : ''
    return sure + (r.medicines.length || r.series.length || r.allergies.length || r.upcoming.length ? '' : 'I kept it, but I found no medicines or results in it that I am sure of. Please read it yourself.')
  }
  function dropPaper(docId: string) {
    const f = files.get(docId)
    if (!f) return
    rmSync(f.path); files.delete(docId); kept = kept.filter(d => d.id !== docId); docs = together(kept); db.forgetExplanation(docId)
  }
  /** `text` is what she checked on a photo. Returns null if the paper is already here. Nothing is stored unless it can be read. */
  async function keepPaper(name: string, bytes: Buffer, text: string | null, stored?: string): Promise<Doc | null> {
    const id = paperId(bytes)
    if (files.has(id)) return null
    const file = freeName(name), doc = text !== null ? readPhotoText(text, id, file) : await readPaper(new Uint8Array(bytes), id, file)
    if (files.has(id)) return null
    const path = stored ?? join(papersDir, nameFor(account.key()!, id) + '.sealed')
    if (!stored) { const head = Buffer.from(JSON.stringify({ file, text })), size = Buffer.alloc(4); size.writeUInt32BE(head.length); mkdirSync(papersDir, { recursive: true, mode: 0o700 }); writeSafely(path, lock(account.key()!, Buffer.concat([size, head, bytes]), 'medsis-paper-v1:' + basename(path))) }
    files.set(id, { file, path })
    kept.push(doc); docs = together(kept)
    return docs.find(d => d.id === id)!
  }
  async function addPdf(from: string, read: () => Buffer): Promise<{ added: number; problems: string[] }> {
    const name = from.replace(/(\.pdf)?$/i, '.pdf')
    try {
      const d = await keepPaper(name, read(), null)
      if (!d) return { added: 0, problems: [`${name} is already here.`] }
      db.mark('paper', paperKey(d.id)); const say = unsureOf(d)
      return { added: 1, problems: say ? [`${name}: ${say}`] : [] }
    } catch (e) { return { added: 0, problems: [`${name}: ${(e as Error).message}`] } }
  }
  /** Maya's ten papers are put in place when she makes her account. Anyone else starts empty. */
  async function loadPapers() {
    const first = !existsSync(papersDir), odd = (e: Error) => console.error('paper:', e.message)
    if (first) {
      mkdirSync(papersDir, { mode: 0o700 })
      if (account.state().role === 'maya') for (const f of readdirSync(join(o.resourcesDir, 'documents')).sort()) await keepPaper(f, readFileSync(join(o.resourcesDir, 'documents', f)), null).catch(odd)
      return
    }
    const there = readdirSync(papersDir).sort()
    for (const f of there.filter(f => f.endsWith('.sealed'))) try { const p = readKept(join(papersDir, f)); await keepPaper(p.file, p.bytes, p.text, join(papersDir, f)) } catch (e) { odd(e as Error) }
    // From before the disk was locked. The open file goes only once the locked one can be read back.
    for (const f of there.filter(f => /\.(pdf|jpg)$/i.test(f))) try {
      const bytes = readFileSync(join(papersDir, f)), words = join(papersDir, f + '.txt'), text = /\.jpg$/i.test(f) ? readFileSync(words, 'utf8') : null
      await keepPaper(f, bytes, text); const back = readKept(files.get(paperId(bytes))!.path)
      if (!back.bytes.equals(bytes) || back.text !== text) throw new Error('could not be read back')
      rmSync(join(papersDir, f)); rmSync(words, { force: true })
    } catch (e) { odd(e as Error) }
  }
  /** Her records open only when the key is there: from the keychain at the start, or from her password. */
  let ready = false
  const sealed = join(o.dataDir, 'medsis.sealed'), isNew = account.state().state === 'new'
  async function openRecords() {
    if (ready || !account.key()) return
    if (isNew && existsSync(sealed)) renameSync(sealed, `${sealed}.lost-${Date.now()}`) // its account is gone, and with it the key
    db.attach(sealed, account.key()!, join(o.dataDir, 'medsis.db'))
    await loadPapers()
    ready = true
    if (db.setting('sharing', false)) await share(true).catch(e => console.error('sharing:', e.message))
  }

  /** After her password. If the records can't be opened she stays outside: inside, she would write things down that are never saved. */
  const openOrLock = async () => { try { await openRecords() } catch (e) { account.signOut(); throw e } }

  function world(): World {
    const entries = db.entries(), record = buildRecord(docs, o.today()), today = o.today()
    return { docs, record, entries, core, today, advice: readAdvice(record, docs, today, db.answers()), now: clock(), facts: buildFacts(record, docs, entries, today), me: { name: account.state().name, mood: db.answers().get(`feel:${clock().slice(0, 10)}`)?.answer ?? '', settings: settings(), taken: db.taken(clock().slice(0, 10)), contacts: db.contacts(), episodes: db.episodes(), own: db.reminders() } }
  }

  function questionsFor(w: World, alerts: Alert[]) {
    const out: { key: string; text: string; why: string; ref: Ref | null }[] = []
    for (const a of alerts) if (a.ask) out.push({ key: 'h:' + a.ask, text: a.ask, why: `From your history: ${a.title}`, ref: a.refs[1] ?? a.refs[0] })
    for (const x of w.record.listed) out.push({ key: 'listed-' + x.name, text: `Should I be taking ${x.name.toLowerCase()} ${x.text}?`, why: `A paper of ${human(x.date)} lists it, but none shows a doctor prescribing it`, ref: x.ref })
    for (const d of w.record.disagreements) out.push({ key: d.id, text: d.ask, why: d.title, ref: d.a.ref })
    const find = (re: RegExp) => docs.flatMap(d => d.sections.flatMap(s => s.passages)).findLast(p => re.test(p.text))
    const from = (key: string, re: RegExp, q: string, why: string) => { const p = find(re); if (p) out.push({ key, text: q, why, ref: { kind: 'paper', docId: p.docId, lines: p.lines, quote: p.text } }) }
    for (const s of w.record.series) if (s.doctorSays && /still above target/i.test(s.doctorSays.text)) out.push({ key: 'above-' + s.key, text: `My ${s.label} was still above target. Has the new dose helped?`, why: `The last visit note says so`, ref: s.doctorSays.ref })
    from('target', /agree a target/i, 'What are my targets for blood sugar, blood pressure and cholesterol?', 'Your papers mention targets but never give the numbers')
    from('pneumonia', /Pneumonia vaccine to be discussed/i, 'Should I have the pneumonia vaccine?', 'Mentioned in September and November, but not given')
    const urine = w.record.upcoming.find(u => u.id === 'urine')
    const visit = w.record.upcoming.find(u => u.id === 'visit' && u.date >= w.today), food = slots(w.record, settings()).slots.find(s => s.food.length && s.part === 'morning')
    // Two papers that are each right, and together leave her guessing on the morning itself.
    if (visit && fasting(visit) && food) out.push({ key: 'fasting:' + visit.date, text: `Before my fasting blood test, should I wait with my morning ${list(food.food.map(x => x.split(' ')[0].toLowerCase()))}?`, why: 'Your papers say not to eat before the test, and to take it with meals. Ask the clinic by phone before that day', ref: visit.ref })
    if (urine) out.push({ key: 'urine', text: 'Is my yearly urine test for kidneys due now?', why: urine.note, ref: urine.ref })
    return out
  }

  const clock = o.now ?? (() => localMinute()), settings = (): ReminderSettings => withDefaults(db.setting<Partial<ReminderSettings>>('reminders', {}))
  /** Each disagreement with its question for the doctor. She may have taken that off her list, put it back by hand, or ticked it. */
  const asked = (w: World) => { const list = db.questions(); return w.record.disagreements.map(d => ({ ...d, question: list.find(q => q.key === d.id || q.text === d.ask) ?? null })) }
  const moment = (w: World, alerts: Alert[]): Moment => ({ now: clock(), record: { ...w.record, disagreements: asked(w).filter(d => !d.question?.done) }, settings: settings(), taken: db.taken(clock().slice(0, 10)), own: db.reminders(), entries: w.entries, alerts, strips: db.strips().length, episodes: db.episodes(), contacts: db.contacts(), people: api.people(), canStart: !!o.atLogin?.can && !o.atLogin.get(), advice: w.advice, habit: habitFor(w.advice, docs, db.answers()), answers: db.answers() })
  const cardsNow = () => { const w = world(); return cards(moment(w, findAlerts(core, w.entries, w.record, docs))) }
  const contactAsked = (id: string) => db.contacts().find(c => addressee(c.code) === id)
  function updateFor(id: number) {
    const c = db.contacts().find(x => x.id === id), now = clock(), minute = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
    if (!c) throw new Error('No such contact')
    const all = view(), missed = all.reminders.slots.filter(s => minute(now.slice(11)) - minute(s.time) > 60 && !all.reminders.taken.includes(s.id)).map(s => s.id)
    return buildUpdate(all, c, account.state().name, now, new Map([...db.told()].filter(([k]) => k.startsWith(`${id}:`)).map(([k, v]) => [k.slice(`${id}:`.length), v.reply])), missed)
  }
  let stopSharing: (() => void) | null = null
  /** Updates given out over the Wi-Fi and not confirmed yet. Each is confirmed once, so a repeated receipt does nothing. */
  const out = new Map<string, { to: number; items: string[] }>()
  async function share(on: boolean) {
    if (!on) { stopSharing?.(); stopSharing = null; return }
    stopSharing ??= await startSharing({
      update(id) {
        const c = contactAsked(id)
        if (!c) return null
        // Handed out is not arrived: anyone on the Wi-Fi can ask, and the connection may break. It counts once their app confirms it.
        const u = updateFor(c.id), version = randomBytes(16).toString('hex')
        out.set(version, { to: c.id, items: itemsOf(u) }); if (out.size > 200) out.delete(out.keys().next().value!)
        return sealUpdate({ ...u, version }, c.code)
      },
      reply: takeReply, seen: takeSeen,
    }, o.port ?? PORT)
  }
  const itemsOf = (u: Update) => [...u.episodes.map(e => `e${e.id}`), ...u.notes.map(n => `n${n.id}`)]
  /** Their copy of Medsis really has it now. */
  function arrived(contactId: number, items: string[]) {
    db.contactSeen(contactId)
    if (items.map(item => db.markTold(item, contactId, clock())).some(Boolean)) o.send({ type: 'changed' })
  }
  function takeSeen(id: string, sealed: Buffer): boolean {
    const c = contactAsked(id)
    if (!c) return false
    const { version } = openUpdate<{ version: string }>(sealed, c.code, 'seen'), given = out.get(version)
    if (given?.to !== c.id) return false
    out.delete(version); arrived(c.id, given.items)
    return true
  }
  function takeReply(id: string, sealed: Buffer): boolean {
    const c = contactAsked(id)
    if (!c) return false
    const { item, words } = openUpdate<{ item: string; words: string }>(sealed, c.code, 'reply'), known = db.told().get(`${c.id}:${item}`)
    if (!REPLIES.includes(words) || (!known && !itemsOf(updateFor(c.id)).includes(item))) return false
    if (!known) arrived(c.id, [item]) // an answer proves that they have it, also from an update sent as a file
    if (known?.reply !== words) { db.saveReply(item, c.id, words); o.notify?.({ key: `reply:${item}`, title: `${c.name} answered`, body: words, page: 'home' }); o.send({ type: 'nudge', title: `${c.name} answered`, body: words, page: 'home' }); o.send({ type: 'changed' }) }
    return true
  }

  // ---------- online, only if she linked a Google account ----------
  const familyOnline = () => db.setting('familyOnline', true)
  const paperKey = (id: string) => JSON.stringify([id])
  const online = createOnline({
    server: o.server ?? null, openUrl: o.openUrl, db, cloud: account.cloud, saveCloud: account.saveCloud, changed: () => o.send({ type: 'changed' }), after: relay,
    readOther(tbl, key) {
      if (tbl === 'account') { const { name } = account.state(); return { name } }
      const f = files.get(JSON.parse(key)[0])
      if (!f) return null
      const p = readKept(f.path)
      return { file: p.file, bytes: p.bytes.toString('base64'), text: p.text }
    },
    async applyOther({ tbl, key, row }) {
      if (tbl === 'account') { if (row?.name) account.rename(row.name); return }
      if (tbl !== 'paper') return
      const id = JSON.parse(key)[0] as string
      if (!row) return dropPaper(id)
      if (files.has(id)) return
      const name = basename(String(row.file)).replace(/[^\p{L}\p{N} ._()-]/gu, '_')
      if (/\.(pdf|jpg)$/i.test(name)) await keepPaper(name, Buffer.from(row.bytes, 'base64'), row.text === null ? null : String(row.text)).catch(e => console.error('paper:', e.message))
    },
  })
  /** What waits online for each contact: sealed with their code, and replaced when something changed or after a quarter of an hour. */
  const left = new Map<string, { same: string; at: number }>(), holds = new Map<string, string[]>()
  async function relay() {
    const there = await online.ask<{ updates: { addr: string; version: string; fetched: string | null }[]; replies: { id: string; addr: string; data: string }[] }>('GET', '/relay')
    const people = familyOnline() ? db.contacts() : []
    for (const c of people) { const items = holds.get(there.updates.find(x => x.addr === addressee(c.code))?.fetched ?? ''); if (items) { arrived(c.id, items); for (const [v, i] of holds) if (i === items) holds.delete(v) } }
    for (const r of there.replies) { let taken = false; try { taken = takeReply(r.addr, Buffer.from(r.data, 'base64')) } catch { /* damaged: the server lets go of it after 30 days */ } if (taken) await online.ask('DELETE', `/replies/${r.id}`) }
    for (const x of there.updates) if (!people.some(c => addressee(c.code) === x.addr)) await online.ask('DELETE', `/relay/${x.addr}`)
    for (const c of people) {
      const addr = addressee(c.code), u = updateFor(c.id), same = createHash('sha256').update(JSON.stringify({ ...u, at: '' })).digest('hex'), was = left.get(addr)
      if (was?.same === same && Date.now() - was.at < 15 * 60000 && there.updates.some(x => x.addr === addr)) continue
      const version = randomBytes(16).toString('hex')
      await online.ask('PUT', `/relay/${addr}`, { version, data: sealUpdate(u, c.code).toString('base64') })
      left.set(addr, { same, at: Date.now() }); holds.set(version, itemsOf(u))
      if (holds.size > 200) holds.delete(holds.keys().next().value!)
    }
  }
  /** On the family side. Says so to the server only after it could be opened. */
  async function collect(code: string): Promise<Update> {
    const r = await online.ask<{ version: string; data: string }>('GET', `/relay/${addressee(code)}`).catch(e => { throw e instanceof Answer && e.status === 404 ? new Error('Nothing has arrived yet') : e })
    const u = openUpdate(Buffer.from(r.data, 'base64'), code)
    await online.ask('PUT', `/relay/${addressee(code)}/seen`, { version: r.version })
    return u
  }
  /** The home network first, as it is the quickest; then the internet. `everyone`: also search the home for them. */
  const newest = (address: string, code: string, everyone: boolean) => find(code, address, everyone, o.near?.(), o.port ?? PORT).catch(async e => { if (online.live()) return { address: '', update: await collect(code) }; throw e })
  /** Starts sending this record. Her key is made here, and leaves only in a box that her recovery code opens. */
  async function startOnline(p: Login, code: string) {
    const key = randomBytes(32).toString('hex'), { name, role } = account.state()
    account.saveCloud({ user: p.user, email: p.email, token: p.token, key, wrapped: await wrapKey(key, code, { name, role }), unsent: 'first' })
    db.startSync(true); db.mark('account', '[]'); for (const id of files.keys()) db.mark('paper', paperKey(id))
    void online.sync()
  }
  /** A new recovery code must open the online copy too. */
  async function newCode(code: string) { const c = account.cloud(); if (c) { const { name, role } = account.state(); account.saveCloud({ wrapped: await wrapKey(c.key, code, { name, role }), unsent: c.unsent ?? 'again' }); void online.sync() } return code }
  /** Another laptop linked this Google account first, so the record there is not this one. */
  const clash = (p: Login) => { const c = account.cloud(); return c?.unsent === 'first' && !!p.wrapped && p.wrapped !== c.wrapped }
  let arriving: Login | null = null // who Google said is here, before there is an account on this laptop

  // ---------- what follows when she says something is wrong ----------
  /** Honest about each person: it arrived, it has not yet, or it can't from here. */
  function toldAbout(item: string, people: Contact[]): Told[] {
    const told = db.told()
    return people.map(c => { const t = told.get(`${c.id}:${item}`); return { name: c.name, phone: c.phone, state: t ? 'reached' as const : stopSharing || (online.live() && familyOnline()) ? 'waiting' as const : 'off' as const, reply: t?.reply ?? '' } })
  }
  function careViews(): CareView[] {
    const all = db.episodes(), people = db.contacts()
    return all.map(e => ({ ...e, next: e.answers.mistake ? null : nextQuestion(e), told: toldAbout(`e${e.id}`, people.filter(c => e.urgent ? c.shares.warnings : c.shares.history)), times: all.filter(x => x.what === e.what && !x.answers.mistake && x.id <= e.id).length }))
  }
  function startEpisode(f: Felt, alone: boolean): number {
    const now = clock(), open = db.episodes().findLast(e => e.what === f.what && !e.over && minutesBetween(e.at, now) < 360)
    if (open) { db.saveEpisode({ ...open, checkAt: alone ? nextCheck(open, now) : null }); return open.id } // said twice is still once
    const old = db.entries().find(e => e.category === 'symptom' && e.data.what === f.what), when = /^(|just now|today)$/.test(f.since) ? human(now.slice(0, 10)) : f.since
    const entryId = f.what === 'Asked for help' ? null : old ? db.saveEntry({ ...old, data: { ...old.data, when, ongoing: 'Yes' } }) : db.saveEntry({ category: 'symptom', data: { what: f.what, when, ongoing: 'Yes' } })
    // Two troubles told in one breath are looked in on together, with the first.
    return db.addEpisode({ entryId, what: f.what, urgent: f.urgent, at: now, said: f.said, since: f.since, checkAt: alone ? nextCheck({ urgent: f.urgent, checks: [] }, now) : null })
  }
  function finish(id: number, extra: Record<string, string> = {}) {
    const now = clock(), all = db.episodes(), it = all.find(e => e.id === id)
    if (!it) throw new Error('No such entry')
    for (const e of all.filter(e => e.id === id || (!e.over && e.at === it.at && !e.checkAt))) {
      db.saveEpisode({ ...e, answers: { ...e.answers, ...extra }, checkAt: null, over: e.over ?? now })
      const entry = db.entries().find(x => x.id === e.entryId)
      if (entry && !db.episodes().some(x => x.entryId === e.entryId && !x.over)) db.saveEntry({ ...entry, data: { ...entry.data, ongoing: 'No' } })
    }
  }
  /** Carries out what she said, and says what was done, each with a way back. */
  function carryOut(acts: Act[]): { done: Done[]; alerts: Alert[] } {
    const done: Done[] = [], alerts: Alert[] = [], now = clock(), day = now.slice(0, 10)
    for (const a of acts) {
      if (a.do === 'tick') { const s = api.overview().reminders.slots.find(x => x.id === a.slot)!, was = db.taken(day).includes(a.slot); db.setTaken(day, a.slot, a.taken); done.push({ icon: sign(s), text: `Ticked: ${s.medicines.join(' and ')}`, undo: { do: 'dose', slot: a.slot, day, was } }) }
      else if (a.do === 'reading') {
        api.saveEntry({ category: 'reading', data: { kind: a.kind, value: a.value, when: day, note: a.note ?? '' } })
        const e = db.entries().at(-1)!, alert = findAlerts(core, [e], buildRecord(docs, o.today()), docs)[0]
        done.push({ icon: 'chart', text: `Saved: ${a.kind.toLowerCase()} ${a.value}`, undo: { do: 'entry', id: e.id } }); if (alert) alerts.push(alert)
      }
      else if (a.do === 'mood') { db.saveAnswer(`feel:${day}`, a.mood, now); if (a.quiet) db.saveAnswer(`where:${day}`, 'talk', now) }
      else if (a.do === 'tablets') { const was = settings().tablets; api.setReminders({ ...settings(), tablets: a.on }); done.push({ icon: 'bell', text: a.on ? 'Tablet reminders are on' : 'Tablet reminders are off', undo: { do: 'tablets', was } }) }
      else if (a.do === 'look') o.send({ type: 'look', size: a.size, theme: a.theme })
      else finish(a.id)
    }
    return { done, alerts }
  }

  /** Take in an update from someone who shares theirs, and tell them about anything new and important. */
  function receive(id: number, u: Update) {
    const old = db.people().find(p => p.id === id)?.update
    if (old && u.at < old.at) throw new Error(`You already have a newer update, from ${human(old.at.slice(0, 10))} at ${old.at.slice(11)}`)
    db.receive(id, u, '')
    const shown = db.shown(), day = u.at.slice(0, 10), tell = (key: string, title: string, body: string, page: Notice['page'] = 'family') => { const k = `family:${id}:${key}`; if (!shown.has(k)) { db.markShown(k); o.notify?.({ key: k, title, body, page }) } }
    // Details stay inside the app: others may see the screen.
    for (const e of (u.episodes ?? []).filter(e => e.urgent && !e.mistake)) {
      tell(`urgent:${e.id}:${e.at}`, e.over ? `${u.from} was unwell` : `${u.from} may need help`, e.over ? 'It has passed. Open Medsis to see, and give them a call.' : 'A warning sign was written in Medsis. Please call now.', 'home')
      if (e.quiet) tell(`quiet:${e.id}`, `No answer from ${u.from}`, 'Medsis asked how they are and got no reply. Please call now.', 'home')
    }
    for (const e of (u.episodes ?? []).filter(e => e.mistake && shown.has(`family:${id}:urgent:${e.id}:${e.at}`))) tell(`mistake:${e.id}`, `${u.from}: it was a mistake`, 'The warning was taken back.')
    for (const n of u.notes ?? []) tell(`note:${n.id}:${n.at}`, `A message from ${u.from}`, 'Open Medsis to read it.')
    for (const a of u.alerts) tell(`alert:${a.title}`, `Something to check with ${u.from}`, 'Open Medsis to see what it is.')
    for (const d of u.doses ?? []) if (d.state === 'missed') tell(`missed:${day}:${d.name}`, `${u.from}: tablets not ticked`, `${d.name}, ${d.time}. It may only be the tick that was forgotten.`)
  }
  /** Kept here first, confirmed after. */
  const keep = (p: { id: number; address: string; code: string }, { address, update: u }: { address: string; update: Update }) => {
    receive(p.id, u)
    if (address && address !== p.address) db.addPerson(p.code, address)
    return u.version && address ? sendSeen(address, p.code, u.version) : undefined
  }
  let checking: Promise<void> | null = null, lastCheck = 0, searched = 0, closed = false
  /** `now`: someone is waiting. Otherwise the whole home is searched only every five minutes. */
  async function checkPeople(now = false): Promise<void> {
    while (checking) { await checking; if (!now) return }
    const everyone = now || Date.now() - searched > 5 * 60000
    if (everyone) searched = Date.now()
    checking = (async () => {
      for (const { id, address, code } of db.people()) try {
        const got = await newest(address, code, everyone)
        if (closed) return
        const p = db.people().find(x => x.id === id) // she may have removed them meanwhile
        if (p?.update && got.update.at < p.update.at) db.receive(id, null, ''); else if (p) await keep(p, got)
      } catch (e) { if (closed) return; db.receive(id, null, (e as Error).message) }
    })().finally(() => { checking = null; o.send({ type: 'changed' }) })
    return checking
  }

  /** Called every half minute. */
  function tick() {
    if (!ready) return
    online.tick()
    if (db.people().length && Date.now() - lastCheck > 25000) { lastCheck = Date.now(); checkPeople().catch(e => console.error('family:', e.message)) }
    const now = clock(), day = now.slice(0, 10), shown = db.shown()
    // Looking in again. For a danger sign it asks twice, and then her family sees that she did not answer.
    for (const e of db.episodes()) if (!e.over && e.checkAt && e.checkAt <= now) for (const [key, title] of [[`check:${e.id}:${e.checkAt}`, 'How are you now?'], ...isQuiet(e, now) ? [[`quiet:${e.id}:${e.checkAt}`, 'Are you all right?']] : []]) if (!shown.has(key)) {
      db.markShown(key); o.notify?.({ key, title, body: 'Tap to tell me.', page: 'home' }); o.send({ type: 'nudge', title, body: 'Tap to tell me.', page: 'home' })
    }
    for (const n of due(now, buildRecord(docs, o.today()), { settings: settings(), own: db.reminders(), shown: db.shown(), taken: new Set(db.taken(day).map(x => `${day}:${x}`)), felt: db.answers().has(`feel:${day}`), testAt: d => db.answers().get(`test:${d}`)?.answer, question: now.slice(11, 13) >= '16' && cardsNow().some(c => c.key.startsWith('q:')), habit: now.slice(11, 13) >= '16' && cardsNow().some(c => c.key.startsWith('habit:')) })) {
      db.markShown(n.key); if (n.also) db.markShown(n.also)
      o.notify?.(n); o.send({ type: 'nudge', title: n.title, body: n.body, page: n.page, medicine: n.key.match(/^(?:dose|again):[^:]+:(.+)$/)?.[1] })
    }
  }

  /** The model leaves memory after ten quiet minutes, so it is loaded again when she comes, not when she asks. */
  let warming = false, warmed = -Infinity, looked = false
  function warmUp() {
    if (!o.ai.warm || o.hidden?.() || warming || !ready || Date.now() - warmed < 9 * 60000) return
    warming = true
    void o.ai.warm().finally(() => { warming = false; warmed = Date.now(); o.send({ type: 'changed' }) })
  }

  /** Nepali goes through as the English sentence the rules know. What she wrote stays as she wrote it. */
  async function heard(w: World, question: string, before: Message[], signal: AbortSignal): Promise<Reply> {
    if (!isNepali(question)) return answer(w, o.ai, question, before, signal)
    // The rules for danger know Nepali words too, also in a sentence that is not in the list of phrases.
    const now = danger(w, question)
    if (now) return now
    const known = inEnglish(question, w.record.medicines.map(m => m.name))
    if (known) { const r = await answer(w, o.ai, known, before, signal, false); return { ...r, feel: r.feel?.map(f => ({ ...f, said: question })), ...(r.ask === known ? { ask: question } : {}) } }
    const like = (await suspect(o.ai, question, signal).catch(e => { if (signal.aborted) throw e; return null }))
    if (like) return { kind: 'rule', ...toBeSure(like) }
    return { kind: 'unknown', text: 'I couldn\'t understand that. Nothing was written down. Try shorter words, or tap one of these. If it is urgent, press Call for help.', quick: [{ label: 'Call for help', icon: 'urgent', ask: 'I need help' }, { label: 'Not feeling well?', icon: 'bad', ask: 'I don\'t feel well' }, { label: 'My meds', icon: 'pill', ask: 'what medicines do I take now?' }, { label: 'What is next today?', icon: 'calendar', ask: 'What is next today?' }] }
  }

  let photo: Uint8Array | null = null
  let busy: AbortController | null = null
  const begin = () => { busy?.abort(); return (busy = new AbortController()).signal }

  /** Everything the window shows, worked out fresh. Also used for family updates, which must not wake the AI. */
  function view(): Overview {
      const w = world(), alerts = findAlerts(core, w.entries, w.record, docs)
      db.syncQuestions(questionsFor(w, alerts))
      const { medicines, series, upcoming } = w.record, disagreements = asked(w), today = cards(moment(w, alerts))
      return { today: w.today, progress: progress(w.record, w.advice, docs, slots(w.record, settings()).slots, db.answers(), db.taken, clock()), docs, medicines, looks: db.setting<Record<string, string>>('looks', {}), disagreements, series, upcoming, history: w.entries, alerts, suggestions: suggest(w.entries, w.record, docs), questions: db.questions(), reminders: { settings: settings(), ...slots(w.record, settings()), taken: db.taken(clock().slice(0, 10)), own: db.reminders().filter(r => r.date === 'daily' || `${r.date}T${r.time}` > clock()), startsWithLaptop: o.atLogin?.get() ?? false }, advice: w.advice, cards: today, warming, feelings: feelingsFor(w.record, db.episodes(), docs.flatMap(d => d.sections.flatMap(s => s.passages)), clock().slice(0, 10)), episodes: careViews(), notes: db.notes().map(n => { const c = db.contacts().find(x => x.id === n.contactId)!; return { id: n.id, contactId: c.id, to: c.name, text: n.text, at: n.at, told: toldAbout(`n${n.id}`, [c])[0] } }), moods: [6, 5, 4, 3, 2, 1, 0].map(n => { const day = addDays(clock().slice(0, 10), -n); return { day, mood: db.answers().get(`feel:${day}`)?.answer ?? '' } }), log: db.log(), allergies: w.record.allergies.map(a => `${a.name}${a.reaction && ` (${a.reaction})`}`), contacts: db.contacts(), sharing: { on: !!stopSharing, address: homeAddress() }, people: api.people(), strips: db.strips().map(s => ({ id: s.id, ...judgeStrip(core, s.typed, w.record) })) }
  }

  const api: Own = {
    overview() {
      const v = view()
      if (v.cards.some(c => c.brief) || !looked) warmUp() // the first look of the day, even if the window only slept overnight; or since a start that needed no password
      looked ||= !o.hidden?.()
      return v
    },
    pdf(docId) {
      const f = files.get(docId)
      if (!f) throw new Error('No such paper')
      return new Uint8Array(readKept(f.path).bytes)
    },
    async readPhoto(jpeg) {
      if (!(jpeg instanceof Uint8Array) || jpeg[0] !== 0xff || jpeg[1] !== 0xd8 || jpeg.length > 8e6) throw new Error('That is not a photo I can read')
      photo = null
      const copied = tidy(await o.ai.see(COPY_PROMPT, jpeg, begin()))
      if (/<\/?(td|tr|table|html|div)\b/i.test(copied)) throw new Error('I could not follow the layout of this paper. Try a straighter photo of one page.')
      if (copied.length < 20) throw new Error('I could not read any print in this photo. Try again in brighter light, with the whole page in view.')
      photo = jpeg
      return copied
    },
    async savePhoto(raw) {
      if (!photo) throw new Error('Read a photo first')
      const checked = text(raw, 20000), id = createHash('sha256').update(photo).digest('hex').slice(0, 12), file = `photo-${id}.jpg`
      if (files.has(id)) throw new Error('This photo is already here')
      const doc = readPhotoText(checked, id, file)
      if (!doc.date) throw new Error('I can\'t find the date. Add a line near the top like "Date: 2026-07-19".')
      if (docs.some(d => d.title === doc.title && d.date === doc.date)) throw new Error(`You already have this paper: ${doc.title}, ${human(doc.date)}`)
      if (!doc.sections.some(s => s.passages.length)) throw new Error('There is no text to save')
      await keepPaper(file, Buffer.from(photo), checked); photo = null; db.mark('paper', paperKey(id))
    },
    speak(lines) { if (!Array.isArray(lines)) throw new Error('Expected lines'); o.speak?.(sentences(lines.slice(0, 40).map(l => text(l)))) },
    listen(on) {
      if (!o.listen) throw new Error("I can't listen on this laptop")
      if (!on) return o.listen.stop()
      const names = [...world().record.medicines.map(m => m.name), 'Penicillin']
      o.listen.start((text, done, failed) => o.send({ type: 'heard', text: spellMedicines(core, text, names), done, failed }))
    },
    setReminders(s) {
      if (!Object.values(s.times).every(t => TIME.test(t)) || Object.keys(s.times).sort().join() !== Object.keys(DEFAULTS.times).sort().join()) throw new Error('Please choose a time')
      db.saveSetting('reminders', { tablets: !!s.tablets, visits: !!s.visits, checkins: !!s.checkins, habits: s.habits !== false, times: s.times })
    },
    tookDose(slot, taken) { if (!(slot in DEFAULTS.times)) throw new Error('No such dose'); db.setTaken(clock().slice(0, 10), slot, !!taken) },
    feel(mood) { if (!['good', 'okay', 'bad'].includes(mood)) throw new Error('No such answer'); const now = clock(); db.saveAnswer(`feel:${now.slice(0, 10)}`, mood, now) },
    addReminder(r) {
      const t = text(r.text, 200)
      if (!t || !TIME.test(r.time) || !(r.date === 'daily' || /^\d{4}-\d{2}-\d{2}$/.test(r.date))) throw new Error('A reminder needs words, a day and a time')
      if (r.date !== 'daily' && `${r.date}T${r.time}` <= clock()) throw new Error('That time has already passed')
      db.addReminder({ text: t, date: r.date, time: r.time })
    },
    answerCard(key, answer) {
      const card = cardsNow().find(c => c.key === key), a = card?.answers.find(x => x.id === answer), now = clock(), day = now.slice(0, 10)
      if (!card || !a) throw new Error('That one is already done')
      if (key.startsWith('kin:') && answer === 'see') return '' // looking is not answering: it stays until it is over or answered
      const [kind, ...rest] = key.split(':'), slot = rest[1] as keyof ReminderSettings['times']
      let back = ''
      if (kind === 'dose' && answer === 'taken') { api.tookDose(slot, true); back = 'Well done!' }
      else if (kind === 'late' && answer === 'yes') { api.tookDose(slot, true); back = 'Good, I ticked it.' }
      else if (kind === 'late') back = "That's all right. Don't take double. Please ask the pharmacist what to do."
      else if (kind === 'due' && answer === 'remind') { const at = addDays(day, 1); api.addReminder({ text: `Call the clinic about: ${card.title.replace(/ is due$/, '')}`, date: at, time: '10:00' }); back = 'I will remind you tomorrow at 10.' }
      else if (key === 'setup:tablets') { if (answer === 'yes') { api.setReminders({ ...settings(), tablets: true }); back = 'I will!' } }
      else if (kind === 'feel') back = answer === 'good' ? 'Lovely to hear!' : ''
      else if (kind === 'check') {
        const e = db.episodes().find(x => x.id === Number(rest[0]))!
        db.saveEpisode({ ...e, checks: [...e.checks, { at: now, answer }], checkAt: nextCheck({ urgent: e.urgent, checks: [...e.checks, { at: now, answer }] }, now) })
        if (answer === 'gone') { finish(e.id); back = e.urgent ? 'I am so glad. Please still tell a doctor today.' : 'So glad!' }
        else back = e.urgent ? 'Please call for help now. I will ask again soon.' : answer === 'worse' ? 'I am sorry. Please phone the clinic today.' : 'I am sorry. I wrote it down, and I will ask again tomorrow.'
      }
      else if (kind === 'doctor' && answer === 'yes') { const e = db.episodes().find(x => x.id === Number(rest[0]))!; db.saveEpisode({ ...e, answers: { ...e.answers, doctor: 'yes' } }); back = 'Good. That is one thing less to carry.' }
      else if (kind === 'doctor' && answer === 'notyet') back = 'Please call the clinic today. I will ask again later.'
      else if (kind === 'still' && answer === 'gone') { const e = db.entries().find(x => x.id === Number(rest[0]))!; api.saveEntry({ id: e.id, category: e.category, data: { ...e.data, ongoing: 'No' } }); back = 'So glad!' }
      else if (kind === 'habit') back = answer === 'yes' ? 'Lovely. Well done!' : "That's all right. Tomorrow is a new day."
      else if (kind === 'test') { const food = fasting(world().record.upcoming.find(u => u.id === 'visit'), answer); back = food?.stop ? `${food.line} I will remind you the evening before.` : 'The clinic can tell you. Ask about your morning tablets too.' }
      else if (key.startsWith('q:job:')) back = answer === 'done' ? 'Well done! I ticked it off.' : answer === 'later' ? "That's all right. I will ask again in a week." : ''
      else if (key.startsWith('q:report:') && answer === 'no') back = 'Good. I wrote that down for your visit.'
      else if (key === 'q:start' && answer === 'yes') { api.startWithLaptop(true); back = 'I will be here.' }
      db.saveAnswer(key, key.startsWith('q:job:') && answer !== 'done' ? `later:${plusMinutes(now, 7 * 24 * 60)}` : answer === 'later' ? `later:${plusMinutes(now, 20)}` : kind === 'doctor' && answer !== 'yes' ? `later:${plusMinutes(now, 180)}` : answer, now)
      return back
    },
    tickJob(id, done) { if (!world().advice.some(a => a.kind === 'job' && a.id === id)) throw new Error('No such job'); db.saveAnswer(`q:job:${id}`, done ? 'done' : `later:${clock()}`, clock()) },
    deleteReminder: id => db.deleteReminder(id),
    startWithLaptop: on => o.atLogin?.set(!!on),
    confirm(messageId, yes) {
      const m = db.message(messageId), a = m?.action
      if (!m || !a || a.state !== 'waiting') throw new Error('That was already answered')
      if (yes) {
        if (a.do === 'question') api.addQuestion(a.after[0], 'You asked for this in Medsis')
        else if (a.do === 'reminder') api.addReminder(a.reminder!)
        else if (a.do === 'note') { if (!db.contacts().some(c => c.id === a.note!.to)) throw new Error('They are no longer in your family list'); db.addNote(a.note!.to, a.note!.text, clock()) }
        // Added by talking: they hear about danger signs and nothing else until she chooses more.
        else if (a.do === 'contact') api.saveContact({ ...a.contact!, shares: { warnings: true, medicines: false, reminders: false, results: false, visits: false, history: false } })
        else if (a.do === 'add') for (const e of a.entries) api.saveEntry(e)
        else if (!db.entries().some(e => e.id === a.id && summary(e) === a.before)) throw new Error('That entry has changed since. Please look in About me.')
        else if (a.do === 'change') api.saveEntry({ id: a.id, ...a.entries[0] })
        else db.deleteEntry(a.id!)
      }
      db.updateMessage(m.id, { ...m, action: { ...a, state: yes ? 'done' : 'no' } })
    },
    async addPapers() {
      let added = 0
      const problems: string[] = []
      for (const path of await (o.pickFiles?.() ?? [])) {
        const r = await addPdf(basename(path), () => { if (statSync(path).size > MAX_PAPER) throw new Error(TOO_LARGE); return readFileSync(path) })
        added += r.added; problems.push(...r.problems)
      }
      return { added, problems }
    },
    async addFile(name, bytes) {
      if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > MAX_PAPER) throw new Error(TOO_LARGE)
      return addPdf(basename(text(name, 200)) || 'paper', () => Buffer.from(bytes))
    },
    removePaper(docId) { if (files.has(docId)) { dropPaper(docId); db.mark('paper', paperKey(docId)) } },
    async setLook(name, look) {
      if (!world().record.medicines.some(m => m.name === name) || !isLook(look)) throw new Error('No such medicine or picture')
      db.saveSetting('looks', { ...db.setting<Record<string, string>>('looks', {}), [name]: look })
    },
    async explain(docId) {
      const doc = docs.find(d => d.id === docId)
      if (!doc) throw new Error('No such paper')
      const changed = changedSince(world().record, doc), saved = JSON.parse(db.explanation(docId) || 'null')
      if (saved?.v === EXPLAINED) return { ...saved, changed }
      const { chosen, ...parts } = await explainPaper(o.ai, doc, begin())
      if (chosen) db.saveExplanation(docId, JSON.stringify({ ...parts, v: EXPLAINED }))
      return { ...parts, changed }
    },
    saveEntry(e) {
      if (!CATEGORIES.includes(e.category)) throw new Error('Unknown kind of entry')
      const data = Object.fromEntries(Object.entries(e.data).map(([k, v]) => [k, text(v, 500)]).filter(([, v]) => v))
      if (!data.what && !data.value) throw new Error('Please fill in the first box')
      // Not something for a list, and nobody is told.
      if (dark(`${data.what ?? ''}. ${data.note ?? ''}`)) throw new Error(DARK_WORDS)
      if (e.category === 'reading') {
        const ok = data.kind === 'Blood pressure' ? /^\d{2,3}\/\d{2,3}$/.test(data.value) : /^\d{1,3}(\.\d+)?$/.test(data.value ?? '')
        if (!ok) throw new Error(data.kind === 'Blood pressure' ? 'Write blood pressure as two numbers, like 126/78' : 'Please write the reading as a number')
      }
      db.saveEntry({ id: e.id, category: e.category, data, fromPaper: e.fromPaper })
    },
    deleteEntry: id => db.deleteEntry(id),
    async readWords(t) { if (dark(text(t))) throw new Error(DARK_WORDS); return readOwnWords(o.ai, text(t), begin()) },
    checkStrip(typed) {
      const t = text(typed, 120)
      if (!t) throw new Error('Type what is printed on the strip')
      return { ...judgeStrip(core, t, buildRecord(docs, o.today())), id: db.addStrip(t) }
    },
    removeStrip: id => db.removeStrip(id),
    addQuestion: (q, why = '', ref = null) => { const t = text(q, 500); if (t && !db.questions().some(x => x.text === t)) db.addQuestion(t, why, ref) },
    updateQuestion: (id, c) => db.updateQuestion(id, c),
    deleteQuestion: id => db.deleteQuestion(id),
    chats: () => db.chats(),
    messages: id => db.messages(id),
    async ask(chatId, q) {
      const question = text(q, 1000)
      if (!question) throw new Error('Type a question first')
      const id = chatId ?? db.addChat(dark(question) ? 'A talk' : question.length > 60 ? question.slice(0, 57) + '…' : question)
      const before = db.messages(id)
      db.addMessage(id, { role: 'you', text: question })
      o.send({ type: 'chat', chatId: id })
      o.send({ type: 'thinking', chatId: id, label: 'Finding the right place to look' })
      const { feel = [], acts = [], open, ...reply } = await heard(world(), question, before, begin())
      const { done, alerts } = carryOut(acts), urgent = alerts.find(a => a.level === 'urgent'), care = feel.toSorted((a, b) => Number(b.urgent) - Number(a.urgent)).map((f, i) => startEpisode(f, i === 0))[0]
      // An alarming number: what to do is the first thing she reads.
      if (urgent) Object.assign(reply, { kind: 'urgent', call: 'ambulance', text: reply.text.replace('Thank you for measuring.', '').trim() })
      const said = alerts.map(a => a === urgent ? a.body : `${a.title}. ${a.body}`), refs = alerts.flatMap(a => a.refs).filter(r => r.kind === 'paper')
      if (refs.length) reply.lines = [...(reply.lines ?? []), { text: 'I compared it with these papers.', refs }]
      db.addMessage(id, { role: 'medsis', ...reply, text: (urgent ? [...said, reply.text] : [reply.text, ...said]).filter(Boolean).join(' '), ...(done.length ? { done } : {}), ...(care ? { care } : {}) })
      if (open) o.send({ type: 'open', page: open })
      return id
    },
    answerEpisode(id, question, answer) {
      const e = db.episodes().find(x => x.id === id)
      if (!e) throw new Error('No such entry')
      if (question !== 'stop' && !validAnswer(question, answer)) throw new Error('No such answer')
      if (question === 'help' && answer === 'over') return finish(id, { help: 'over' })
      db.saveEpisode({ ...e, answers: { ...e.answers, [question]: answer } })
    },
    dropEpisode(id) {
      const e = db.episodes().find(x => x.id === id)
      if (!e) throw new Error('No such entry')
      finish(id, { mistake: 'yes' })
      for (const x of db.episodes().filter(x => x.answers.mistake && x.at === e.at && x.entryId)) if (!db.episodes().some(y => y.entryId === x.entryId && !y.answers.mistake)) db.deleteEntry(x.entryId!)
    },
    undo(messageId, index) {
      const m = db.message(messageId), d = m?.done?.[index]
      if (!m || !d?.undo || d.undone) throw new Error('That was already taken back')
      if (d.undo.do === 'dose') db.setTaken(d.undo.day, d.undo.slot, d.undo.was)
      else if (d.undo.do === 'entry') db.deleteEntry(d.undo.id)
      else api.setReminders({ ...settings(), tablets: d.undo.was })
      db.updateMessage(m.id, { ...m, done: m.done!.map((x, i) => i === index ? { ...x, undone: true } : x) })
    },
    stop: () => busy?.abort(),
    deleteChat: id => db.deleteChat(id),
    account: () => account.state(),
    async signUp(name, password, role) {
      const p = arriving, code = await account.create(name, p && !p.wrapped && !password ? null : password, role)
      await openRecords(); warmUp()
      if (p && !p.wrapped && !password) await startOnline(p, code)
      arriving = null
      return code
    },
    async google() {
      if (account.state().state !== 'new' && !account.key()) throw new Error('Please type it once this time. After that, Google works here again.')
      const p = await online.login(), c = account.cloud()
      o.comeBack?.()
      if (account.state().state === 'new') { arriving = p; return { next: p.wrapped ? 'restore' : 'new', name: p.name } }
      if (!c || c.user !== p.user || clash(p)) throw new Error('This is not the Google account that belongs to this Medsis')
      account.enter(); await openOrLock(); account.saveCloud({ token: p.token }); warmUp(); void online.sync()
      return { next: 'open', name: account.state().name }
    },
    cancelGoogle() { online.cancel() },
    async restore(recovery) {
      const p = arriving
      if (!p?.wrapped) throw new Error('Please continue with Google first')
      const { key, name, role } = await unwrapKey(p.wrapped, String(recovery))
      mkdirSync(papersDir, { recursive: true, mode: 0o700 }) // hers come from the online copy
      await account.create(name, null, role === 'maya' ? role : 'patient', String(recovery)); await openRecords()
      account.saveCloud({ user: p.user, email: p.email, token: p.token, key, wrapped: p.wrapped }); db.startSync(false); arriving = null
      await online.sync(); warmUp()
    },
    async linkGoogle() {
      const p = await online.login(), c = account.cloud()
      o.comeBack?.()
      if (!account.isOpen()) throw new Error('Medsis was locked. Please sign in and try again.') // locked while the browser was open
      if (c && c.user === p.user && p.wrapped && !clash(p)) { account.saveCloud({ token: p.token }); void online.sync(); return '' }
      if (p.wrapped) throw new Error('This Google account already has a different Medsis record. Please use another Google account.')
      const code = await account.freshCode(); await startOnline(p, code)
      return code
    },
    online: () => { const c = account.cloud(); return { can: !!o.server, linked: !!o.server && !!c?.token, email: c?.email ?? '', ...online.status(), family: familyOnline() } },
    setOnlineFamily(on) { db.saveSetting('familyOnline', !!on); void online.sync() },
    async unlinkGoogle() { await online.ask('POST', '/logout').catch(() => {}); account.saveCloud({ token: null }) },
    async signOutOthers(secret) { await account.check(String(secret)); await online.ask('POST', '/others') },
    async deleteOnline(secret) { await account.check(String(secret)); await online.ask('DELETE', '/me'); account.saveCloud(null); db.stopSync(); left.clear(); holds.clear() },
    async signIn(password) { const code = await account.signIn(password); await openOrLock(); warmUp(); return code ? newCode(code) : '' },
    autoLock: minutes => account.autoLock(minutes),
    signOut() { busy?.abort(); account.signOut() },
    async resetPassword(recovery, password) { const code = await account.reset(recovery, password); await openOrLock(); return newCode(code) },
    rename: name => { account.rename(name); db.mark('account', '[]') }, changePassword: (old, next) => account.change(old, next), newRecovery: async password => newCode(await account.newRecovery(password)),
    saveContact(c) {
      const name = text(c.name, 60)
      if (!name) throw new Error('Please write their name')
      const shares = Object.fromEntries((['warnings', 'medicines', 'reminders', 'results', 'visits', 'history'] as const).map(k => [k, c.shares?.[k] === true])) as unknown as Shares
      db.saveContact({ id: c.id, name, relation: text(c.relation, 60), phone: text(c.phone, 30), shares, code: readable(CODE_LENGTH) })
    },
    deleteContact: id => db.deleteContact(id),
    async setSharing(on) { await share(!!on).catch(e => { throw new Error((e as { code?: string }).code === 'EADDRINUSE' ? 'Another program is using the sharing port. Is a second Medsis open?' : (e as Error).message) }); db.saveSetting('sharing', !!on) },
    previewUpdate: id => updateFor(id),
    async saveUpdateFile(id) { const c = db.contacts().find(x => x.id === id); if (!c) throw new Error('No such contact'); return (await o.saveFile?.(sealUpdate(updateFor(id), c.code), `Update for ${c.name.replace(/[^\w ]/g, '')} ${clock().slice(0, 10)}.medsis`)) ?? false },
    people: () => db.people().map(({ code: _, ...p }) => p),
    async addPerson(raw, address) {
      const code = inviteCode(String(raw)), at = text(address, 40)
      if (code.length !== CODE_LENGTH) throw new Error(`The code has ${CODE_LENGTH} letters and numbers. This one has ${code.length}.`)
      if (db.contacts().some(c => plainCode(c.code) === code)) throw new Error('That is a code you gave to someone. Ask them for theirs.')
      let why = ''
      const first = await newest(at, code, !at).catch(e => { if (at) throw e; why = (e as Error).message; return null }) // refuse a wrong address now, not later
      db.addPerson(code, first?.address || at || db.people().find(p => p.code === code)?.address || '')
      const p = db.people().find(p => p.code === code)!
      if (first) await keep(p, first); else db.receive(p.id, null, why)
      return first ? p.id : 0
    },
    removePerson: id => db.removePerson(id),
    openedPerson(id) {
      const day = clock().slice(0, 10), known = db.answers(), keys = (db.people().find(p => p.id === id)?.update?.alerts ?? []).filter(a => a.level === 'urgent').map(a => alertKey(id, a.title, day)).filter(k => !known.has(k))
      for (const k of keys) db.saveAnswer(k, 'see', clock())
      return keys.length > 0
    },
    checkPeople: now => checkPeople(!!now),
    async replyTo(personId, item, words) {
      const p = db.people().find(x => x.id === personId)
      if (!p || (!p.address && !online.live())) throw new Error('I can\'t reach them now. Please call instead.')
      if (!REPLIES.includes(words)) throw new Error('No such reply')
      const said = { item: text(item, 20), words }, far = () => online.ask('POST', `/relay/${addressee(p.code)}/reply`, { data: sealUpdate(said, p.code, 'reply').toString('base64') })
      await (p.address ? sendReply(p.address, p.code, said).catch(e => { if (online.live()) return far(); throw e }) : far()); await checkPeople()
    },
    async openUpdateFile() {
      const file = await o.pickUpdate?.()
      if (!file) return ''
      let why = 'Add the invitation code first'
      for (const p of db.people()) { let u; try { u = openUpdate(file, p.code) } catch (e) { why = (e as Error).message; continue } receive(p.id, u); return u.from }
      throw new Error(why)
    },
    savePdf: async (html, name, onePage) => (await o.savePdf?.(html, name, onePage)) ?? false,
    aiStatus: async () => ({ ...await o.ai.status(), voice: !!o.listen }),
  }
  await openRecords()

  /** The only door from the window. Nothing else opens before signing in. */
  const ANYONE = ['account', 'online', 'google', 'cancelGoogle', 'restore', 'signUp', 'signIn', 'resetPassword', 'aiStatus']
  async function call(name: string, args: unknown[]): Promise<unknown> {
    if (!Object.hasOwn(api, name)) throw new Error('Not allowed')
    if (!ANYONE.includes(name) && !account.isOpen()) throw new Error('Please sign in')
    try { return await (api[name as keyof Own] as (...a: unknown[]) => unknown)(...args) } finally { db.flush(); online.soon() } // saved on disk before she is told so
  }
  return { api, call, sync: online.sync, world, tick, account, stayAwake: () => { if (!ready) return false; const s = settings(); return s.tablets || s.checkins || s.habits || db.reminders().length > 0 || !!stopSharing || db.episodes().some(e => !e.over && !!e.checkAt) || db.people().length > 0 }, close: () => { closed = true; online.close(); void share(false); db.close() }, about: () => `${docs.length} papers, latest ${human(docs.at(-1)?.date ?? '')}, ${doctor(docs)}` }
}
