/** Signing in, on this laptop. It never needs the internet. A linked Google account is a second way in, and her recovery code always works. */
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import type { Account } from '../shared/types.ts'
import { lock, unlock, writeSafely, type Keychain } from './vault.ts'

interface Stored { name: string; role: Account['role'] | 'family'; /* 'family' only from an older Medsis: now an account like any other */ password?: string; recovery: string; stay?: boolean; /** The key to everything on this disk, in a box for each way in. */ keys?: { os?: string; password?: string; recovery?: string }; /** The linked Google account, locked with that key. */ online?: string; /** Before the disk was locked, it was kept open. */ cloud?: Cloud; lock?: number; wrong?: number; waitUntil?: number }
/** The linked Google account. `key` encrypts what is sent; `wrapped` is that key, closed with her recovery code. No token: signed out, but changes still wait here. */
export interface Cloud { user: string; email: string; token: string | null; key: string; wrapped: string; unsent?: 'first' | 'again' }
const ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789' // no 0/O, 1/I/L, U
/** A code people can read out and type: groups of four, no look-alike letters. */
export const readable = (length: number) => { let s = ''; while (s.length < length) for (const b of randomBytes(32)) if (b < 240 && s.length < length) s += ALPHABET[b % 30]; return s.match(/.{1,4}/g)!.join('-') }
export const plainCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
/** What was typed, pasted, or copied from another scanner: the code alone, or the whole link in its QR code. */
export const inviteCode = (s: string) => plainCode(s.trim().replace(/^medsis:\/*join\/*/i, ''))

export const derive = (secret: string, salt: Buffer) => new Promise<Buffer>((ok, no) => scrypt(secret.normalize('NFKC'), salt, 32, { N: 1 << 16, r: 8, p: 1, maxmem: 1 << 27 }, (e, k) => (e ? no(e) : ok(k))))
const seal = async (secret: string) => { const salt = randomBytes(16); return `${salt.toString('hex')}:${(await derive(secret, salt)).toString('hex')}` }
const matches = async (secret: string, kept: string) => { const [salt, key] = kept.split(':').map(x => Buffer.from(x, 'hex')); return timingSafeEqual(await derive(secret, salt), key) }

