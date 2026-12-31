import { BookOpen, Cloud, CloudOff, KeyRound, Laptop, Lock, LogOut, Trash2, UserRound } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { Account, AiStatus, Online, Overview } from '../../shared/types.ts'
import { api, onStream } from './api.ts'
import { ambulance, setAmbulance } from './Help.tsx'
import { language, setLanguage, type Language } from './nepali/language.ts'
import { blend, grow } from './motion.ts'
import { setSounds } from './sound.ts'
import { GoogleMark, Icon, PageFrame, useBusy, type View } from './ui.tsx'

/** How it looks is kept for each person. The last one used is also the start for someone new. */
export interface Look { view: View; size: string; theme: string; lock: string; lang: Language; sound: string }
const START: Look = { view: 'simple', size: '17', theme: 'system', lock: '0', lang: 'en', sound: 'on' }
export const readLook = (id: string): Look => Object.fromEntries(Object.entries(START).map(([k, d]) => [k, localStorage.getItem(`${k}:${id}`) ?? (k === 'lock' ? null : localStorage.getItem(k)) ?? d])) as unknown as Look
export function showLook(l: Look) { const d = document.documentElement; d.dataset.theme = l.theme; d.dataset.view = l.view; d.style.fontSize = l.size + 'px'; setSounds(l.sound === 'on') }
export function useLook({ id, lock }: Account, onLock: () => void) {
  const [look, set] = useState(() => ({ ...readLook(id), ...(lock !== null ? { lock: String(lock) } : {}) }))
  if (language() !== look.lang) setLanguage(look.lang) // before anything below is drawn
  useEffect(() => { void api.autoLock(Number(look.lock)) }, [look.lock]) // kept with her account, not in the window
  useEffect(() => { showLook(look); for (const [k, v] of Object.entries(look)) { localStorage.setItem(`${k}:${id}`, v); if (k !== 'lock') localStorage.setItem(k, v) } }, [look, id])
  // Locks by itself after a quiet while, if she wants that. Her reminders go on.
  useEffect(() => {
    const wait = Number(look.lock) * 60000
    if (!wait) return
    let t = setTimeout(onLock, wait)
    const again = () => { clearTimeout(t); t = setTimeout(onLock, wait) }, on = ['pointerdown', 'pointermove', 'keydown', 'wheel']
    on.forEach(x => addEventListener(x, again, { passive: true }))
    return () => { clearTimeout(t); on.forEach(x => removeEventListener(x, again)) }
  }, [look.lock])
  return [look, (change: Partial<Look>) => set(l => ({ ...l, ...change }))] as const
}
export const SIZES = ['15', '17', '20', '23']

const Choice = ({ label, value, options, set }: { label: string; value: string; options: [string, string][]; set(v: string): void }) => <fieldset className="choice"><legend>{label}</legend><div className="seg">{options.map(([v, l]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => blend(() => set(v))}>{l}</button>)}</div></fieldset>
const Switch = ({ on, set, label, icon }: { on: boolean; set(v: boolean): void; label: string; icon: string }) => <button className="switch" role="switch" aria-checked={on} onClick={() => set(!on)}><Icon name={icon} size={26} /><b>{label}</b><i /></button>

