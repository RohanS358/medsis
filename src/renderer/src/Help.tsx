import { hasVoice } from './nepali/language.ts'
import { Phone, Plus, Volume2, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { useShell } from './ui.tsx'
import { hush, speak } from './voice.ts'

/** Nepal's ambulance number. She or her family can change it under Family. */
export const ambulance = () => localStorage.getItem('ambulance') || '102'
export const setAmbulance = (n: string) => localStorage.setItem('ambulance', n.replace(/[^\d+ ]/g, '').trim())

/** Who to call. A laptop can rarely place a call, so the number is on the button, and pressing it fills the screen for her to dial on her phone. */
/** `talk`: someone to listen. 1166 is Nepal's suicide prevention helpline. */
export function Help({ emergency, talk }: { emergency?: boolean; talk?: boolean }) {
  const { data, go } = useShell(), box = useRef<HTMLDialogElement>(null), [who, setWho] = useState({ name: '', phone: '' })
  const people = data.contacts.filter(c => c.phone), list = [...talk ? [...people, { name: 'Someone who listens', phone: '1166' }] : [], ...emergency || talk ? [{ name: 'Ambulance', phone: ambulance() }] : [], ...talk ? [] : people]
  return <div className="help">
    {list.map((c, i) => <button key={i} className={`call ${emergency && !i ? 'first' : ''}`} aria-label={`Call ${c.name}, ${c.phone}`} onClick={() => { setWho(c); box.current!.showModal() }}><Phone size={22} />{c.name}<b>{c.phone}</b></button>)}
    {!people.length && !talk && <button className="call" onClick={() => go('family')}><Plus size={22} />{emergency ? 'Add a family number' : 'Add a number to call'}</button>}
    <dialog ref={box} className="dial" aria-label={`Call ${who.name}`} onClose={hush} onClick={e => { if (e.target === box.current) box.current.close() }}>
      <p>Dial this on your phone</p><h2>{who.name}</h2><output>{who.phone}</output>
      <div className="row">{hasVoice() && <button className="btn" onClick={() => { const digits = [...who.phone.replace(/\D/g, '')].join(', ') + '.'; speak([`Take your phone, and dial this for ${who.name}.`, digits, 'Once more.', digits], () => {}) }}><Volume2 size={20} />Read it to me</button>}<button className="btn primary" autoFocus onClick={() => box.current!.close()}><X size={20} />Close</button></div>
    </dialog>
  </div>
}