export async function openAccount(file: string, now = Date.now, keychain: Keychain | null = null) {
  let kept: Stored | null = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null, open = false, key: Buffer | null = null, cloud: Cloud | undefined
  const save = () => { if (key && kept) { const { cloud: _, online: __, ...rest } = kept; kept = { ...rest, ...(cloud ? { online: lock(key, JSON.stringify(cloud), 'medsis-online-v1').toString('base64') } : {}) } } writeSafely(file, JSON.stringify(kept)) }
  const boxFor = async (secret: string) => { const salt = randomBytes(16); return `${salt.toString('hex')}:${lock(await derive(secret, salt), key!, 'medsis-disk-v1').toString('base64')}` }
  const openBox = async (secret: string, box: string) => { const [salt, b] = box.split(':'); return unlock(await derive(secret, Buffer.from(salt, 'hex')), Buffer.from(b, 'base64'), 'medsis-disk-v1') }
  function use(k: Buffer) { key = k; cloud = kept?.online ? JSON.parse(unlock(k, Buffer.from(kept.online, 'base64'), 'medsis-online-v1').toString('utf8')) : kept?.cloud }
  const toKeychain = async () => { const box = await keychain?.seal(key!.toString('hex')).catch(() => null); if (box) kept = { ...kept!, keys: { ...kept!.keys, os: box.toString('base64') } } }
  if (kept?.keys?.os && keychain) await keychain.open(Buffer.from(kept.keys.os, 'base64')).then(k => use(Buffer.from(k, 'hex')), () => {})
  // Stays signed in, also after a restart, until she locks it: only where the keychain could open the disk key.
  // Being closed counts as a quiet while, so with "lock by itself" on it starts locked.
  open = !!kept?.stay && !!key && !kept.lock
  const enter = () => { kept = { ...kept!, stay: true }; save(); open = true }
  async function attempt(way: 'password' | 'recovery', given: string) {
    const secret = way === 'recovery' ? plainCode(String(given)) : String(given), wait = (kept!.waitUntil ?? 0) - now()
    if (wait > 0) throw new Error(`Too many tries. Please wait ${Math.ceil(wait / 1000)} seconds.`)
    if (!await matches(secret, kept![way]!)) {
      const wrong = (kept!.wrong ?? 0) + 1 // kept on disk, so starting again does not give new tries
      kept = { ...kept!, wrong, ...(wrong >= 5 ? { waitUntil: now() + 30000 * 2 ** Math.min(wrong - 5, 5) } : {}) }; save()
      throw new Error(way === 'password' ? 'That password is not right' : 'That recovery code is not right')
    }
    kept = { ...kept!, wrong: undefined, waitUntil: undefined }
    if (!key) {
      const box = kept.keys?.[way]
      if (kept.keys && !box) throw new Error(way === 'password' ? 'Please use your recovery code this time' : 'Please use your password this time')
      use(box ? await openBox(secret, box) : randomBytes(32)) // none yet: this account is from before the disk was locked
    }
    if (!kept.keys?.[way]) kept = { ...kept, keys: { ...kept.keys, [way]: await boxFor(secret) } }
    await toKeychain(); save()
  }
  /** Her password, or the recovery code for someone who only uses Google. */
  const prove = (secret: string) => attempt(kept!.password ? 'password' : 'recovery', secret)
  const strong = (p: string) => { if (typeof p !== 'string' || p.length < 8) throw new Error('Please use at least 8 letters or numbers') }
  const setPassword = async (p: string) => { const secret = String(p), password = await seal(secret), box = await boxFor(secret); kept = { ...kept!, password, keys: { ...kept!.keys, password: box } } }
  const setRecovery = async (code: string) => { const secret = plainCode(code), recovery = await seal(secret), box = await boxFor(secret); kept = { ...kept!, recovery, keys: { ...kept!.keys, recovery: box } } }
  return {
    state: (): Account => ({ id: '', state: !kept ? 'new' : open ? 'open' : 'locked', name: kept?.name ?? '', role: kept?.role === 'maya' ? 'maya' : 'patient', password: !!kept?.password, keeps: !!keychain, lock: kept?.lock ?? null }),
    /** The key to the disk, once something has opened it. */
    key: () => key,
    isOpen: () => open,
    /** Returns the recovery code, shown once. */
    async create(name: string, password: string | null, role: Stored['role'], known?: string): Promise<string> {
      if (kept) throw new Error('There is already an account on this laptop')
      if (!String(name).trim()) throw new Error('Please write your name')
      if (password !== null) strong(password)
      const recovery = known ?? readable(16)
      key = randomBytes(32); cloud = undefined
      kept = { name: String(name).trim().slice(0, 60), role: role === 'maya' ? 'maya' : 'patient', recovery: '' }
      try { if (password !== null) await setPassword(password); await setRecovery(recovery); await toKeychain(); enter() } catch (e) { kept = null; key = null; throw e }
      return recovery
    },
    /** Returns a fresh recovery code when the old one can't open the disk yet, otherwise ''. */
    async signIn(password: string): Promise<string> {
      if (!kept) throw new Error('No account yet')
      await prove(password)
      let code = ''
      if (!kept.keys?.recovery) { code = readable(16); await setRecovery(code) }
      enter()
      return code
    },
    autoLock(minutes: number) { if (![0, 5, 30].includes(minutes)) throw new Error('Please choose a time'); if (kept && kept.lock !== minutes) { kept = { ...kept, lock: minutes }; save() } },
    /** After Google has said who it is. */
    enter,
    cloud: () => cloud,
    saveCloud(c: Partial<Cloud> | null) { if (!kept || !key) return; cloud = c ? { ...cloud!, ...c } : undefined; save() },
    signOut() { open = false; if (kept?.stay) { kept = { ...kept, stay: false }; save() } },
    check: (secret: string) => prove(secret),
    rename(name: string) { if (!String(name).trim()) throw new Error('Please write your name'); kept = { ...kept!, name: String(name).trim().slice(0, 60) }; save() },
    async change(old: string, next: string) { strong(next); await prove(old); await setPassword(next); save() },
    async newRecovery(password: string): Promise<string> { await prove(password); return this.freshCode() },
    /** Without asking who it is: only for someone who is signed in, and never straight from the window. */
    async freshCode(): Promise<string> { if (!open) throw new Error('Please sign in first'); const code = readable(16); await setRecovery(code); save(); return code },
    async reset(recovery: string, password: string): Promise<string> {
      if (!kept) throw new Error('No account yet')
      strong(password); await attempt('recovery', recovery)
      const next = readable(16)
      await setPassword(password); await setRecovery(next); enter()
      return next
    },
  }
}
