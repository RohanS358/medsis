/**
 * The online half, which she may switch on by linking a Google account. The laptop's own copy always comes first:
 * every change is saved here at once, waits in a queue, and is sent when there is internet. Nothing in the app waits for this file.
 * Everything is encrypted before it leaves, with a key the server never sees. Her recovery code opens that key on a new laptop.
 */
import { createHash, createHmac, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { derive, plainCode, type Cloud } from './account.ts'
import type { Change, Db, Row } from './db.ts'
import { lock, unlock } from './vault.ts'

export interface Login { token: string; user: string; wrapped: string | null; email: string; name: string }
export interface Who { name: string; role: 'maya' | 'patient' | /** From an older Medsis. */ 'family' }
export type Link = 'synced' | 'waiting' | 'offline' | 'signed-out' | 'full'

/** Puts the key in a box that only her recovery code opens. */
export async function wrapKey(key: string, code: string, who: Who): Promise<string> { const salt = randomBytes(16); return `${salt.toString('hex')}:${lock(await derive(plainCode(code), salt), JSON.stringify({ key, ...who }), 'medsis-key-v1').toString('base64')}` }
export async function unwrapKey(wrapped: string, code: string): Promise<Who & { key: string }> {
  const [salt, box] = wrapped.split(':')
  try { return JSON.parse(unlock(await derive(plainCode(code), Buffer.from(salt, 'hex')), Buffer.from(box, 'base64'), 'medsis-key-v1').toString('utf8')) } catch { throw new Error('That recovery code is not right') }
}
/** The server sees only this: not which table a line is from, nor what it says. */
export const sealItem = (key: string, c: { tbl: string; key: string; row: Row | null }) => { const k = Buffer.from(key, 'hex'), id = createHmac('sha256', k).update(`${c.tbl}\0${c.key}`).digest('hex'); return { id, data: lock(k, JSON.stringify(c), id).toString('base64') } }
export const openItem = (key: string, x: { id: string; data: string }) => JSON.parse(unlock(Buffer.from(key, 'hex'), Buffer.from(x.data, 'base64'), x.id).toString('utf8')) as { tbl: string; key: string; row: Row | null }

/** Health information goes only over an encrypted connection. A server on this same computer is for trying things out. */
export function serverUrl(raw: string | undefined): string | null {
  try { const u = new URL(raw ?? ''); return u.protocol === 'https:' || (u.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(u.hostname)) ? u.origin + u.pathname.replace(/\/+$/, '') : null } catch { return null }
}

export class Answer extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status } }
const PAGE = (title: string, text: string) => `<!doctype html><meta charset="utf-8"><title>Medsis</title><body style="font:18px system-ui;display:grid;place-content:center;min-height:90vh;text-align:center;color:#195a5f;background:#fbf8f4"><h1>${title}</h1><p>${text}</p>`
const MAX_ITEM = 25e6

export interface Hooks {
  server: string | null; openUrl?: (url: string) => void
  cloud(): Cloud | undefined; saveCloud(c: Partial<Cloud>): void
  db: Db
  /** Papers and her name are not in the database, so they are read and put in place by the backend. */
  readOther(tbl: string, key: string): Row | null
  applyOther(c: { tbl: string; key: string; row: Row | null }): Promise<void>
  /** After each round, for what goes to family. */
  after(): Promise<void>
  changed(): void
}

