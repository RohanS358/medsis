/**
 * Sharing with family, without any outside service.
 * Maya's laptop makes an update sealed with a key that only one contact has. It travels in one of two ways:
 *   - over the home network, where the contact's copy of Medsis asks this laptop for it;
 *   - as a file Maya sends herself, for someone far away.
 * Either way it is unreadable to anyone without that contact's invitation code.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import { networkInterfaces } from 'node:os'
import { connect } from 'node:net'
import type { About, Alert, Contact, Overview, Shares, Update } from '../shared/types.ts'
import { daysBetween, human, sign } from '../shared/dates.ts'
import { isQuiet, story } from '../shared/episodes.ts'
import { mark, shown, summary } from '../shared/summary.ts'
import { plainCode } from './account.ts'

const derive = (code: string, use: string) => Buffer.from(hkdfSync('sha256', plainCode(code), 'medsis-family-v1', use, 32))
/** Says which contact an update is for, without revealing the key. */
export const addressee = (code: string) => derive(code, 'id').toString('hex').slice(0, 32)
export const CODE_LENGTH = 32 // about 157 bits
export const PORT = 47600
/** An update is a few hundred kilobytes at most. The phone has the same limit. */
export const MAX_UPDATE = 5e6

/** `use` keeps the messages apart: an update can never be passed off as a reply, nor as the receipt for itself. */
type Use = 'key' | 'reply' | 'seen'
export function sealUpdate(u: object, code: string, use: Use = 'key'): Buffer {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', derive(code, use), iv), id = Buffer.from(addressee(code))
  c.setAAD(id)
  return Buffer.concat([Buffer.from('MEDSIS1'), id, iv, c.update(JSON.stringify(u), 'utf8'), c.final(), c.getAuthTag()])
}
export function openUpdate<T = Update>(b: Buffer, code: string, use: Use = 'key'): T {
  const id = Buffer.from(addressee(code))
  if (b.length < 80 || b.length > MAX_UPDATE || b.subarray(0, 7).toString() !== 'MEDSIS1') throw new Error('This is not a Medsis update')
  if (!b.subarray(7, 39).equals(id)) throw new Error('This update is for someone else, or the code is not right')
  try {
    const d = createDecipheriv('aes-256-gcm', derive(code, use), b.subarray(39, 51)); d.setAAD(id); d.setAuthTag(b.subarray(-16))
    return JSON.parse(d.update(b.subarray(51, -16), undefined, 'utf8') + d.final('utf8'))
  } catch { throw new Error('This update is damaged or was changed') }
}

/** Words written to Maya, turned round so her daughter doesn't think they are about herself. */
export const aboutHer = (t: string, name: string) => t.replace(/\bYour\b/g, `${name}'s`).replace(/\bYou\b/g, name).replace(/\byour\b/g, 'their').replace(/\byou\b/g, 'they').replace(/\bI can't judge that\./, 'Medsis can\'t judge that.')

/** The same limits as `cut` on the phone: nothing that was not chosen for this person. */
export function cutAbout(a: About, s: Shares): About {
  const doctor = s.visits && s.history
  return {
    sex: s.results || s.history ? a.sex : '', mood: s.history ? a.mood : '', resting: s.history && a.resting, steps: s.history ? a.steps : null,
    done: s.reminders ? a.done : 0, of: s.reminders ? a.of : 0, streak: s.reminders ? a.streak : 0,
    organs: !s.results ? [] : s.reminders ? a.organs : a.organs.map(o => ({ ...o, done: 0, of: 0, care: 0 })), conditions: s.history ? a.conditions : [],
    said: doctor ? a.said : [], saidBy: doctor ? a.saidBy : '', papers: s.visits && s.results ? a.papers : [], looks: s.medicines ? a.looks : {},
  }
}
function aboutOf(o: Overview): About {
  const r = summary(o), p = o.progress
  return {
    sex: r.sex, mood: o.moods.at(-1)?.mood ?? '', resting: p.resting, done: p.done, of: p.goals.length, streak: p.streak, steps: p.steps ?? null,
    organs: r.spots.map(x => { const m = x.series && mark(x.series); return { id: x.id, label: x.label, value: x.value, more: x.more, mark: m?.is ?? null, critical: !!m?.critical, number: x.series ? shown(x.series.points.at(-1)!) : '', unit: x.series?.unit ?? '', done: 0, of: 0, care: 0 } }),
    conditions: r.conditions.map(f => ({ text: f.text, more: f.more ?? '' })), said: r.assessment?.facts.map(f => f.text) ?? [], saidBy: r.assessment?.by ?? '',
    papers: o.docs.filter(d => d.personal).toReversed().map(d => ({ text: d.title, more: [d.date && human(d.date), d.author || d.org].filter(Boolean).join(', ') })), looks: o.looks,
  }
}

