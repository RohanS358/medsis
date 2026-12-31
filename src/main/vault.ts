/**
 * Everything of hers on this laptop's disk is locked with one key, made here and never written down as it is.
 * It is kept in up to three boxes: the computer's own keychain opens one, so Medsis can start without asking; her password and her recovery code open the others.
 */
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto'
import { closeSync, existsSync, fsyncSync, openSync, readFileSync, renameSync, writeSync } from 'node:fs'

/** AES-256-GCM. `about` ties a box to its purpose, so one can't be passed off as another. */
export function lock(key: Buffer, data: string | Buffer, about: string): Buffer { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv); c.setAAD(Buffer.from(about)); return Buffer.concat([iv, c.update(data as Buffer), c.final(), c.getAuthTag()]) }
export function unlock(key: Buffer, b: Buffer, about: string): Buffer {
  if (b.length < 28) throw new Error('Damaged')
  const d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12), { authTagLength: 16 }); d.setAAD(Buffer.from(about)); d.setAuthTag(b.subarray(-16))
  return Buffer.concat([d.update(b.subarray(12, -16)), d.final()])
}
export const nameFor = (key: Buffer, what: string) => createHmac('sha256', key).update(`name\0${what}`).digest('hex').slice(0, 32)

/** Either the old file or the whole new one is there, even if the power goes. With `keep`, the one before stays beside it. */
export function writeSafely(path: string, data: Buffer | string, keep = false) {
  const fresh = path + '.new', f = openSync(fresh, 'w', 0o600), b = Buffer.from(data as Buffer)
  try { for (let at = 0; at < b.length;) at += writeSync(f, b, at); fsyncSync(f) } finally { closeSync(f) }
  if (keep && existsSync(path)) renameSync(path, path + '.old')
  renameSync(fresh, path)
}
/** Reads a locked file. If it is damaged or missing: the one that was just being put in place, then the one before. null: there is none. */
export function readLocked(path: string, key: Buffer, about: string): Buffer | null {
  const there = [path, path + '.new', path + '.old'].filter(p => existsSync(p))
  for (const p of there) try { return unlock(key, readFileSync(p), about) } catch { console.error('damaged file:', about) }
  if (there.length) throw new Error('The saved records on this laptop are damaged and could not be opened')
  return null
}
/** The computer's keychain: GNOME or KDE wallet, macOS Keychain, Windows DPAPI. */
export interface Keychain { seal(secret: string): Promise<Buffer>; open(box: Buffer): Promise<string> }
