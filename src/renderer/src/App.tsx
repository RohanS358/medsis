import { Bell, CalendarDays, HeartPulse, House, MessageCircle, Pill, Plus, Settings as Gear, Trash2, Users, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Account, AiStatus, Chat as ChatRow, Overview, Ref } from '../../shared/types.ts'
import { api, onStream, platform } from './api.ts'
import { Chat } from './Chat.tsx'
import { needsHelp } from '../../shared/episodes.ts'
import { Family } from './Family.tsx'
import { PersonView } from './FamilyView.tsx'
import { History } from './History.tsx'
import { Intro, type Scene } from './Intro.tsx'
import { Login } from './Login.tsx'
import { Medicines, Strips } from './Medicines.tsx'
import { blend, fromAbove, fromBelow, grow, settle } from './motion.ts'
import { Papers } from './Papers.tsx'
import { Reminders } from './Reminders.tsx'
import { Results } from './Results.tsx'
import { readLook, Settings, showLook, SIZES, useLook } from './Settings.tsx'
import { play, ring, ringing, stopRinging } from './sound.ts'
import { SourcePane } from './SourcePane.tsx'
import { Streak } from './Streak.tsx'
import { Summary } from './Summary.tsx'
import { setTourDue, Tour, tourDue } from './Tour.tsx'
import { Fold, Icon, Mark, ShellContext, type Page } from './ui.tsx'
import { Visit } from './Visit.tsx'

/** The places. Each opens on its first page; the others are one tap away at the top. */
const NAV: { label: string; icon: typeof Pill; /** Only at the bottom of a narrow window; a wide one lists the family in the sidebar. */ narrow?: boolean; pages: [Page, string, string][] }[] = [
  { label: 'Today', icon: House, pages: [['home', 'Today', 'medsis']] },
  { label: 'Meds', icon: Pill, pages: [['medicines', 'My meds', 'pill'], ['strips', 'Old strips', 'ask'], ['reminders', 'Reminders', 'bell']] },
  { label: 'Health', icon: HeartPulse, pages: [['summary', 'Summary', 'heart'], ['results', 'Numbers', 'chart'], ['papers', 'Papers', 'papers'], ['history', 'About me', 'pen']] },
  { label: 'Calendar', icon: CalendarDays, pages: [['visit', 'Calendar', 'calendar']] },
  { label: 'Family', icon: Users, narrow: true, pages: [['family', 'Family', 'people']] },
]

/** Everyone gets the same app. The backend lets nothing through before signing in. */
export function App() {
  const [account, setAccount] = useState<Account | null>(null)
  const look = () => api.account().then(setAccount)
  useEffect(() => { showLook(readLook('')); look() }, [])
  const [scene, setScene] = useState<Scene>('wait'), over = useCallback(() => setScene(null), []), locked = !!account && account.state !== 'open'
  const danger = useRef(false), onUrgent = useCallback((is: boolean) => { danger.current = is; if (is) setScene(s => s === 'open' ? null : s) }, [])
  useEffect(() => {
    // A reminder that rings, or a danger sign, never waits for the opening.
    const come = (now: boolean) => setScene(now || danger.current || ringing() ? null : 'open')
    window.medsis.arrival().then(how => how === 'wait' ? 0 : come(how === 'now'), over)
    return onStream(s => { if (s.type === 'hello') come(s.now); if (s.type === 'bye') setScene(s.how); if (s.type === 'dismissed' || s.type === 'open') stopRinging() })
  }, [])
  const gone = useCallback(() => setScene('wait'), [])
  // Reminders go on while she is logged out. Nothing there can answer them, so any press or key ends the ringing.
  useEffect(() => {
    if (!locked) return
    const off = onStream(s => { if (s.type === 'nudge') { if (s.medicine) ring(s.medicine); else play('notice') } }), on = ['pointerdown', 'keydown']
    on.forEach(x => addEventListener(x, stopRinging))
    return () => { off(); on.forEach(x => removeEventListener(x, stopRinging)) }
  }, [locked])
  return <>
    {!account ? <div className="boot"><Mark size={40} /></div>
      : locked ? <Login key={account.state + account.id} account={account} onIn={look} />
      : <Home key={account.id} account={account} onOut={look} opening={scene !== null} onUrgent={onUrgent} />}
    {scene && <Intro key={scene} scene={scene} done={over} gone={gone} />}
  </>
}