/** What one contact may see, by Maya's choice. `replies` are what this contact said back, by item. */
export function buildUpdate(o: Overview, c: Contact, name: string, at: string, replies: Map<string, string>, missed: string[]): Update {
  const s = c.shares, none: never[] = [], cut = (a: Alert) => ({ level: a.level, title: aboutHer(a.title, name), body: aboutHer(a.body, name) })
  const old = new Set(o.history.filter(e => e.category === 'reading' && !!e.data.when && e.data.when < at.slice(0, 10)).map(e => e.id))
  const recent = o.episodes.filter(e => (e.urgent ? s.warnings : s.history) && daysBetween(e.at.slice(0, 10), at.slice(0, 10)) < 14), told = new Set(recent.filter(e => e.urgent).map(e => e.entryId))
  return {
    from: name, at, shares: s,
    episodes: recent.toReversed().map(e => ({ id: e.id, what: e.what, urgent: e.urgent, said: e.said, at: e.at, over: e.over, quiet: isQuiet(e, at), mistake: !!e.answers.mistake, story: story(e), reply: replies.get(`e${e.id}`) ?? '' })),
    notes: o.notes.filter(n => n.contactId === c.id && daysBetween(n.at.slice(0, 10), at.slice(0, 10)) < 14).toReversed().map(n => ({ id: n.id, text: n.text, at: n.at, reply: replies.get(`n${n.id}`) ?? '' })),
    // A danger sign is told once, as itself, not a second time as something to check.
    // A number she measured is urgent on that day only, the same as on her own screen. Later it is something to check, or it would alarm them every day.
    alerts: s.warnings ? o.alerts.filter(a => a.level !== 'note' && !a.refs.some(r => r.kind === 'you' && told.has(r.entryId)))
      .map(a => cut(a.level === 'urgent' && a.refs.some(r => r.kind === 'you' && old.has(r.entryId)) ? { ...a, level: 'check' } : a)) : none,
    disagreements: s.medicines ? o.disagreements.filter(d => !d.question?.done).map(d => ({ title: d.title, settled: aboutHer(d.settled, name) })) : none,
    medicines: s.medicines ? o.medicines.map(m => ({ name: m.name, status: m.status, mg: m.mg, how: m.how, purpose: m.purpose, since: m.since })) : none,
    allergies: s.medicines ? o.allergies : none,
    doses: s.reminders && o.reminders.settings.tablets ? o.reminders.slots.map(x => ({ name: x.name, time: x.time, icon: sign(x), medicines: s.medicines ? x.medicines : [], state: o.reminders.taken.includes(x.id) ? 'taken' as const : missed.includes(x.id) ? 'missed' as const : 'later' as const })) : null,
    reminders: s.reminders ? o.reminders.own.map(({ text, date, time }) => ({ text, date, time })) : none,
    results: s.results ? o.series.map(x => ({ label: x.label, unit: x.unit, range: x.range, points: x.points.map(p => ({ date: p.date, value: p.value, value2: p.value2 })), doctorSays: x.doctorSays && { text: x.doctorSays.text, date: x.doctorSays.date } })) : none,
    upcoming: s.visits ? o.upcoming.map(({ id, title, when, date, note }) => ({ id, title, when, date, note: aboutHer(note, name) })) : none,
    // Questions mention medicines, results and her own notes, so they go only to someone who may see all of those.
    questions: s.visits && s.medicines && s.results && s.history ? o.questions.filter(q => !q.done).map(q => q.text) : none,
    history: s.history ? o.history.map(e => ({ category: e.category, data: e.data })) : none,
    about: cutAbout(aboutOf(o), s),
  }
}

/** Only addresses inside a home network. Health information is never fetched from, or offered to, the internet. */
export const isHome = (ip: string) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|127\.)/.test(ip.replace(/^::ffff:/, ''))
/** Not the ones that only lead to programs on this computer. */
const INSIDE = /^(docker|br-|veth|virbr|vmnet|tun|tap)|vethernet|virtualbox|vmware/i
export const homeAddresses = () => Object.entries(networkInterfaces()).filter(([n]) => !INSIDE.test(n)).flatMap(([, x]) => x ?? [])
  .filter(x => x.family === 'IPv4' && !x.internal && isHome(x.address) && !x.address.startsWith('169.254')).map(x => x.address)
export const homeAddress = () => homeAddresses()[0] ?? null

/** What the family can say back with one tap. Fixed words, so nothing else can be put on her screen. */
export const REPLIES = ['I am calling you now', 'I am coming to you', 'I have seen it']
export interface Door { update(id: string): Buffer | null; /** True if it was hers to take. */ reply(id: string, sealed: Buffer): boolean; /** The receipt: their app could open the update. True if it was a real one. */ seen(id: string, sealed: Buffer): boolean }

const body = (req: IncomingMessage) => new Promise<Buffer | null>(ok => { const all: Buffer[] = []; let n = 0; req.on('data', d => { n += d.length; if (n > 2000) { ok(null); req.destroy() } else all.push(d) }); req.on('end', () => ok(Buffer.concat(all))); req.on('error', () => ok(null)) })
const open = new Map<number, { server: Server; doors: Set<Door> }>()

/**
 * Offers sealed updates on the home network, and takes sealed replies. Someone without the code learns nothing, not even whether a contact exists.
 * Everyone on this laptop shares one server; each only answers for their own contacts. Returns a way to stop.
 */
