import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { Account, Online } from '../../shared/types.ts'
import { api } from './api.ts'
import { language, setLanguage } from './nepali/language.ts'
import { arrive } from './motion.ts'
import { GoogleMark, Icon, Mark, useBusy } from './ui.tsx'

/** Signing in happens on this laptop and works with the internet off. Google is a choice, for someone who wants their record on more than one laptop. */
export function Login({ account, onIn }: { account: Account; onIn(): void }) {
  const [role, setRole] = useState<Account['role'] | null>(null), [name, setName] = useState(''), [password, setPassword] = useState(''), [again, setAgain] = useState('')
  const [forgot, setForgot] = useState(false), [code, setCode] = useState(''), [recovery, setRecovery] = useState(''), [kept, setKept] = useState(false), [error, setError] = useState(''), [busy, run] = useBusy(), [, redraw] = useState(0)
  const other = language() === 'ne' ? 'en' as const : 'ne' as const
  const go = (f: () => Promise<unknown>) => (e: FormEvent) => { e.preventDefault(); setError(''); run(async () => { try { await f() } catch (x) { setError((x as Error).message) } }) }
  const same = () => { if (password !== again) throw new Error('The two passwords are different') }
  const frame = (title: string, lead: string, body: ReactNode) => <div className="login"><div className="drag login-bar" /><div className="login-in" key={title} ref={arrive}><Mark size={40} /><h1>{title}</h1><p className="lead">{lead}</p>{body}{error && <p className="error" role="alert">{error}</p>}<button type="button" className="link" lang={other} onClick={() => { localStorage.setItem('lang', other); if (account.id) localStorage.setItem(`lang:${account.id}`, other); setLanguage(other); redraw(n => n + 1) }}>{other === 'ne' ? 'नेपालीमा हेर्नुहोस्' : 'Show in English'}</button></div></div>
  const pass = (label: string, value: string, set: (v: string) => void, kind: string, focus = false) => <label>{label}<input type="password" autoFocus={focus} autoComplete={kind} value={value} onChange={e => set(e.target.value)} /></label>

  const shown = () => frame('Write this down', 'Forgot your password? Only this code lets you back in. Keep it on paper.', <>
    <output className="big-code">{recovery}</output>
    <label className="sure"><input type="checkbox" checked={kept} onChange={e => setKept(e.target.checked)} />I have written it down</label>
    <button className="btn primary" disabled={!kept} onClick={onIn}>Open Medsis</button></>)
  const [online, setOnline] = useState<Online | null>(null), [google, setGoogle] = useState<'' | 'browser' | 'restore' | 'new'>('')
  useEffect(() => { api.online().then(setOnline) }, [])
  const viaGoogle = () => { setError(''); setGoogle('browser'); api.google().then(r => { if (r.next === 'open') onIn(); else { setName(r.name); setGoogle(r.next) } }, x => { setGoogle(''); if (x.message !== 'Stopped') setError(x.message) }) }
  const withGoogle = online?.can && <button type="button" className="btn google" onClick={viaGoogle}><GoogleMark />Continue with Google</button>

  if (recovery) return shown()
  if (google === 'browser') return frame('Finish in your browser', 'Google opened there. Come back here when you are done.', <button className="btn" onClick={() => api.cancelGoogle()}>Cancel</button>)
  if (google === 'restore') return frame(`Welcome back, ${name}`, 'Type your recovery code. It opens your papers on this laptop.', <form onSubmit={go(async () => { await api.restore(code); onIn() })}>
    <label>Recovery code<input autoFocus value={code} onChange={e => setCode(e.target.value)} autoComplete="off" spellCheck={false} /></label>
    <button className="btn primary" disabled={busy || !code.trim()}>{busy ? 'Bringing everything back…' : 'Open Medsis'}</button><button type="button" className="link" onClick={() => setGoogle('')}>Back</button></form>)
  if (account.state === 'locked') return forgot
    ? frame('New password', 'Type the recovery code you wrote down.', <form onSubmit={go(async () => { same(); setRecovery(await api.resetPassword(code, password)) })}>
      <label>Recovery code<input autoFocus value={code} onChange={e => setCode(e.target.value)} /></label>{pass('New password', password, setPassword, 'new-password')}{pass('New password again', again, setAgain, 'new-password')}
      <button className="btn primary" disabled={busy}>Save new password</button><button type="button" className="link" onClick={() => setForgot(false)}>Back</button></form>)
    : frame(`Hello, ${account.name}`, `${account.password ? 'Type your password.' : 'Type your recovery code.'} ${account.keeps ? 'Medsis stays open for you until you log out.' : 'This computer has no keychain, so I ask each time Medsis starts.'}`, <form onSubmit={go(async () => { const c = await api.signIn(password); if (c) setRecovery(c); else onIn() })}>
      {account.password ? pass('Password', password, setPassword, 'current-password', true) : <label>Recovery code<input autoFocus value={password} onChange={e => setPassword(e.target.value)} autoComplete="off" spellCheck={false} /></label>}<button className="btn primary" disabled={busy || !password}>Sign in</button>{online?.email && withGoogle}{account.password && <button type="button" className="link" onClick={() => { setForgot(true); setPassword(''); setError('') }}>I forgot my password</button>}</form>)
  if (!role) return frame('Welcome to Medsis', 'Who is it for?', <div className="roles">
    <button onClick={() => setRole('patient')}><Icon name="heart" size={40} /><b>It is for me</b></button>
    <button onClick={() => setRole('family')}><Icon name="people" size={40} /><b>I look after someone</b></button>
{google !== 'new' && withGoogle}
    {google !== 'new' && <button type="button" className="link" onClick={() => { setRole('maya'); setName('Maya') }}>Just try it, with sample papers</button>}</div>)
  if (google === 'new') return frame('What is your name?', '', <form onSubmit={go(async () => setRecovery(await api.signUp(name, '', role)))}>
    <label>Your name<input autoFocus value={name} onChange={e => setName(e.target.value)} autoComplete="name" /></label>
    <button className="btn primary" disabled={busy || !name.trim()}>Continue</button><button type="button" className="link" onClick={() => setRole(null)}>Back</button></form>)
  return frame('Choose a password', 'It stays on this laptop.', <form onSubmit={go(async () => { same(); setRecovery(await api.signUp(name, password, role)) })}>
    <label>Your name<input autoFocus value={name} onChange={e => setName(e.target.value)} autoComplete="name" /></label>{pass('Password, at least 8 letters or numbers', password, setPassword, 'new-password')}{pass('Password again', again, setAgain, 'new-password')}
    <button className="btn primary" disabled={busy}>Continue</button><button type="button" className="link" onClick={() => { setRole(null); setName('') }}>Back</button></form>)
}