export function Settings({ account, look, setLook, ai, data, refresh, say, onOut, onTour }: { account: Account; look: Look; setLook(c: Partial<Look>): void; ai: AiStatus | null; data: Overview; refresh(): Promise<unknown>; say(t: string): void; onOut(): void; onTour(): void }) {
  const [open, setOpen] = useState<'' | 'name' | 'password' | 'code' | 'delete' | 'link' | 'stop' | 'others' | 'online'>(''), [a, setA] = useState(''), [b, setB] = useState(''), [c, setC] = useState(''), [code, setCode] = useState(''), [busy, run] = useBusy()
  const show = (x: typeof open) => { setOpen(open === x ? '' : x); setA(x === 'name' ? account.name : ''); setB(''); setC(''); setCode('') }
  const go = (f: () => Promise<unknown>) => run(async () => { try { await f() } catch (e) { say((e as Error).message) } })
  const form = (f: () => Promise<unknown>, body: ReactNode, button: string, danger = false) => <form className="entry-form" ref={grow} onSubmit={(e: FormEvent) => { e.preventDefault(); go(f) }}>{body}<div className="row"><button className={`btn ${danger ? 'danger' : 'primary'}`} disabled={busy}>{button}</button><button type="button" className="btn" onClick={() => show('')}>Cancel</button></div></form>
  const pass = (label: string, v: string, set: (v: string) => void, kind: string) => <label>{label}<input type="password" required autoComplete={kind} value={v} onChange={e => set(e.target.value)} /></label>
  const out = () => go(async () => { await api.signOut(); onOut() }), r = data.reminders.settings
  const row = (id: typeof open, icon: ReactNode, label: string) => <button className="set-row" aria-expanded={open === id} onClick={() => show(id)}>{icon}<b>{label}</b></button>
  const [online, setOnline] = useState<Online | null>(null), [waiting, setWaiting] = useState(false), see = () => api.online().then(setOnline)
  useEffect(() => { see(); const off = onStream(s => { if (s.type === 'changed') see() }); return off }, [])
  const proof = () => account.password ? pass('Your password', a, setA, 'current-password') : <label>Your recovery code<input required autoComplete="off" spellCheck={false} value={a} onChange={e => setA(e.target.value)} /></label>
  const newCode = <div className="entry-form" ref={grow}><p>Write this down. The old code no longer works. On a new laptop you need it together with Google.</p><output className="big-code">{code}</output><button className="btn" onClick={() => show('')}>I have written it down</button></div>
  const link = async () => { setOpen('link'); setCode(''); setWaiting(true); try { const c = await api.linkGoogle(); await see(); if (c) setCode(c); else { setOpen(''); say('Linked again') } } catch (e) { setOpen(''); if ((e as Error).message !== 'Stopped') throw e } finally { setWaiting(false) } }
  const how = { synced: 'Everything is saved online too', waiting: 'Saving online…', offline: 'No internet now. I will catch up later.', full: 'The online copy is full. Everything is still safe here.', 'signed-out': 'Not linked now. Changes wait on this laptop.' }
  return <PageFrame title="Settings">
    <section className="who"><span className="avatar">{account.name[0]}</span><h2>{account.name}</h2><button className="btn" onClick={out}><LogOut size={18} />Log out</button></section>
    {online?.can && <section className="set-list" aria-label="Online">
      {online.email && <div className="set-row" role="status">{online.linked && online.state !== 'offline' ? <Cloud size={22} /> : <CloudOff size={22} />}<b>{how[online.state]}<small>{online.email}</small></b></div>}
      {!online.linked && <button className="set-row" disabled={waiting} onClick={() => go(link)}><GoogleMark /><b>{online.email ? 'Link Google again' : 'Link my Google account'}<small>Keeps a locked copy online, for you and the family you chose</small></b></button>}
      {open === 'link' && (code ? newCode : waiting ? <div className="entry-form" ref={grow}><p>Finish in your browser. Google opened there.</p><button className="btn" onClick={() => api.cancelGoogle()}>Cancel</button></div> : null)}
      {online.linked && row('stop', <CloudOff size={22} />, 'Stop saving online')}
      {open === 'stop' && form(async () => { await api.unlinkGoogle(); await see(); show('') }, <p>This laptop keeps everything. The online copy stays as it is now.</p>, 'Stop')}
      {online.linked && row('others', <Laptop size={22} />, 'I lost a laptop')}
      {open === 'others' && form(async () => { await api.signOutOthers(a); show(''); say('Your other laptops are signed out') }, <><p>This signs out all your other laptops from the online copy. Link the ones you still have again. What is on a lost laptop stays locked.</p>{proof()}</>, 'Sign out the others')}
      {online.linked && row('online', <Trash2 size={22} />, 'Delete my online copy')}
      {open === 'online' && form(async () => { await api.deleteOnline(a); await see(); show(''); say('The online copy is gone') }, <><p>This laptop keeps everything. The online copy can't be brought back.</p>{proof()}</>, 'Delete the online copy', true)}
    </section>}
    <section className="switches" aria-label="Looking after you">
      <Switch icon="pill" label="Remind me of my meds" on={r.tablets} set={v => go(async () => { await api.setReminders({ ...r, tablets: v }); await refresh() })} />
      <Switch icon="heart" label="Ask how I am" on={r.checkins} set={v => go(async () => { await api.setReminders({ ...r, checkins: v }); await refresh() })} />
      <Switch icon="leaf" label="One good habit a day" on={r.habits} set={v => go(async () => { await api.setReminders({ ...r, habits: v }); await refresh() })} />
      <Switch icon="sound" label="Sounds" on={look.sound === 'on'} set={v => setLook({ sound: v ? 'on' : 'off' })} />
      <Switch icon="people" label="Tell my family on home Wi-Fi" on={data.sharing.on} set={v => go(async () => { await api.setSharing(v); await refresh() })} />
      {online?.linked && <Switch icon="people" label="Tell my family online" on={online.family} set={v => go(async () => { await api.setOnlineFamily(v); await see(); await refresh() })} />}
    </section>
    <label className="ambulance"><Icon name="urgent" size={26} /><span>Ambulance number</span><input type="tel" defaultValue={ambulance()} onBlur={e => { setAmbulance(e.target.value); e.target.value = ambulance() }} /></label>
    <section className="choices">
      <Choice label="Language" value={look.lang} set={v => setLook({ lang: v as Language })} options={[['en', 'English'], ['ne', 'नेपाली']]} />
      <Choice label="Letters" value={look.size} set={size => setLook({ size })} options={[['15', 'Small'], ['17', 'Medium'], ['20', 'Large'], ['23', 'Very large']]} />
      <Choice label="Colours" value={look.theme} set={theme => setLook({ theme })} options={[['light', 'Light'], ['dark', 'Dark'], ['system', 'Auto']]} />
      <Choice label="Show me" value={look.view} set={v => setLook({ view: v as View })} options={[['simple', 'Simple'], ['compact', 'Compact'], ['technical', 'Technical']]} />
      <Choice label="Lock by itself" value={look.lock} set={lock => setLook({ lock })} options={[['0', 'Never'], ['5', '5 minutes'], ['30', '30 minutes']]} />
    </section>
    <section className="set-list" aria-label="Help"><button className="set-row" onClick={onTour}><BookOpen size={22} /><b>Show me what you can do</b></button></section>
    <section className="set-list" aria-label="Your account">
      {row('name', <UserRound size={22} />, 'Change my name')}
      {open === 'name' && form(async () => { await api.rename(a); show(''); onOut(); say('Changed') }, <label>Your name<input autoFocus required value={a} onChange={e => setA(e.target.value)} /></label>, 'Save')}
      {row('password', <Lock size={22} />, account.password ? 'Change my password' : 'Choose a password')}
      {open === 'password' && form(async () => { if (b !== c) throw new Error('The two new passwords are different'); await api.changePassword(a, b); show(''); onOut(); say('Your password is saved') }, <>{account.password ? pass('Password now', a, setA, 'current-password') : proof()}{pass('New password', b, setB, 'new-password')}{pass('New password again', c, setC, 'new-password')}</>, 'Change')}
      {row('code', <KeyRound size={22} />, 'New recovery code')}
      {open === 'code' && (code ? newCode : form(async () => setCode(await api.newRecovery(a)), proof(), 'Make a new code'))}
      {row('delete', <Trash2 size={22} />, 'Delete everything of mine')}
      {open === 'delete' && form(async () => { await api.deleteAccount(a); onOut() }, <><p>This removes {account.name}'s papers, notes and account from this laptop. It can't be undone.{online?.email && ' Your online copy stays, unless you delete that first.'}</p>{proof()}</>, 'Delete everything', true)}
    </section>
    <p className="note">{online?.linked ? 'What goes online is locked, and only you and the people you chose can open it.' : data.sharing.on ? 'Shared on your home Wi-Fi with the people you chose, and nowhere else.' : 'Everything stays on this laptop, locked.'} {`AI: ${ai?.state === 'ready' ? `${ai.model}, on this laptop` : 'not running'}.`}</p>
  </PageFrame>
}
