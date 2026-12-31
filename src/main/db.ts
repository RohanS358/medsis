import { existsSync, readFileSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { lock, readLocked, unlock, writeSafely } from './vault.ts'
import type { Chat, Contact, DayLog, Entry, Episode, Message, OwnReminder, Person, Question, Ref, Shares, StripResult, Update } from '../shared/types.ts'

export type Row = { [k: string]: any }
export interface Change { n: number; tbl: string; key: string; at: number; /** null: deleted. undefined: not kept in this database. */ row?: Row | null }

/** What is kept the same on all her laptops. `id` names a line the same way everywhere; `when` leaves lines out. */
const SYNCED: Record<string, { id: string[]; cols: string[]; when?: (p: string) => string }> = {
  history: { id: ['id'], cols: ['category', 'data', 'from_paper', 'created_at', 'updated_at'] }, strips: { id: ['typed'], cols: [] },
  chats: { id: ['id'], cols: ['title', 'updated_at'] }, messages: { id: ['id'], cols: ['chat_id', 'role', 'text', 'extra'] },
  contacts: { id: ['id'], cols: ['name', 'relation', 'phone', 'shares', 'code'] }, notes: { id: ['id'], cols: ['contact_id', 'text', 'at'] }, told: { id: ['item', 'contact_id'], cols: ['at', 'reply'] },
  episodes: { id: ['id'], cols: ['entry_id', 'what', 'urgent', 'at', 'said', 'since', 'answers', 'checks', 'check_at', 'over'] },
  people: { id: ['code'], cols: ['address'] }, reminders: { id: ['id'], cols: ['text', 'date', 'time'] }, taken: { id: ['day', 'slot'], cols: [] },
  settings: { id: ['key'], cols: ['value'], when: p => `${p}key <> 'sharing'` }, shown: { id: ['key'], cols: ['at'] }, care: { id: ['key'], cols: ['answer', 'at'] }, explanations: { id: ['doc_id'], cols: ['text'] },
}
/** Suggested questions are worked out again on each laptop, so only the ones she touched travel. They are known by their key, her own by their number. */
const Q = { cols: ['text', 'why', 'ref', 'answer', 'done', 'hidden', 'edited'], id: (p: string) => `json_array(coalesce(${p}key, ${p}id))`, touched: (p: string) => `(${p}key IS NULL OR ${p}edited OR ${p}done OR ${p}hidden OR ${p}answer <> '')` }

const ABOUT = 'medsis-db-v1'
/** Which shape the tables have. Records from before this number existed count as 1. To change a table: raise it, and add a step at the end of `prepare`. */
export const VERSION = 1
/** The records live in memory, and on disk only as one locked file. Until `attach`, nothing is written anywhere. */
export function openDb() {
  const db = new DatabaseSync(':memory:')
  let disk: { path: string; key: Buffer } | null = null, written = 0, timer: NodeJS.Immediate | NodeJS.Timeout | undefined
  const changes = () => (db.prepare('SELECT total_changes() AS n').get() as { n: number }).n
  function flush() {
    clearImmediate(timer as NodeJS.Immediate); clearTimeout(timer as NodeJS.Timeout); timer = undefined
    if (!db.isOpen) return // closed while something was still arriving
    const n = changes()
    if (!disk || n === written) return
    writeSafely(disk.path, lock(disk.key, Buffer.from(db.serialize()), ABOUT), true); written = n
  }
  /** At the end of this turn, so ten changes are one write. If the disk is full it goes on trying. */
  const later = () => { timer ??= setImmediate(() => { try { flush() } catch (e) { console.error('saving:', (e as Error).message); timer = setTimeout(() => { timer = undefined; later() }, 5000) } }) }
  const idOf = (t: string, p: string) => t === 'questions' ? Q.id(p) : `json_array(${SYNCED[t].id.map(c => t === 'strips' ? `lower(${p}${c})` : p + c).join(', ')})`
  /** Makes what is missing and brings older records up to date. Newer ones are refused before anything is touched. */
  function prepare() {
  const from = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version
  if (from > VERSION) throw new Error('These records were saved by a newer Medsis. Please install the newest one. Your records are safe, and nothing was changed')
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS history (id INTEGER PRIMARY KEY, category TEXT NOT NULL, data TEXT NOT NULL, from_paper TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS strips (id INTEGER PRIMARY KEY, typed TEXT NOT NULL UNIQUE COLLATE NOCASE);
    CREATE TABLE IF NOT EXISTS questions (id INTEGER PRIMARY KEY, key TEXT UNIQUE, text TEXT NOT NULL, why TEXT NOT NULL DEFAULT '', ref TEXT, answer TEXT NOT NULL DEFAULT '', done INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0, rank INTEGER NOT NULL DEFAULT 0, edited INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS chats (id INTEGER PRIMARY KEY, title TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY, chat_id INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE, role TEXT NOT NULL, text TEXT NOT NULL, extra TEXT NOT NULL DEFAULT '{}');
    CREATE TABLE IF NOT EXISTS contacts (id INTEGER PRIMARY KEY, name TEXT NOT NULL, relation TEXT NOT NULL, phone TEXT NOT NULL, shares TEXT NOT NULL, code TEXT NOT NULL, seen_at TEXT);
    CREATE TABLE IF NOT EXISTS episodes (id INTEGER PRIMARY KEY, entry_id INTEGER, what TEXT NOT NULL, urgent INTEGER NOT NULL, at TEXT NOT NULL, said TEXT NOT NULL, since TEXT NOT NULL, answers TEXT NOT NULL DEFAULT '{}', checks TEXT NOT NULL DEFAULT '[]', check_at TEXT, over TEXT);
    CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, contact_id INTEGER NOT NULL REFERENCES contacts(id) ON DELETE CASCADE, text TEXT NOT NULL, at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS told (item TEXT NOT NULL, contact_id INTEGER NOT NULL REFERENCES contacts(id) ON DELETE CASCADE, at TEXT NOT NULL, reply TEXT NOT NULL DEFAULT '', PRIMARY KEY (item, contact_id));
    CREATE TABLE IF NOT EXISTS people (id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, address TEXT NOT NULL, received TEXT, problem TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS reminders (id INTEGER PRIMARY KEY, text TEXT NOT NULL, date TEXT NOT NULL, time TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS taken (day TEXT NOT NULL, slot TEXT NOT NULL, PRIMARY KEY (day, slot));
    CREATE TABLE IF NOT EXISTS shown (key TEXT PRIMARY KEY, at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS care (key TEXT PRIMARY KEY, answer TEXT NOT NULL, at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS explanations (doc_id TEXT PRIMARY KEY, text TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sync (key TEXT PRIMARY KEY, value INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS outbox (n INTEGER PRIMARY KEY AUTOINCREMENT, tbl TEXT NOT NULL, key TEXT NOT NULL, at INTEGER NOT NULL, UNIQUE (tbl, key));
  `)
  // The database itself notes every change that must be sent, so no part of the app can forget to.
  const note = (t: string, p: string) => `BEGIN DELETE FROM outbox WHERE tbl = '${t}' AND key = ${idOf(t, p)}; INSERT INTO outbox (tbl, key, at) VALUES ('${t}', ${idOf(t, p)}, CAST(unixepoch('subsec') * 1000 AS INTEGER)); END;`
  const trigger = (t: string, does: string, p: string, when: string) => `CREATE TRIGGER IF NOT EXISTS sync_${t}_${does.toLowerCase()} AFTER ${does} ON ${t} WHEN (SELECT value FROM sync WHERE key = 'on') = 1 AND ${when} ${note(t, p)}`
  const differs = (cols: string[]) => cols.length ? `(${cols.map(c => `OLD.${c} IS NOT NEW.${c}`).join(' OR ')})` : '0'
  for (const [t, s] of Object.entries(SYNCED)) { const w = s.when ?? (() => '1'); db.exec(trigger(t, 'INSERT', 'NEW.', w('NEW.')) + trigger(t, 'UPDATE', 'NEW.', `${w('NEW.')} AND ${differs(s.cols)}`) + trigger(t, 'DELETE', 'OLD.', w('OLD.'))) }
  db.exec(trigger('questions', 'INSERT', 'NEW.', 'NEW.key IS NULL') + trigger('questions', 'UPDATE', 'NEW.', `(${Q.touched('NEW.')} OR ${Q.touched('OLD.')}) AND ${differs(Q.cols.filter(c => c !== 'why' && c !== 'ref'))}`) + trigger('questions', 'DELETE', 'OLD.', 'OLD.key IS NULL'))
  // Steps for records from an older Medsis go here, in order, and stay: if (from < 2) db.exec('ALTER TABLE ...')
  db.exec(`PRAGMA user_version = ${VERSION}`)
  }
  prepare()
  const all = (sql: string, ...a: any[]) => db.prepare(sql).all(...a) as Row[]
  const run = (sql: string, ...a: any[]) => { later(); return Number(db.prepare(sql).run(...a).lastInsertRowid) }
  const now = () => new Date().toISOString()
  const flag = (key: string) => (all('SELECT value FROM sync WHERE key = ?', key)[0]?.value ?? 0) as number, setFlag = (key: string, v: number) => { run('INSERT OR REPLACE INTO sync VALUES (?, ?)', key, v) }
  const inOne = (f: () => void) => { db.exec('BEGIN'); try { f(); db.exec('COMMIT') } catch (e) { db.exec('ROLLBACK'); throw e } }
  /** Once linked, numbers are made from the time, so two laptops never give the same number to two different things. Before that, SQLite counts 1, 2, 3. */
  let last = 0
  const newId = () => flag('wide') ? (last = Math.max(last + 1, Date.now() * 1000 + Math.floor(Math.random() * 1000))) : null
  const queue = (tbl: string, key: string) => { run('DELETE FROM outbox WHERE tbl = ? AND key = ?', tbl, key); run('INSERT INTO outbox (tbl, key, at) VALUES (?, ?, ?)', tbl, key, Date.now()) }

  return {
    /** Opens her records. `plain` is the file from before the disk was locked: it is taken in, checked, and only then removed. */
    attach(path: string, key: Buffer, plain: string) {
      const kept = readLocked(path, key, ABOUT)
      if (kept) { db.deserialize(kept); prepare() }
      else if (existsSync(plain)) {
        const old = new DatabaseSync(plain)
        try { old.exec('PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode = DELETE'); db.deserialize(old.serialize()); prepare() } finally { old.close() }
      }
      disk = { path, key }; written = -1; flush()
      const back = new DatabaseSync(':memory:') // proof that what is on disk can be read again
      try { back.deserialize(unlock(key, readFileSync(path), ABOUT)); if (back.prepare('PRAGMA integrity_check').get()!.integrity_check !== 'ok') throw new Error('The saved records could not be read back') } finally { back.close() }
      for (const x of ['', '-wal', '-shm']) rmSync(plain + x, { force: true })
    },
    flush,
    // ---------- keeping laptops the same ----------
    isTable: (t: string) => t === 'questions' || Object.hasOwn(SYNCED, t),
    pending: () => all('SELECT count(*) AS n FROM outbox')[0].n as number,
    since: () => flag('since'),
    /** For what is not in this database: papers, and her name. */
    mark: (tbl: string, key: string) => { if (flag('on')) queue(tbl, key) },
    /** Starts noting changes. `all`: also queue everything that is already here. */
    startSync(everything: boolean) {
      inOne(() => {
        setFlag('on', 1); setFlag('wide', 1); setFlag('since', 0)
        if (everything) for (const t of [...Object.keys(SYNCED), 'questions']) run(`INSERT OR REPLACE INTO outbox (tbl, key, at) SELECT '${t}', ${idOf(t, '')}, ? FROM ${t} WHERE ${t === 'questions' ? Q.touched('') : SYNCED[t].when?.('') ?? '1'}`, Date.now())
      })
    },
    stopSync: () => inOne(() => { setFlag('on', 0); setFlag('since', 0); run('DELETE FROM outbox') }),
    outgoing: (limit: number): Change[] => (all('SELECT * FROM outbox ORDER BY n LIMIT ?', limit) as Change[]).map(o => {
      const id = JSON.parse(o.key) as (string | number)[]
      if (o.tbl === 'questions') return { ...o, row: all(`SELECT ${Q.cols.join(', ')} FROM questions WHERE ${typeof id[0] === 'number' ? 'id' : 'key'} = ?`, id[0])[0] ?? null }
      const s = SYNCED[o.tbl]
      return s ? { ...o, row: all(`SELECT ${[...s.id, ...s.cols].join(', ')} FROM ${o.tbl} WHERE ${s.id.map(c => `${c} = ?`).join(' AND ')}`, ...id)[0] ?? null } : { ...o, row: undefined }
    }),
    sent: (ns: number[]) => inOne(() => { for (const n of ns) run('DELETE FROM outbox WHERE n = ?', n) }), // a change made meanwhile has a new number, and stays
    newer: (c: { tbl: string; key: string; at: number }) => all('SELECT 1 FROM outbox WHERE tbl = ? AND key = ? AND at > ?', c.tbl, c.key, c.at).length > 0,
    forget: (c: { tbl: string; key: string }) => { run('DELETE FROM outbox WHERE tbl = ? AND key = ?', c.tbl, c.key) },
    /** Puts in place what another laptop changed, unless it was changed here later. Names of tables and columns come only from the list above. */
    apply(changes: { tbl: string; key: string; at: number; row: Row | null }[], since: number) {
      const was = flag('on')
      db.exec('PRAGMA foreign_keys = OFF') // a message may come before its talk
      try {
        inOne(() => {
          setFlag('on', 0)
          for (const c of changes) {
            if (this.newer(c)) continue
            this.forget(c)
            const id = JSON.parse(c.key) as (string | number)[], keyed = typeof id[0] === 'string', s = c.tbl === 'questions' ? { id: [keyed ? 'key' : 'id'], cols: Q.cols } : SYNCED[c.tbl]
            try {
              if (!c.row) { run(`DELETE FROM ${c.tbl} WHERE ${s.id.map(x => `${x} = ?`).join(' AND ')}`, ...id); continue }
              // A strip is named by its text in any case of letters, so its own spelling comes from the row.
              run(`INSERT INTO ${c.tbl} (${[...s.id, ...s.cols].join(', ')}) VALUES (${[...s.id, ...s.cols].map(() => '?').join(', ')}) ON CONFLICT (${s.id.join(', ')}) DO ${s.cols.length ? `UPDATE SET ${s.cols.map(x => `${x} = excluded.${x}`).join(', ')}` : 'NOTHING'}`, ...s.id.map((x, i) => c.row![x] ?? id[i]), ...s.cols.map(x => c.row![x] ?? null))
            } catch (e) { console.error('sync: could not place a line in', c.tbl, (e as Error).message) }
          }
          setFlag('on', was); setFlag('since', since)
        })
      } finally { db.exec('PRAGMA foreign_keys = ON') }
    },
    /** A message sent on one laptop to a talk deleted on another belongs nowhere. */
    tidy: () => { run('DELETE FROM messages WHERE chat_id NOT IN (SELECT id FROM chats)'); run('DELETE FROM notes WHERE contact_id NOT IN (SELECT id FROM contacts)'); run('DELETE FROM told WHERE contact_id NOT IN (SELECT id FROM contacts)') },

    entries: (): Entry[] => all('SELECT * FROM history ORDER BY id').map(r => ({ id: r.id, category: r.category, data: JSON.parse(r.data), fromPaper: r.from_paper && JSON.parse(r.from_paper), createdAt: r.created_at, updatedAt: r.updated_at })),
    saveEntry(e: { id?: number; category: string; data: { [k: string]: string }; fromPaper?: Ref | null }): number {
      if (e.id) { run('UPDATE history SET data = ?, from_paper = NULL, updated_at = ? WHERE id = ?', JSON.stringify(e.data), now(), e.id); return e.id }
      return run('INSERT INTO history (id, category, data, from_paper, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', newId(), e.category, JSON.stringify(e.data), e.fromPaper ? JSON.stringify(e.fromPaper) : null, now(), now())
    },
    deleteEntry: (id: number) => { run('DELETE FROM history WHERE id = ?', id) },

    strips: (): Pick<StripResult, 'id' | 'typed'>[] => all('SELECT * FROM strips ORDER BY id DESC') as any,
    addStrip(typed: string): number {
      run('DELETE FROM strips WHERE typed = ?', typed)
      return run('INSERT INTO strips (id, typed) VALUES (?, ?)', newId(), typed)
    },
    removeStrip: (id: number) => { run('DELETE FROM strips WHERE id = ?', id) },

    questions: (): Question[] => all(`SELECT * FROM questions WHERE hidden = 0 ORDER BY done, key LIKE 'h:%' DESC, key IS NULL DESC, rank, id`).map(r => ({ id: r.id, key: r.key ?? undefined, text: r.text, why: r.why, ref: r.ref && JSON.parse(r.ref), answer: r.answer, done: !!r.done, source: r.key ? 'suggested' : 'you' })),
    /** Keep suggested questions in step with the papers and history, without touching ones she edited, answered or removed. */
    syncQuestions(wanted: { key: string; text: string; why: string; ref: Ref | null }[]) {
      inOne(() => {
        for (const [i, q] of wanted.entries()) run(`INSERT INTO questions (id, key, text, why, ref, rank) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET text = CASE WHEN edited THEN text ELSE excluded.text END, why = excluded.why, ref = excluded.ref, rank = excluded.rank WHERE why IS NOT excluded.why OR ref IS NOT excluded.ref OR rank <> excluded.rank OR (NOT edited AND text <> excluded.text)`, newId(), q.key, q.text, q.why, q.ref ? JSON.stringify(q.ref) : null, i)
        const keys = new Set(wanted.map(q => q.key))
        for (const r of all(`SELECT id, key FROM questions WHERE key IS NOT NULL AND answer = '' AND edited = 0 AND done = 0 AND hidden = 0`)) if (!keys.has(r.key)) run('DELETE FROM questions WHERE id = ?', r.id)
      })
    },
    addQuestion: (text: string, why: string, ref: Ref | null) => { run('INSERT INTO questions (id, text, why, ref) VALUES (?, ?, ?, ?)', newId(), text, why, ref ? JSON.stringify(ref) : null) },
    updateQuestion(id: number, c: { text?: string; answer?: string; done?: boolean }) {
      if (c.text !== undefined) run('UPDATE questions SET text = ?, edited = 1 WHERE id = ?', c.text, id)
      if (c.answer !== undefined) run('UPDATE questions SET answer = ? WHERE id = ?', c.answer, id)
      if (c.done !== undefined) run('UPDATE questions SET done = ? WHERE id = ?', Number(c.done), id)
    },
    /** Suggested ones are hidden, not deleted, so they don't come back. */
    deleteQuestion: (id: number) => { run('DELETE FROM questions WHERE id = ? AND key IS NULL', id); run('UPDATE questions SET hidden = 1 WHERE id = ?', id) },

    chats: (): Chat[] => all('SELECT id, title, updated_at AS updatedAt FROM chats ORDER BY updated_at DESC LIMIT 50') as any,
    addChat: (title: string) => run('INSERT INTO chats (id, title, updated_at) VALUES (?, ?, ?)', newId(), title, now()),
    deleteChat: (id: number) => { run('DELETE FROM chats WHERE id = ?', id) },
    messages: (chatId: number): Message[] => all('SELECT * FROM messages WHERE chat_id = ? ORDER BY id', chatId).map(r => ({ id: r.id, role: r.role, text: r.text, ...JSON.parse(r.extra) })),
    addMessage(chatId: number, m: Omit<Message, 'id'>) {
      const { role, text, ...extra } = m
      run('UPDATE chats SET updated_at = ? WHERE id = ?', now(), chatId)
      return run('INSERT INTO messages (id, chat_id, role, text, extra) VALUES (?, ?, ?, ?, ?)', newId(), chatId, role, text, JSON.stringify(extra))
    },

    updateMessage: (id: number, m: Message) => { const { id: _, role: __, text, ...extra } = m; run('UPDATE messages SET text = ?, extra = ? WHERE id = ?', text, JSON.stringify(extra), id) },
    message: (id: number): Message | undefined => all('SELECT * FROM messages WHERE id = ?', id).map(r => ({ id: r.id, role: r.role, text: r.text, ...JSON.parse(r.extra) }))[0],

    contacts: (): Contact[] => all('SELECT * FROM contacts ORDER BY id').map(r => ({ id: r.id, name: r.name, relation: r.relation, phone: r.phone, shares: JSON.parse(r.shares), code: r.code, seenAt: r.seen_at })),
    saveContact(c: { id?: number; name: string; relation: string; phone: string; shares: Shares; code: string }) {
      if (c.id) run('UPDATE contacts SET name = ?, relation = ?, phone = ?, shares = ? WHERE id = ?', c.name, c.relation, c.phone, JSON.stringify(c.shares), c.id)
      else run('INSERT INTO contacts (id, name, relation, phone, shares, code) VALUES (?, ?, ?, ?, ?, ?)', newId(), c.name, c.relation, c.phone, JSON.stringify(c.shares), c.code)
    },
    deleteContact: (id: number) => { run('DELETE FROM contacts WHERE id = ?', id) },
    contactSeen: (id: number) => { run('UPDATE contacts SET seen_at = ? WHERE id = ?', now(), id) },
    episodes: (): Episode[] => all('SELECT * FROM episodes ORDER BY at, id').map(r => ({ id: r.id, entryId: r.entry_id, what: r.what, urgent: !!r.urgent, at: r.at, said: r.said, since: r.since, answers: JSON.parse(r.answers), checks: JSON.parse(r.checks), checkAt: r.check_at, over: r.over })),
    addEpisode: (e: Omit<Episode, 'id' | 'answers' | 'checks' | 'over'>) => run('INSERT INTO episodes (id, entry_id, what, urgent, at, said, since, check_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', newId(), e.entryId, e.what, Number(e.urgent), e.at, e.said, e.since, e.checkAt),
    saveEpisode: (e: Episode) => { run('UPDATE episodes SET answers = ?, checks = ?, check_at = ?, over = ? WHERE id = ?', JSON.stringify(e.answers), JSON.stringify(e.checks), e.checkAt, e.over, e.id) },
    notes: (): { id: number; contactId: number; text: string; at: string }[] => all('SELECT id, contact_id AS contactId, text, at FROM notes ORDER BY id') as any,
    addNote: (contactId: number, text: string, at: string) => run('INSERT INTO notes (id, contact_id, text, at) VALUES (?, ?, ?, ?)', newId(), contactId, text, at),
    /** What has really been handed over, and what came back. */
    told: () => new Map(all('SELECT * FROM told').map(r => [`${r.contact_id}:${r.item}`, { at: r.at as string, reply: r.reply as string }])),
    markTold: (item: string, contactId: number, at: string) => (later(), Number(db.prepare('INSERT OR IGNORE INTO told (item, contact_id, at) VALUES (?, ?, ?)').run(item, contactId, at).changes) > 0),
    saveReply: (item: string, contactId: number, reply: string) => { run('UPDATE told SET reply = ? WHERE item = ? AND contact_id = ?', reply, item, contactId) },
    people: (): (Person & { code: string })[] => all('SELECT * FROM people ORDER BY id').map(r => { const update = r.received && JSON.parse(r.received); return { id: r.id, code: r.code, address: r.address, update, name: update?.from ?? 'Waiting for the first update', problem: r.problem } }),
    addPerson: (code: string, address: string) => { run('INSERT INTO people (id, code, address) VALUES (?, ?, ?) ON CONFLICT(code) DO UPDATE SET address = excluded.address', newId(), code, address) },
    removePerson: (id: number) => { run('DELETE FROM people WHERE id = ?', id) },
    receive: (id: number, u: Update | null, problem: string) => { if (u) run('UPDATE people SET received = ?, problem = ? WHERE id = ?', JSON.stringify(u), problem, id); else run('UPDATE people SET problem = ? WHERE id = ?', problem, id) },
    setting: <T>(key: string, fallback: T): T => { const r = all('SELECT value FROM settings WHERE key = ?', key)[0]; return r ? JSON.parse(r.value) : fallback },
    saveSetting: (key: string, value: unknown) => { run('INSERT OR REPLACE INTO settings VALUES (?, ?)', key, JSON.stringify(value)) },
    reminders: (): OwnReminder[] => all('SELECT * FROM reminders ORDER BY date, time') as any,
    addReminder: (r: Omit<OwnReminder, 'id'>) => { run('INSERT INTO reminders (id, text, date, time) VALUES (?, ?, ?, ?)', newId(), r.text, r.date, r.time) },
    deleteReminder: (id: number) => { run('DELETE FROM reminders WHERE id = ?', id) },
    taken: (day: string): string[] => all('SELECT slot FROM taken WHERE day = ?', day).map(r => r.slot),
    log: (): DayLog[] => {
      const days = new Map<string, DayLog>(), on = (day: string) => days.get(day) ?? days.set(day, { day, mood: '', taken: [] }).get(day)!
      for (const r of all('SELECT day, slot FROM taken')) on(r.day).taken.push(r.slot)
      for (const r of all("SELECT key, answer FROM care WHERE key LIKE 'feel:%'")) if (['good', 'okay', 'bad'].includes(r.answer)) on(r.key.slice(5)).mood = r.answer
      return [...days.values()]
    },
    setTaken: (day: string, slot: string, yes: boolean) => { run(yes ? 'INSERT OR IGNORE INTO taken VALUES (?, ?)' : 'DELETE FROM taken WHERE day = ? AND slot = ?', day, slot) },
    answers: () => new Map(all('SELECT * FROM care').map(r => [r.key as string, { answer: r.answer as string, at: r.at as string }])),
    saveAnswer: (key: string, answer: string, at: string) => { run('INSERT OR REPLACE INTO care VALUES (?, ?, ?)', key, answer, at) },
    shown: () => new Set(all('SELECT key FROM shown').map(r => r.key as string)),
    markShown: (key: string) => { run('INSERT OR IGNORE INTO shown VALUES (?, ?)', key, now()) },

    explanation: (docId: string): string | undefined => all('SELECT text FROM explanations WHERE doc_id = ?', docId)[0]?.text,
    saveExplanation: (docId: string, text: string) => { run('INSERT OR REPLACE INTO explanations VALUES (?, ?)', docId, text) },
    forgetExplanation: (docId: string) => { run('DELETE FROM explanations WHERE doc_id = ?', docId) },
    close: () => { try { flush() } finally { clearImmediate(timer as NodeJS.Immediate); clearTimeout(timer as NodeJS.Timeout); db.close() } },
  }
}
export type Db = ReturnType<typeof openDb>