/** Why she can't chat yet. The first time the AI is still on its way, which needs nothing from her. */
function AiNotice({ ai: { state, coming } }: { ai: AiStatus }) {
  const [title, body] = coming?.problem === 'full' ? ["I can't chat yet. This laptop is too full.", 'Make 4 GB of free space. Medsis then goes on by itself.']
    : coming?.problem ? ["I can't chat yet. I need the internet once.", 'Connect this laptop to the internet. Medsis does the rest by itself, and goes on where it stopped. Everything else works now.']
    : coming ? [`Getting ready to chat: ${coming.percent}%. Everything else works.`, 'The AI is being downloaded, 2.7 GB, only this once. If you close Medsis, it goes on next time.']
    : ["I can't chat right now. Everything else works.", state === 'no-ollama' ? 'Close Medsis and open it again. If this stays, restart the laptop.' : "The AI's files are missing. Install Medsis again."]
  return <div className="setup" role={coming && !coming.problem ? undefined : 'status'}><Fold icon={coming && !coming.problem ? 'clock' : 'alert'} title={title}>{body}</Fold></div>
}

/** Everything is fetched already. It is also put in by itself when Medsis closes. */
const UpdateNotice = ({ version }: { version: string }) => <div className="setup is-new" role="status"><Icon name="good" size={22} /><span><b>A newer Medsis is ready</b><small>{`Version ${version}. Your papers and settings stay.`}</small></span><button className="btn primary" onClick={() => window.medsis.install()}>Update now</button></div>

