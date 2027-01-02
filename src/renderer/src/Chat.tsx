import { ArrowUp, CalendarPlus, Check, Copy, HeartPulse, History as HistoryIcon, Square, Trash2, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Chat as Talk, Message } from '../../shared/types.ts'
import { api, onStream } from './api.ts'
import { hush, speak } from './voice.ts'
import { Care, ToldLine } from './Care.tsx'
import { Help } from './Help.tsx'
import { MicButton, micWords, type MicState } from './Mic.tsx'
import { hasVoice } from './nepali/language.ts'
import { Bars } from './Bars.tsx'
import { arrive, blend, grow } from './motion.ts'
import { PhotoCheck } from './Photo.tsx'
import { QuickBar, QuickPanel, type Panel } from './Quick.tsx'
import { Today } from './Today.tsx'
import { Grow, Icon, Line, Mark, useShell } from './ui.tsx'

export function Chat({ chatId, visit, first, onFirst, earlier, open, forget }: { chatId: number | null; /** Goes up each time she presses Today, which closes anything open here. */ visit: number; first: string | null; onFirst(): void; earlier: Talk[]; open(id: number): void; forget(id: number): void }) {
  const { refresh, say } = useShell(), [panel, setPanel] = useState<Panel | null>(null), [photo, setPhoto] = useState<File | null>(null), [past, setPast] = useState(false), [mic, setMic] = useState<MicState>('off')
  const [messages, setMessages] = useState<Message[]>([])
  const [text, setText] = useState('')
  const [waiting, setWaiting] = useState<string | null>(null)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => hush, [])
  useEffect(() => { setPanel(null); setPhoto(null) }, [visit, chatId])
  const current = useRef(chatId), sending = useRef(false), [talk, setTalk] = useState(0)
  current.current = chatId

  useEffect(() => { if (chatId) api.messages(chatId).then(m => { if (current.current !== chatId) return; setMessages(m); if (!sending.current) setTalk(chatId) }); else setMessages([]) }, [chatId])
  useEffect(() => onStream(s => { if (s.type === 'thinking') setWaiting(s.label) }), [])
  useEffect(() => { end.current?.scrollIntoView({ block: 'end', behavior: sending.current && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' }) }, [messages, waiting])

  async function send(q: string) {
    if (!q.trim() || sending.current) return
    sending.current = true
    const begin = () => { setText(''); setWaiting('Looking through your papers'); setMessages(m => [...m, { id: -1, role: 'you', text: q.trim() }]) }
    if (messages.length) begin(); else await blend(begin, true) // from the home page, the talk box glides down to its place
    try { const id = await api.ask(chatId, q); await refresh(); if (!current.current || current.current === id) setMessages(await api.messages(id)) }
    catch (e) { if (chatId) setMessages(await api.messages(chatId)); if (!/abort/i.test(String(e))) say((e as Error).message) }
    finally { sending.current = false; setWaiting(null) }
  }
  const asked = useRef<string | null>(null)
  useEffect(() => { if (first && asked.current !== first) { asked.current = first; onFirst(); send(first).then(() => { asked.current = null }) } }, [first])

  const composer = (
    <form className="composer" onSubmit={e => { e.preventDefault(); if (mic === 'off') send(text) }}>
      <Grow value={text} onChange={setText} onEnter={() => { if (mic === 'off') send(text) }} readOnly={mic !== 'off'} placeholder={micWords(mic, 'Talk to me')} aria-label="Talk to me" />
      {mic !== 'off' && <Bars />}
      {!waiting && hasVoice() && <MicButton text={text} setText={setText} mic={mic} setMic={setMic} />}
      {waiting ? <button type="button" className="send" aria-label="Stop" onClick={() => api.stop()}><Square size={16} fill="currentColor" /></button>
        : mic === 'off' && !!text.trim() && <button className="send" aria-label="Ask"><ArrowUp size={24} /></button>}
    </form>
  )

  const tell = (q: string) => { setPanel(null); send(q) }
  const write = () => { setPanel(null); setTimeout(() => document.querySelector<HTMLTextAreaElement>('.composer textarea')?.focus(), 50) }
  if (photo) return <PhotoCheck file={photo} onClose={() => { setPhoto(null); setPanel(null) }} />
  if (panel && !messages.length && !waiting) return <QuickPanel panel={panel} open={setPanel} tell={tell} write={write} />
  if (!messages.length && !waiting) return (
    <div className="scroll home"><div className="home-in" ref={arrive}>
      <Today />
      <div className="talk">{composer}{!!earlier.length && <button type="button" className={`icon past-talks ${past ? 'on' : ''}`} aria-label="Chats" title="Chats" aria-expanded={past} onClick={() => setPast(!past)}><HistoryIcon size={22} /></button>}
      </div>
      <QuickBar open={setPanel} help={() => send('I need help')} photo={setPhoto} />
      {past && <div className="earlier" ref={grow}>{earlier.map(c => <div key={c.id} ref={grow} className="entry"><button onClick={() => open(c.id)}><Icon name="talk" size={18} />{c.title}</button><button className="icon small" aria-label={`Delete "${c.title}"`} onClick={() => forget(c.id)}><Trash2 size={16} /></button></div>)}</div>}
    </div></div>
  )
  return (
    <div className="chat">
      <div className="scroll"><div className="thread" key={talk} aria-live="polite">
        {messages.map((m, i) => m.role === 'you' ? <div key={i} className="bubble">{m.text}</div> : <Answer key={i} m={m} last={i === messages.length - 1 && !waiting} send={send} reload={() => api.messages(chatId!).then(setMessages)} />)}
        {waiting && <Thinking key={waiting} first={waiting} />}
        <div ref={end} />
      </div></div>
      <div className="dock">{composer}<p className="fine">I look after you and explain your papers. I'm not a doctor.</p></div>
    </div>
  )
}

const THOUGHTS = ['Thinking', 'Reading closely', 'Connecting the dots', 'Turning it over in my mind', 'Checking it twice', 'Putting it together', 'Looking for simple words', 'Taking a good look', 'Making sense of it', 'Choosing my words']
/** What it is busy with, in words that keep changing. Only the first is read out by a screen reader. */
function Thinking({ first }: { first: string }) {
  const [words, setWords] = useState(first)
  useEffect(() => { const t = setInterval(() => setWords(w => { const other = THOUGHTS.filter(x => x !== w); return other[Math.floor(Math.random() * other.length)] }), 2400); return () => clearInterval(t) }, [])
  return <div className="waiting"><Mark size={30} /><span className="sr">{first}</span><span key={words} className="thought" aria-hidden="true">{words}…</span></div>
}

/** Something the assistant offers to store or change. Rules carry it out, and only after she says yes. */
function ActionCard({ m, reload }: { m: Message; reload(): void }) {
  const { data, refresh, say, go } = useShell(), a = m.action!
  const reply = async (yes: boolean) => { try { await api.confirm(m.id, yes); if (yes) say(a.do === 'reminder' ? 'I will remind you' : a.do === 'question' ? 'Added to your list for the doctor' : 'Done') } catch (e) { say((e as Error).message) } reload(); refresh() }
  return (
    <div className="offer-card">
      {a.before && <p className={a.do === 'remove' ? '' : 'old'}>{a.before}</p>}{a.after.map((x, i) => <p key={i}><b>{x}</b></p>)}
      {a.state === 'waiting' ? <div className="row"><button className="btn primary" onClick={() => reply(true)}><Check size={15} />{a.do === 'remove' ? 'Yes, remove it' : a.do === 'change' ? 'Yes, change it' : a.do === 'reminder' ? 'Yes, remind me' : a.do === 'note' ? 'Yes, send it' : 'Yes, save it'}</button><button className="btn" onClick={() => reply(false)}>No</button></div>
        : a.do === 'note' && a.state === 'done' ? <ul className="care-done">{data.notes.filter(n => n.contactId === a.note!.to && n.text === a.note!.text).slice(-1).map(n => <ToldLine key={n.id} t={n.told} />)}</ul>
        : a.do === 'contact' && a.state === 'done' ? <small>Saved. They hear about danger signs, once you give them the code. <button className="link" onClick={() => go('family')}>Open Family</button></small>
        : <small>{a.state === 'no' ? 'Not saved' : <>{a.do === 'remove' ? 'Removed' : 'Saved'}. <button className="link" onClick={() => go(a.do === 'question' ? 'visit' : a.do === 'reminder' ? 'reminders' : 'history')}>{a.do === 'question' ? 'See the list' : a.do === 'reminder' ? 'See reminders' : 'Open About me'}</button></>}</small>}
    </div>
  )
}

function Answer({ m, last, send, reload }: { m: Message; last: boolean; send(q: string): void; reload(): void }) {
  const [aloud, setAloud] = useState(false)
  const read = () => { if (aloud) { hush(); setAloud(false) } else { setAloud(true); speak([m.text, ...(m.lines ?? []).map(l => l.text), ...(m.done ?? []).filter(d => !d.undone).map(d => d.text), ...(m.action?.state === 'waiting' ? m.action.after : [])].filter(Boolean), failed => { setAloud(false); if (failed) say('I could not read this aloud') }) } }
  const { data, refresh, say, go } = useShell()
  const listed = m.ask && data.questions.some(q => q.text === m.ask)
  const copy = () => navigator.clipboard.writeText([m.text, ...(m.lines ?? []).map(l => l.text)].filter(Boolean).join('\n')).then(() => say('Copied'))
  return (
    <div className={`answer ${m.kind}`}>
      {m.kind === 'urgent' && <h2><HeartPulse size={20} />{m.call === 'talk' ? 'You are not alone' : 'Get help now'}</h2>}
      {m.kind === 'urgent' ? <Help emergency={m.call !== 'talk'} talk={m.call === 'talk'} /> : m.call && data.contacts.some(c => c.phone) && <Help />}
      {m.text && <p>{m.text}</p>}
      {m.kind === 'matched' && <p className="note">This is the closest I found.</p>}
      {m.lines?.map((l, i) => <Line key={i} s={l} />)}
      {m.done && <ul className="care-done">{m.done.map((d, i) => <li key={i} className={d.undone ? 'undone' : ''}><Check size={18} strokeWidth={3} />{d.text}{d.undo && !d.undone && <button className="link" onClick={async () => { try { await api.undo(m.id, i) } catch (e) { say((e as Error).message) } reload(); refresh() }}>Undo</button>}</li>)}</ul>}
      {m.quick && last && <div className="care-answers">{m.quick.map(x => <button key={x.label} onClick={() => send(x.ask)}><Icon name={x.icon} size={22} />{x.label}</button>)}</div>}
      {m.care && <Care id={m.care} live={last} />}
      {m.action && <ActionCard m={m} reload={reload} />}
      {m.page && <div><button className="btn" onClick={() => go(m.page!)}>{{ reminders: 'Open Reminders', settings: 'Open Settings', family: 'Open Family' }[m.page as string] ?? 'Open'}</button></div>}
      <div className="answer-row">
        {hasVoice() && <button className="icon" aria-label={aloud ? 'Stop reading' : 'Read this aloud'} title={aloud ? 'Stop' : 'Read aloud'} onClick={read}>{aloud ? <VolumeX size={22} /> : <Volume2 size={22} />}</button>}
        {m.ask && <button className="btn" disabled={!!listed} onClick={async () => { await api.addQuestion(m.ask!, 'You asked this in Medsis'); await refresh(); say('Added to your questions for the visit') }}><CalendarPlus size={15} />{listed ? 'On your list for the doctor' : 'Ask the doctor this'}</button>}
        {listed && <button className="link" onClick={() => go('questions')}>See the list</button>}
        {!!m.lines?.length && <button className="icon small" aria-label="Copy this answer" title="Copy" onClick={copy}><Copy size={18} /></button>}
      </div>
    </div>
  )
}