export function createOnline(h: Hooks) {
  let state: Link = h.cloud()?.token ? 'waiting' : 'signed-out', at = 0, running: Promise<void> | null = null, again = false, tried = 0, timer: NodeJS.Timeout | undefined, signing: AbortController | null = null
  const stop = new AbortController()
  const show = (s: Link) => { if (s !== state) { state = s; h.changed() } }

  async function ask<T = any>(method: string, path: string, body?: object, token = h.cloud()?.token): Promise<T> {
    if (!h.server) throw new Error('Medsis has no online server set up')
    const res = await fetch(h.server + path, { method: method === 'GET' ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.any([stop.signal, AbortSignal.timeout(path === '/sync' ? 120000 : 15000)]), headers: { ...(token ? { 'x-medsis-session': token } : {}), 'x-medsis-do': method, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }).catch(() => { throw new Answer(0, /^http:/.test(h.server!) ? 'The Medsis server on this computer is not running. Close Medsis, start Docker, and open Medsis again with: npm start' : 'I can\'t reach the Medsis server right now. Everything here still works.') })
    const out = await res.json().catch(() => { throw new Answer(0, 'The connection was lost') }) as any
    if (!res.ok) throw new Answer(res.status, out.error ?? 'The server did not answer')
    return out
  }

  /** Google's own page opens in her normal browser, so Medsis never sees her Google password. The answer comes back to this laptop only. */
  async function login(): Promise<Login> {
    signing?.abort()
    const mine = signing = new AbortController(), { clientId } = await ask('GET', '/google', undefined, null)
    const state = randomBytes(24).toString('base64url'), nonce = randomBytes(24).toString('base64url'), verifier = randomBytes(48).toString('base64url')
    const door = createServer()
    try {
      await new Promise<void>((ok, no) => { door.once('error', no); door.listen(0, '127.0.0.1', ok) })
      const redirect = `http://127.0.0.1:${(door.address() as AddressInfo).port}`
      const code = new Promise<string>((ok, no) => {
        const late = setTimeout(() => no(new Error('That took too long. Please try again.')), 300000)
        mine.signal.addEventListener('abort', () => { clearTimeout(late); no(new Error('Stopped')) })
        door.on('request', (req, res) => {
          const q = new URL(req.url ?? '/', redirect), good = q.pathname === '/' && q.searchParams.get('state') === state, c = q.searchParams.get('code')
          res.writeHead(good ? 200 : 404, { 'content-type': 'text/html; charset=utf-8', connection: 'close' }).end(!good ? '' : c ? PAGE('You can go back to Medsis', 'This page can be closed.') : PAGE('Nothing was changed', 'You can close this page and try again in Medsis.'))
          if (good) { clearTimeout(late); if (c) ok(c); else no(new Error('Google sign-in was not finished')) }
        })
      })
      code.catch(() => {})
      h.openUrl?.('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: clientId, redirect_uri: redirect, response_type: 'code', scope: 'openid email profile', state, nonce, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', prompt: 'select_account' }))
      return await ask<Login>('POST', '/login', { code: await code, verifier, nonce, redirect }, null)
    } finally { door.close(); door.closeIdleConnections(); if (signing === mine) signing = null }
  }

  async function round() {
    const c = h.cloud()
    if (!c?.token) return
    if (c.unsent) { await ask('PUT', '/key', { wrapped: c.wrapped, first: c.unsent === 'first' }); if (h.cloud()?.wrapped === c.wrapped) h.saveCloud({ unsent: undefined }) }
    for (let more = true, touched = false; more || touched;) {
      const out: Change[] = [], items: { id: string; at: number; data: string }[] = []
      let size = 0
      const waiting = h.db.outgoing(200)
      for (const w of waiting) {
        const row = w.row === undefined ? h.readOther(w.tbl, w.key) : w.row, s = sealItem(c.key, { tbl: w.tbl, key: w.key, row })
        if (s.data.length > MAX_ITEM * 4 / 3) { console.error('sync: too large to send', w.tbl); h.db.sent([w.n]); continue }
        if (out.length && size + s.data.length > 6e6) break
        size += s.data.length; out.push(w); items.push({ id: s.id, at: w.at, data: s.data })
      }
      const back = await ask<{ seq: number; more: boolean; items: { id: string; at: number; data: string }[] }>('POST', '/sync', { since: h.db.since(), items })
      if (stop.signal.aborted || h.cloud()?.key !== c.key) return
      const got: { tbl: string; key: string; at: number; row: Row | null }[] = []
      for (const x of back.items) try { got.push({ ...openItem(c.key, x), at: x.at }) } catch { console.error('sync: a line could not be opened') }
      h.db.sent(out.map(x => x.n))
      for (const g of got) if (!h.db.isTable(g.tbl) && !h.db.newer(g)) { await h.applyOther(g); h.db.forget(g) }
      h.db.apply(got.filter(g => h.db.isTable(g.tbl)), back.seq)
      if (got.length) h.changed()
      more = back.more; touched = out.length > 0 && h.db.pending() > 0
    }
    h.db.tidy()
    await h.after()
    at = Date.now(); show('synced')
  }
  /** One round at a time. Asking during a round means one more after it. */
  function sync(): Promise<void> {
    if (!h.server || !h.cloud()?.token || stop.signal.aborted) return Promise.resolve()
    if (running) { again = true; return running }
    tried = Date.now()
    return running = (async () => {
      do {
        again = false
        await round().catch(e => {
          if (stop.signal.aborted) return
          const s = e instanceof Answer ? e.status : -1
          // 409: another laptop linked this Google account a moment earlier.
          if (s === 401 || s === 409) { h.saveCloud({ token: null }); show('signed-out') }
          else { if (s !== 0) console.error('sync:', e.message); show(s === 507 ? 'full' : 'offline') }
          again = false
        })
      } while (again && !stop.signal.aborted)
    })().finally(() => { running = null; if (state === 'synced') soon() }) // what family answered in this round goes to her other laptops
  }
  function soon() { if (h.cloud()?.token && !stop.signal.aborted && h.db.pending()) { clearTimeout(timer); timer = setTimeout(() => void sync(), 1500) } }
  return {
    login, ask, sync, soon,
    cancel: () => signing?.abort(),
    live: () => !!h.server && !!h.cloud()?.token,
    tick: () => { if (Date.now() - tried > 55000) void sync() },
    status: () => ({ state: !h.cloud()?.token ? 'signed-out' as const : state === 'synced' && h.db.pending() ? 'waiting' as const : state === 'signed-out' ? 'waiting' as const : state, at }),
    close: () => { clearTimeout(timer); signing?.abort(); stop.abort() },
  }
}