export async function startSharing(door: Door, port = PORT): Promise<() => void> {
  if (!open.has(port)) {
    const doors = new Set<Door>()
    const server = createServer(async (req, res) => {
      const [, kind, id] = req.url?.match(/^\/(update|reply|seen)\/([0-9a-f]{32})$/) ?? [], near = isHome(req.socket.remoteAddress ?? '')
      let out: Buffer | null = null
      try {
        if (near && id && kind === 'update' && req.method === 'GET') for (const d of doors) out ??= d.update(id)
        if (near && id && (kind === 'reply' || kind === 'seen') && req.method === 'POST') { const b = await body(req); if (b && [...doors].some(d => d[kind](id, b))) out = Buffer.from('ok') }
      } catch (e) { console.error('sharing:', (e as Error).message); out = null }
      res.writeHead(out ? 200 : 404, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' }).end(out ?? undefined)
    })
    server.maxConnections = 50; server.requestTimeout = 5000; server.headersTimeout = 5000
    open.set(port, { server, doors })
    await new Promise<void>((ok, no) => { server.once('error', no); server.listen(port, '0.0.0.0', ok) }).catch(e => { open.delete(port); throw e })
  }
  const { server, doors } = open.get(port)!
  doors.add(door)
  return () => { doors.delete(door); if (!doors.size && open.get(port)?.server === server) { open.delete(port); server.closeAllConnections(); server.close() } }
}

const homeUrl = (address: string) => {
  const m = address.trim().match(/^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{2,5}))?$/)
  if (!m || !isHome(m[1])) throw new Error('That is not an address on a home network. It looks like 192.168.1.20')
  return `http://${m[1]}:${m[2] ?? PORT}`
}
const away = () => { throw new Error('I can\'t reach them. Is their Medsis open, on the same Wi-Fi?') }
export async function sendReply(address: string, code: string, reply: { item: string; words: string }): Promise<void> {
  const res = await fetch(`${homeUrl(address)}/reply/${addressee(code)}`, { method: 'POST', body: new Uint8Array(sealUpdate(reply, code, 'reply')), signal: AbortSignal.timeout(5000), redirect: 'error' }).catch(away)
  if (!res.ok) throw new Error('Their Medsis did not take the reply. Please call instead.')
}
/** Tells her Medsis that this update was opened and kept here. If it gets lost, the next one is confirmed instead. */
export async function sendSeen(address: string, code: string, version: string): Promise<void> {
  await fetch(`${homeUrl(address)}/seen/${addressee(code)}`, { method: 'POST', body: new Uint8Array(sealUpdate({ version }, code, 'seen')), signal: AbortSignal.timeout(5000), redirect: 'error' }).catch(() => {})
}
export async function fetchUpdate(address: string, code: string): Promise<Update> {
  const res = await fetch(`${homeUrl(address)}/update/${addressee(code)}`, { signal: AbortSignal.timeout(5000), redirect: 'error' }).catch(away)
  if (!res.ok) throw new Error('Their Medsis did not recognise this code. Sharing may have been turned off.')
  return openUpdate(await atMost(res, MAX_UPDATE), code)
}
/** Whoever answers may send without end, so it is counted while it arrives. */
async function atMost(res: Response, most: number): Promise<Buffer> {
  const all: Uint8Array[] = []
  let n = 0
  for await (const part of res.body ?? []) { n += part.length; if (n > most) throw new Error('This is not a Medsis update'); all.push(part) }
  return Buffer.concat(all)
}

const answers = (host: string, port: number) => new Promise<boolean>(ok => {
  const s = connect({ host, port, timeout: 700 }), end = (yes: boolean) => { s.destroy(); ok(yes) }
  s.once('connect', () => end(true)).once('timeout', () => end(false)).once('error', () => end(false))
})
/** Where they were last time, and otherwise everyone in this home, as on the phone: nobody has to type an address, also when the router gives out new ones. */
export async function find(code: string, last: string, everyone: boolean, mine = homeAddresses(), port = PORT): Promise<{ address: string; update: Update }> {
  let why = new Error('They are not on this Wi-Fi now'), got: { address: string; update: Update } | null = null
  if (last) try { return { address: last, update: await fetchUpdate(last, code) } } catch (e) { why = e as Error }
  const nets = [...new Set(mine.filter(isHome).map(ip => ip.slice(0, ip.lastIndexOf('.'))))].slice(0, 3), until = Date.now() + 15000
  const hosts = everyone ? nets.flatMap(n => Array.from({ length: 254 }, (_, i) => `${n}.${i + 1}`)) : []
  const look = async () => {
    for (let h; !got && Date.now() < until && (h = hosts.shift());) if (await answers(h, port)) {
      const address = port === PORT ? h : `${h}:${port}`, update = await fetchUpdate(address, code).catch(() => null)
      if (update) got ??= { address, update }
    }
  }
  await Promise.all(Array.from({ length: 48 }, look))
  if (!got) throw why
  return got as { address: string; update: Update }
}
