import { useEffect, useRef, useState } from 'react'
import { KINDS, painSentence } from '../../shared/places.ts'
import { who } from '../../shared/summary.ts'
import { Figure, Skin } from './Body.tsx'
import { grow } from './motion.ts'
import { Icon, useShell } from './ui.tsx'

/** Areas to press, on the right half of the 200 by 400 picture; the left half mirrors them. They reach past the skin, so a finger or a shaky hand still hits. */
const SIDES: { [view in 'front' | 'back']: [string, string][] } = {
  front: [['shoulder', '121,69 156,69 156,104 137,104 129,86'], ['arm', '137,104 156,104 162,139 141,139'], ['elbow', '141,139 164,139 169,158 143,158'], ['forearm', '143,158 169,158 178,186 150,186'], ['hand', '149,186 186,186 186,226 149,226'], ['hip', '100,200 140,200 140,222 100,222'], ['thigh', '100,222 140,222 136,276 100,276'], ['knee', '100,276 138,276 138,304 100,304'], ['lower leg', '100,304 138,304 134,360 100,360'], ['foot', '100,360 138,360 138,400 100,400']],
  back: [['shoulder', '121,69 156,69 156,104 137,104 129,86'], ['arm', '137,104 156,104 162,139 141,139'], ['elbow', '141,139 164,139 169,158 143,158'], ['forearm', '143,158 169,158 178,186 150,186'], ['hand', '149,186 186,186 186,226 149,226'], ['hip', '100,200 140,200 140,226 100,226'], ['thigh', '100,226 140,226 136,284 100,284'], ['calf', '100,284 138,284 134,356 100,356'], ['heel', '100,356 138,356 138,400 100,400']],
}
const MIDDLE: { [view in 'front' | 'back']: [string, string][] } = {
  front: [['head', '74,0 126,0 126,52 74,52'], ['throat', '80,52 120,52 121,69 79,69'], ['chest', '79,69 121,69 129,86 137,104 136,130 64,130 63,104 71,86'], ['upper belly', '64,130 136,130 137,160 63,160'], ['lower belly', '63,160 137,160 140,200 60,200']],
  back: [['head', '74,0 126,0 126,48 74,48'], ['neck', '80,48 120,48 121,69 79,69'], ['upper back', '79,69 121,69 129,86 137,104 136,138 64,138 63,104 71,86'], ['lower back', '64,138 136,138 140,200 60,200']],
}
const mirror = (points: string) => points.split(' ').map(p => { const [x, y] = p.split(','); return `${200 - Number(x)},${y}` }).join(' ')
/** The back has its own few lines: the spine, the shoulder blades and the backs of the knees. */
const BACK = <><path d="M100 66V196M86 92Q80 108 90 122M114 92Q120 108 110 122M100 200V214M84 212Q92 222 100 214M116 212Q108 222 100 214M78 286Q83 290 88 286M112 286Q117 290 122 286" /></>
const FACE = ['head', 'eye', 'ear', 'tooth', 'jaw', 'face']

/** Press where it hurts, then how it feels. Two presses, and it is told in a sentence like any other. */
export function Pain({ onTell }: { onTell(sentence: string): void }) {
  const [view, setView] = useState<'front' | 'back'>('front'), [place, setPlace] = useState(''), kinds = useRef<HTMLDivElement>(null), { sex } = who(useShell().data.docs)
  // On a narrow window the kinds are under the picture, so the page goes there by itself.
  useEffect(() => { if (place) { const t = setTimeout(() => kinds.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 280); return () => clearTimeout(t) } }, [place])
  // Facing the picture is like facing a person: her left side is on the right. Seen from behind, left is left.
  const left = (onRightHalf: boolean) => (view === 'front') === onRightHalf ? 'left' : 'right'
  const areas = [...MIDDLE[view].map(([name, points]) => ({ name, points })), ...SIDES[view].flatMap(([part, points]) => [{ name: `${left(true)} ${part}`, points }, { name: `${left(false)} ${part}`, points: mirror(points) }])]
  const inHead = FACE.includes(place), on = (name: string) => name === place || (name === 'head' && inHead)
  return <div className="pain">
    <div className="pain-body">
      <div className="seg" role="group" aria-label="Which side of the body">{(['front', 'back'] as const).map(v => <button key={v} type="button" aria-pressed={view === v} onClick={() => { setView(v); setPlace('') }}>{v === 'front' ? 'Front' : 'Back'}</button>)}</div>
      <p className="pain-sides" aria-hidden="true"><span>Your {left(false)}</span><span>Your {left(true)}</span></p>
      <svg viewBox="8 0 184 402" className="figure-map" role="group" aria-label="Where does it hurt?">
        <mask id="only-skin" className="only-skin"><Skin sex={sex} /></mask>
        <Figure sex={sex} behind={view === 'back' ? BACK : undefined} />
        <g mask="url(#only-skin)">{areas.map(a => <polygon key={a.name} points={a.points} className={`glow ${on(a.name) ? 'on' : ''}`} data-at={a.name} />)}</g>
        {areas.map(a => <polygon key={a.name} points={a.points} className="press" role="button" tabIndex={0} aria-label={a.name} aria-pressed={on(a.name)} onClick={() => setPlace(a.name)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPlace(a.name) } }} onPointerEnter={e => e.currentTarget.ownerSVGElement!.querySelector(`[data-at="${a.name}"]`)!.classList.add('near')} onPointerLeave={e => e.currentTarget.ownerSVGElement!.querySelector(`[data-at="${a.name}"]`)!.classList.remove('near')}><title>{a.name}</title></polygon>)}
      </svg>
    </div>
    <div className="pain-kind" ref={kinds} aria-live="polite">
      {!place ? <p className="lead">Press the place on the body.</p> : <div ref={grow} key={inHead ? 'head' : place}>
        <h2>{place.charAt(0).toUpperCase() + place.slice(1)}</h2>
        {inHead && view === 'front' && <div className="care-answers small">{FACE.map(f => <button key={f} type="button" aria-pressed={place === f} onClick={() => setPlace(f)}>{f.charAt(0).toUpperCase() + f.slice(1)}</button>)}</div>}
        <h3>What kind of pain?</h3>
        <div className="care-answers">{KINDS.map(k => <button key={k.id} type="button" className={k.id === 'sudden' ? 'strong' : ''} onClick={() => onTell(painSentence(place, k.id))}><Icon name={k.icon} size={22} />{k.label}</button>)}</div>
      </div>}
    </div>
  </div>
}