function Home({ account, onOut, opening, onUrgent }: { account: Account; onOut(): void; /** The opening still plays. */ opening: boolean; onUrgent(is: boolean): void }) {
  const [data, setData] = useState<Overview | null>(null)
  const [page, setPage] = useState<Page>('home')
  const [visits, setVisits] = useState(0)
  const [chatId, setChatId] = useState<number | null>(null)
  const [chats, setChats] = useState<ChatRow[]>([])
  const [refs, setRefs] = useState<Ref[] | null>(null)
  const [ai, setAi] = useState<AiStatus | null>(null), [newer, setNewer] = useState('')
  const [first, setFirst] = useState<string | null>(null)
  const [pop, setPop] = useState<{ title: string; body: string; page: Page; medicine?: string } | null>(null)
  const [look, setLook] = useLook(account, () => api.signOut().then(onOut)), view = look.view
  const now = useRef(look); now.current = look
  const [toast, setToast] = useState('')
  const timer = useRef(0)

  const refresh = useCallback(async () => { setData(await api.overview()); setChats(await api.chats()) }, [])
  const say = useCallback((t: string) => { setToast(t); clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(''), 5000) }, [])
  useEffect(() => {
    refresh()
    const check = () => { api.aiStatus().then(setAi); window.medsis.update().then(setNewer) }
    check()
    const again = setInterval(check, 15000), clock = setInterval(() => { if (!document.hidden) refresh().catch(() => {}) }, 60000) // cards follow the clock
    const fresh = () => { if (!document.hidden) refresh().catch(() => {}) }; addEventListener('focus', fresh) // a new day may have started
    const off = onStream(s => { if (s.type === 'open') { refresh(); setPop(null); if (s.page === 'home') home(); else go(s.page) } if (s.type === 'changed') refresh(); if (s.type === 'look') setLook({ ...(s.theme ? { theme: s.theme } : {}), ...(s.size ? { size: SIZES[Math.max(0, Math.min(SIZES.length - 1, SIZES.indexOf(now.current.size) + (s.size === 'up' ? 1 : -1)))] } : {}) }); if (s.type === 'nudge') { refresh(); if (s.medicine) setTour(false); setPop(s) } if (s.type === 'chat') { setChatId(s.chatId); api.chats().then(setChats) } })
    return () => { clearInterval(again); clearInterval(clock); off(); removeEventListener('focus', fresh) }
  }, [refresh])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'n') { e.preventDefault(); home() }
      if (e.key === 'Escape') setRefs(null)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

  const [add, setAdd] = useState(0), [at, setAt] = useState<'questions' | 'clash'>(), [who, setWho] = useState(0)
  const closePop = () => { stopRinging(); setPop(null) }
  const go = (p: Page) => { setPage(p === 'questions' ? 'summary' : p === 'clash' ? 'medicines' : p.startsWith('person:') ? 'family' : p); setWho(p.startsWith('person:') ? Number(p.slice(7)) : 0); setAt(p === 'questions' || p === 'clash' ? p : undefined); setAdd(0); setRefs(null); closePop() }
  const home = () => { setVisits(n => n + 1); setChatId(null); setFirst(null); go('home') }
  const newChat = () => { home(); setTimeout(() => document.querySelector<HTMLTextAreaElement>('.composer textarea')?.focus(), 50) }
  const ask = (text: string) => { setChatId(null); setFirst(text); go('home') }
  const [tour, setTour] = useState(tourDue), urgent = data?.cards[0]?.level === 'urgent', atHome = page === 'home' && !chatId && !first
  useEffect(() => { onUrgent(urgent) }, [urgent])
  // One sound for each reminder: a medicine rings, a pop-up has its own, and one that only shows as a card or by the clock is a notice.
  useEffect(() => { if (pop) { if (pop.medicine) ring(pop.medicine); else play(document.hidden || (atHome && pop.page === 'home') ? 'notice' : 'popup') } }, [pop])
  // All of today's meds ticked, or all of today's goals done: heard once a day each, and only when it happens now.
  const was = useRef<string[]>(null), heard = useRef(new Set<string>())
  useEffect(() => {
    if (!data) return
    const { slots, taken } = data.reminders, { goals, done } = data.progress ?? { goals: [], done: 0 }
    if (taken.includes(ringing() as typeof taken[number])) stopRinging()
    const full = [slots.length > 0 && slots.every(s => taken.includes(s.id)) && 'meds', goals.length > 0 && done === goals.length && 'goals'].filter(x => !!x).map(x => `${data.today}:${x}`)
    const fresh = full.filter(x => !heard.current.has(x)), before = was.current
    full.forEach(x => heard.current.add(x)); was.current = full
    if (before && fresh.length && !document.hidden) play('done')
  }, [data])
  if (!data) return <div className="boot"><Mark size={40} /></div>

  const person = data.people.find(p => p.id === who)
  const place = NAV.find(n => n.pages.some(([p]) => p === page)), resting = atHome
  return (
    <ShellContext.Provider value={{ data, name: account.name, view, refresh, show: setRefs, go, ask, say }}>
      <div className={`app ${platform}`} ref={settle}>
        <div className="top drag"><Mark size={24} />Medsis</div>
        <div className="seg top-lang" role="group" aria-label="Language">{([['en', 'EN', 'English'], ['ne', 'ने', 'नेपाली']] as const).map(([v, short, long]) => <button key={v} type="button" lang={v} aria-label={long} aria-pressed={look.lang === v} onClick={() => blend(() => setLook({ lang: v }))}>{short}</button>)}</div>
        <div className="mid">
          <main>
            {ai && ai.state !== 'ready' && <AiNotice ai={ai} />}
            {newer && !urgent && !pop && <UpdateNotice version={newer} />}
            {place && place.pages.length > 1 && <div className="subnav" role="tablist">{place.pages.map(([id, label, icon]) => <button key={id} role="tab" aria-selected={page === id} onClick={() => go(id)}><Icon name={icon} size={20} />{label}</button>)}</div>}
            {page === 'home' && <Chat chatId={chatId} visit={visits} first={first} onFirst={() => setFirst(null)} earlier={chats} open={id => { setFirst(null); setChatId(id) }} forget={async id => { await api.deleteChat(id); refresh() }} />}
            {page === 'medicines' && <Medicines at={at} />}
            {page === 'strips' && <Strips />}
            {page === 'summary' && <Summary at={at} />}
            {page === 'results' && <Results />}
            {page === 'papers' && <Papers />}
            {page === 'history' && <History />}
            {page === 'visit' && <Visit />}
            {page === 'reminders' && <Reminders />}
            {page === 'family' && (person ? <PersonView key={person.id} p={person} /> : <Family add={add} />)}
            {page === 'settings' && <Settings account={account} look={look} setLook={setLook} ai={ai} data={data} refresh={refresh} say={say} onOut={onOut} onTour={() => setTour(true)} />}
            <Streak />
          </main>
          {refs && <SourcePane refs={refs} onClose={() => setRefs(null)} />}
        </div>
        <footer>
          <nav aria-label="Main">{NAV.map(n => <button key={n.label} className={`${n === place ? 'on' : ''} ${n.narrow ? 'narrow' : ''}`} aria-current={n === place ? 'page' : undefined} onClick={() => n.label === 'Today' ? home() : go(n.pages[0][0])}><span><n.icon size={26} />{n.label === 'Today' && data.cards.length > 0 && !resting && <i className={`waits tone-${data.cards[0].tone}`} role="img" aria-label="Something for you" />}</span>{n.label}</button>)}</nav>
          <div className="recents" role="group" aria-label="Chats"><h2><span><MessageCircle size={26} />Chats</span><button className="icon add" aria-label="New chat" title="New chat" onClick={newChat}><Plus size={20} /></button></h2>{chats.map(c => (
            <div key={c.id} ref={grow} className={`recent ${page === 'home' && chatId === c.id ? 'on' : ''}`}>
              <button title={c.title} onClick={() => { setFirst(null); setChatId(c.id); go('home') }}>{c.title}</button>
              <button className="icon small" aria-label={`Delete "${c.title}"`} onClick={async () => { await api.deleteChat(c.id); if (chatId === c.id) setChatId(null); refresh() }}><Trash2 size={16} /></button>
            </div>))}</div>
          <div className="recents family" role="group" aria-label="Family"><h2><button className={page === 'family' && !person ? 'on' : ''} onClick={() => go('family')}><Users size={26} />Family</button><button className="icon add" aria-label="Add someone to your family" title="Add someone" onClick={() => { go('family'); setAdd(n => n + 1) }}><Plus size={20} /></button></h2>{data.people.map(p => { const bad = needsHelp(p.update); return <button key={`p${p.id}`} ref={grow} className={`member ${bad ? 'needs-help' : ''} ${p === person ? 'on' : ''}`} title={p.name} aria-current={p === person ? 'page' : undefined} onClick={() => go(`person:${p.id}`)}><span className="avatar">{p.update ? p.name[0] : '?'}</span><b>{p.update ? p.name : 'Waiting'}</b>{bad && <span role="img" aria-label="May need help"><Icon name="urgent" size={20} /></span>}</button> })}{data.contacts.map(c => <button key={c.id} ref={grow} className="member" title={c.name} onClick={() => go('family')}><span className="avatar">{c.name[0]}</span><b>{c.name}</b>{c.relation && <small>{c.relation}</small>}</button>)}</div>
          <button className={`me ${page === 'settings' ? 'on' : ''}`} aria-current={page === 'settings' ? 'page' : undefined} aria-label="Settings" onClick={() => go('settings')}><Gear size={26} />Settings</button>
        </footer>
        {pop && !(resting && pop.page === 'home') && <div className="pop" ref={fromAbove} role="alert"><span className="card-icon"><Bell size={26} /></span><div><b>{pop.title}</b><p>{pop.body}</p></div><button className="btn primary" onClick={() => { closePop(); if (pop.page === 'home') home(); else go(pop.page) }}>Show me</button><button className="icon" aria-label="Close" onClick={closePop}><X size={20} /></button></div>}
        {tour && !opening && !urgent && <Tour close={() => { setTourDue(false); setTour(false) }} />}
        <div className="toast" role="status">{toast && <span ref={fromBelow}>{toast}</span>}</div>
      </div>
    </ShellContext.Provider>
  )
}
