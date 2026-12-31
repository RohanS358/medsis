/**
 * The online half of Medsis: Google sign-in, sealed copies of a record, and sealed updates for family.
 * It holds no key. Everything in `data` was encrypted on a laptop, so whoever runs this server, or steals its database, cannot read it.
 * Of the person it keeps only the number Google gives them: no name and no email address.
 */
import { createHash, randomBytes } from 'node:crypto'
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import pg from 'pg'

export interface Options { databaseUrl: string; clientId: string; clientSecret: string; port: number; host?: string; /** Only the tests change this. */ googleToken?: string; now?: () => number }

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (id BIGSERIAL PRIMARY KEY, google_sub TEXT NOT NULL UNIQUE, wrapped TEXT, seq BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
  CREATE TABLE IF NOT EXISTS sessions (hash BYTEA PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, used_at TIMESTAMPTZ NOT NULL DEFAULT now());
  CREATE TABLE IF NOT EXISTS items (user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, id TEXT NOT NULL, seq BIGINT NOT NULL, at BIGINT NOT NULL, session BYTEA NOT NULL, data BYTEA NOT NULL, PRIMARY KEY (user_id, id));
  CREATE INDEX IF NOT EXISTS items_seq ON items (user_id, seq);
  CREATE TABLE IF NOT EXISTS old_items (user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, id TEXT NOT NULL, at BIGINT NOT NULL, data BYTEA NOT NULL, kept_at TIMESTAMPTZ NOT NULL DEFAULT now());
  CREATE TABLE IF NOT EXISTS relay (addr TEXT PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, version TEXT NOT NULL, data BYTEA NOT NULL, fetched TEXT);
  CREATE INDEX IF NOT EXISTS relay_user ON relay (user_id);
  CREATE TABLE IF NOT EXISTS replies (id BIGSERIAL PRIMARY KEY, addr TEXT NOT NULL REFERENCES relay(addr) ON DELETE CASCADE, data BYTEA NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now());
  CREATE INDEX IF NOT EXISTS replies_addr ON replies (addr);
`
const MB = 1 << 20, BODY = 40 * MB, PAGE = 8 * MB, ROOM = 1024 * MB, LAPTOPS = 20, FAMILY = 50
class Refused extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status } }
function need(ok: unknown, message = 'Bad request'): asserts ok { if (!ok) throw new Refused(400, message) }
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max
const sha = (s: string) => createHash('sha256').update(s).digest()

async function read(req: IncomingMessage, max: number): Promise<any> {
  const all: Buffer[] = []; let n = 0
  for await (const d of req) { n += d.length; if (n > max) throw new Refused(413, 'Too large'); all.push(d) }
  try { const v = all.length ? JSON.parse(Buffer.concat(all).toString('utf8')) : {}; need(v && typeof v === 'object'); return v } catch { throw new Refused(400, 'Bad request') }
}

export async function start(o: Options) {
  const pool = new pg.Pool({ connectionString: o.databaseUrl, max: 5, statement_timeout: 60000, connectionTimeoutMillis: 10000 }), now = o.now ?? Date.now
  pool.on('error', e => console.error('database:', e.message))
  await pool.query(SCHEMA)
  const q = (sql: string, ...a: unknown[]) => pool.query(sql, a)
  async function together<T>(f: (c: pg.PoolClient) => Promise<T>): Promise<T> {
    const c = await pool.connect()
    try { await c.query('BEGIN'); const r = await f(c); await c.query('COMMIT'); return r } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e } finally { c.release() }
  }

  /** So many calls a minute, for each laptop and each address. Kept in memory: if the host runs several copies, each counts for itself. */
  let calls = new Map<string, number>()
  const minute = setInterval(() => { calls = new Map() }, 60000)
  const limit = (who: string, most: number) => { const n = (calls.get(who) ?? 0) + 1; calls.set(who, n); if (n > most) throw new Refused(429, 'Too many requests. Please wait a minute.') }

  /** The app sends the one-time code. The answer comes straight from Google over TLS, so its claims are checked, and no signature is needed. */
  async function login(b: any) {
    need(isText(b.code, 2000) && isText(b.verifier, 200) && isText(b.nonce, 200) && isText(b.redirect, 60) && /^http:\/\/127\.0\.0\.1:\d+$/.test(b.redirect))
    const res = await fetch(o.googleToken ?? 'https://oauth2.googleapis.com/token', { method: 'POST', signal: AbortSignal.timeout(10000), body: new URLSearchParams({ grant_type: 'authorization_code', code: b.code, code_verifier: b.verifier, redirect_uri: b.redirect, client_id: o.clientId, client_secret: o.clientSecret }) }).catch(() => { throw new Refused(502, 'Google did not answer') })
    if (!res.ok) { console.error('google:', res.status); throw new Refused(401, 'Google did not accept this sign-in') }
    let c: any
    try { c = JSON.parse(Buffer.from((await res.json() as any).id_token.split('.')[1], 'base64url').toString('utf8')) } catch { throw new Refused(502, 'Google did not answer') }
    if (c.aud !== o.clientId || !['https://accounts.google.com', 'accounts.google.com'].includes(c.iss) || !(c.exp * 1000 > now()) || c.nonce !== b.nonce || !isText(c.sub, 255)) throw new Refused(401, 'Google did not accept this sign-in')
    const { rows: [u] } = await q('INSERT INTO users (google_sub) VALUES ($1) ON CONFLICT (google_sub) DO UPDATE SET google_sub = excluded.google_sub RETURNING id, wrapped', c.sub)
    const token = randomBytes(32).toString('base64url')
    await q('INSERT INTO sessions (hash, user_id) VALUES ($1, $2)', sha(token), u.id)
    await q('DELETE FROM sessions WHERE user_id = $1 AND hash NOT IN (SELECT hash FROM sessions WHERE user_id = $1 ORDER BY used_at DESC LIMIT $2)', u.id, LAPTOPS)
    return { token, user: String(u.id), wrapped: u.wrapped, email: String(c.email ?? ''), name: String(c.given_name ?? c.name ?? '') }
  }

  /** Takes what one laptop changed, and gives back what the others changed. The newest edit wins; what it replaced is kept for 90 days. */
  async function sync(user: string, session: Buffer, b: any) {
    need(Number.isSafeInteger(b.since) && b.since >= 0 && Array.isArray(b.items) && b.items.length <= 500)
    const items = b.items.map((x: any) => { need(x && isText(x.id, 64) && /^[0-9a-f]{64}$/.test(x.id) && Number.isSafeInteger(x.at) && isText(x.data, BODY)); return { id: x.id as string, at: Math.min(x.at, now() + 60000), data: Buffer.from(x.data, 'base64') } })
    return together(async c => {
      if (items.length) {
        // One at a time for each person, so the numbers are handed out in the order they become visible.
        let seq = Number((await c.query('SELECT seq FROM users WHERE id = $1 FOR UPDATE', [user])).rows[0].seq)
        const used = Number((await c.query('SELECT (SELECT coalesce(sum(length(data)), 0) FROM items WHERE user_id = $1) + (SELECT coalesce(sum(length(data)), 0) FROM old_items WHERE user_id = $1) AS n', [user])).rows[0].n)
        if (used + items.reduce((n: number, x: { data: Buffer }) => n + x.data.length, 0) > ROOM) throw new Refused(507, 'The online copy is full')
        for (const x of items) {
          const old = (await c.query('SELECT seq, at, session, data FROM items WHERE user_id = $1 AND id = $2', [user, x.id])).rows[0]
          const unseen = old && Number(old.seq) > b.since && !session.equals(old.session), wins = !unseen || x.at >= Number(old.at)
          if (unseen) await c.query('INSERT INTO old_items (user_id, id, at, data) VALUES ($1, $2, $3, $4)', [user, x.id, wins ? old.at : x.at, wins ? old.data : x.data])
          if (wins) await c.query('INSERT INTO items (user_id, id, seq, at, session, data) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (user_id, id) DO UPDATE SET seq = excluded.seq, at = excluded.at, session = excluded.session, data = excluded.data', [user, x.id, ++seq, x.at, session, x.data])
        }
        await c.query('UPDATE users SET seq = $2 WHERE id = $1', [user, seq])
      }
      const page = (await c.query(`SELECT id, seq, at, session, size, before FROM (SELECT id, seq, at, session, length(data) AS size, sum(length(data)) OVER (ORDER BY seq) - length(data) AS before FROM (SELECT * FROM items WHERE user_id = $1 AND seq > $2 ORDER BY seq LIMIT 501) a) b WHERE before < $3 ORDER BY seq`, [user, b.since, PAGE])).rows
      const last = page.length ? Number(page.at(-1).seq) : b.since
      const more = page.length > 0 && (await c.query('SELECT 1 FROM items WHERE user_id = $1 AND seq > $2 LIMIT 1', [user, last])).rows.length > 0
      const wanted = page.filter(r => !session.equals(r.session)).map(r => r.id)
      const full = wanted.length ? (await c.query('SELECT id, at, data FROM items WHERE user_id = $1 AND id = ANY($2) ORDER BY seq', [user, wanted])).rows : []
      return { seq: last, more, items: full.map(r => ({ id: r.id, at: Number(r.at), data: r.data.toString('base64') })) }
    })
  }

  async function answer(req: IncomingMessage): Promise<unknown> {
    // Shared hosting may put the app in a folder, and its firewall often lets only GET and POST through, so the real method comes in a header.
    const path = new URL(req.url ?? '/', 'http://x').pathname.replace(/^.*?(?=\/(health|google|login|sync|logout|others|me|key|relay|replies)(\/|$))/, '')
    const method = req.method === 'POST' ? String(req.headers['x-medsis-do'] ?? 'POST') : req.method, is = (m: string, p: string) => method === m && path === p
    // The host's own proxy adds the last address in the list; what comes before it could be made up.
    const from = String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)!.trim() || req.socket.remoteAddress || ''
    limit('from ' + from, 3000); if (path === '/login') limit('login ' + from, 60)
    if (is('GET', '/health')) { await q('SELECT 1'); return { ok: true } }
    if (is('GET', '/google')) return { clientId: o.clientId }
    if (is('POST', '/login')) return login(await read(req, 10000))

    const session = sha(String(req.headers['x-medsis-session'] ?? ''))
    const user = (await q(`UPDATE sessions SET used_at = now() WHERE hash = $1 AND used_at > now() - interval '180 days' RETURNING user_id`, session)).rows[0]?.user_id as string | undefined
    if (!user) throw new Refused(401, 'Please sign in with Google again')
    limit('laptop ' + session.toString('hex'), 600)
    if (is('POST', '/sync')) return sync(user, session, await read(req, BODY))
    if (is('POST', '/logout')) { await q('DELETE FROM sessions WHERE hash = $1', session); return {} }
    if (is('POST', '/others')) { await q('DELETE FROM sessions WHERE user_id = $1 AND hash <> $2', user, session); return {} }
    if (is('DELETE', '/me')) { await q('DELETE FROM users WHERE id = $1', user); return {} }
    if (is('PUT', '/key')) {
      const b = await read(req, 10000); need(isText(b.wrapped, 5000))
      // The first key is set once. Two laptops linking at the same moment can't both think they made it.
      const done = await q(`UPDATE users SET wrapped = $2 WHERE id = $1 AND ($3 OR wrapped IS NULL OR wrapped = $2)`, user, b.wrapped, b.first !== true)
      if (!done.rowCount) throw new Refused(409, 'This Google account already has a Medsis record')
      return {}
    }
    if (is('GET', '/relay')) {
      const { rows } = await q('SELECT addr, version, fetched FROM relay WHERE user_id = $1', user), r = await q('SELECT r.id, r.addr, r.data FROM replies r JOIN relay USING (addr) WHERE user_id = $1 ORDER BY r.id LIMIT 200', user)
      return { updates: rows, replies: r.rows.map(x => ({ id: String(x.id), addr: x.addr, data: x.data.toString('base64') })) }
    }
    const reply = path.match(/^\/replies\/(\d{1,18})$/)?.[1]
    if (reply && method === 'DELETE') { await q('DELETE FROM replies USING relay WHERE replies.id = $1 AND relay.addr = replies.addr AND relay.user_id = $2', reply, user); return {} }
    // The address comes from the invitation code, so knowing it already means knowing the code.
    const [, addr, part] = path.match(/^\/relay\/([0-9a-f]{32})\/?(reply|seen)?$/) ?? []
    if (addr && !part && method === 'PUT') {
      const b = await read(req, 2 * MB); need(isText(b.version, 64) && isText(b.data, 2 * MB))
      if ((await q('SELECT count(*)::int AS n FROM relay WHERE user_id = $1 AND addr <> $2', user, addr)).rows[0].n >= FAMILY) throw new Refused(507, 'Too many family members')
      const done = await q('INSERT INTO relay (addr, user_id, version, data) VALUES ($1, $2, $3, $4) ON CONFLICT (addr) DO UPDATE SET version = excluded.version, data = excluded.data WHERE relay.user_id = excluded.user_id', addr, user, b.version, Buffer.from(b.data, 'base64'))
      if (!done.rowCount) throw new Refused(403, 'Not allowed')
      return {}
    }
    if (addr && !part && method === 'DELETE') { await q('DELETE FROM relay WHERE addr = $1 AND user_id = $2', addr, user); return {} }
    if (addr && !part && method === 'GET') {
      const r = (await q('SELECT version, data FROM relay WHERE addr = $1', addr)).rows[0]
      if (!r) throw new Refused(404, 'Nothing here')
      return { version: r.version, data: r.data.toString('base64') }
    }
    // Only now is it said to have arrived: the other laptop has opened it.
    if (addr && part === 'seen' && method === 'PUT') { const b = await read(req, 1000); need(isText(b.version, 64)); await q('UPDATE relay SET fetched = $2 WHERE addr = $1 AND version = $2', addr, b.version); return {} }
    if (addr && part === 'reply' && method === 'POST') {
      const b = await read(req, 10000); need(isText(b.data, 5000))
      const done = await q('INSERT INTO replies (addr, data) SELECT $1, $2 FROM relay WHERE addr = $1 AND (SELECT count(*) FROM replies WHERE addr = $1) < 50', addr, Buffer.from(b.data, 'base64'))
      if (!done.rowCount) throw new Refused(404, 'Nothing here')
      return {}
    }
    throw new Refused(404, 'Nothing here')
  }

  const server = createServer(async (req, res) => {
    let status = 200, out: unknown
    try { out = await answer(req) } catch (e) { status = e instanceof Refused ? e.status : 500; out = { error: e instanceof Refused ? e.message : 'Something went wrong' }; if (status === 500) console.error(req.method, req.url?.replace(/[0-9a-f]{32}/, '…'), (e as Error).message) }
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'strict-transport-security': 'max-age=31536000', ...(status === 413 ? { connection: 'close' } : {}) }).end(JSON.stringify(out))
  })
  server.requestTimeout = 180000; server.headersTimeout = 15000
  const tidy = async () => { await q(`DELETE FROM old_items WHERE kept_at < now() - interval '90 days'`); await q(`DELETE FROM sessions WHERE used_at < now() - interval '180 days'`); await q(`DELETE FROM replies WHERE at < now() - interval '30 days'`) }
  const daily = setInterval(() => tidy().catch(e => console.error('tidy:', e.message)), 86400000)
  await new Promise<void>((ok, no) => { server.once('error', no); server.listen(o.port, o.host ?? '0.0.0.0', ok) })
  return { port: (server.address() as AddressInfo).port, query: q, close: async () => { clearInterval(daily); clearInterval(minute); server.closeAllConnections(); await new Promise(ok => server.close(ok)); await pool.end() } }
}
