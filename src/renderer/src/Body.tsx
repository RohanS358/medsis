import type { ReactNode } from 'react'
import { mark, type Sex, type Spot } from '../../shared/summary.ts'
import { FIGURE, LIMBS, MIDDLE, ORGANS, type Stroke } from './anatomy.ts'
import { Flag } from './Results.tsx'
import { useShell } from './ui.tsx'

/** Draws one half and its mirror image, so the two sides always match. */
const Both = ({ children }: { children: ReactNode }) => <>{children}<g transform="matrix(-1 0 0 1 200 0)">{children}</g></>
const Hair = ({ d }: { d?: string }) => d ? <g className="hair"><Both><path d={d} /></Both></g> : null
/** The skin alone, also used to cut out what lies on it. `grow` makes it an edge around the whole figure. */
export const Skin = ({ sex, grow = 0 }: { sex: Sex; grow?: number }) => <Both>{FIGURE[sex].skin.map(d => <path key={d} d={d} strokeWidth={grow} />)}{LIMBS.map(([d, w]) => <path key={d} className="limb" strokeWidth={w + grow} d={d} />)}</Both>
/** The bare figure. `behind` is what is drawn instead of face and form when seen from the back. */
export const Figure = ({ sex, behind }: { sex: Sex; behind?: ReactNode }) => <>
  <Hair d={FIGURE[sex].behind} /><g className="skin"><Skin sex={sex} /></g>
  <g className="lines">{behind ?? <><Both>{FIGURE[sex].lines.map(d => <path key={d} d={d} />)}</Both><path d={MIDDLE} /></>}</g>
  <Hair d={behind ? FIGURE[sex].back : FIGURE[sex].hair} />
</>
export const Part = ({ s: [d, ink, width, both] }: { s: Stroke }) => { const p = <path className={ink === 'soft' && !width ? 'soft area' : ink} strokeWidth={width} d={d} />; return both ? <Both>{p}</Both> : p }
const ORDER = Object.keys(ORGANS)
const marked = (x: Spot) => x.series ? mark(x.series) : x.mark
const tone = (x: Spot) => { const m = marked(x); return !m ? 'is-plain' : m.is === 'Inside' ? 'is-good' : 'is-out' }

/** The body, and beside it what is known about each part. Press one to see the paper. */
export function Body({ spots: all, sex }: { spots: Spot[]; sex: Sex }) {
  const spots = all.filter(x => ORGANS[x.id]) // another Medsis may know more parts than this one
  const { show } = useShell(), sides = [0, 1].map(k => spots.filter(x => ORGANS[x.id].side === k).sort((a, b) => ORGANS[a.id].y - ORGANS[b.id].y)), at = (i: number, n: number) => (i + 0.5) * 400 / n
  const column = (list: Spot[], cls: string) => <ul className={cls}>{list.map(x => {
    const inside = <><small>{x.label}</small><b className={marked(x) !== undefined ? 'val' : ''}>{x.value}</b><span><Flag m={marked(x)} /> {x.more}</span></>
    return <li key={x.id}>{x.refs.length ? <button className={`spot ${tone(x)}`} title="Where this comes from" onClick={() => show(x.refs)}>{inside}</button> : <div className={`spot ${tone(x)}`}>{inside}</div>}</li>
  })}</ul>
  const skin = spots.find(x => x.id === 'skin')
  return <div className="body-map">
    {column(sides[0], 'left')}
    <svg viewBox="0 0 200 400" className="figure-map" aria-hidden="true">
      {skin && <g className={`edge ${tone(skin)}`}><Skin sex={sex} grow={3.6} /></g>}
      <Figure sex={sex} />
      {sides.map((list, k) => list.map((x, i) => <polyline key={x.id} className={`lead ${tone(x)}`} points={`${k ? 200 : 0},${at(i, list.length)} ${k ? 178 : 22},${at(i, list.length)} ${ORGANS[x.id].x},${ORGANS[x.id].y}`} />))}
      {spots.toSorted((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id)).map(x => <g key={x.id} className={`organ ${tone(x)}`}>{ORGANS[x.id].strokes.map((k, i) => <Part key={i} s={k} />)}</g>)}
    </svg>
    {column(sides[1], 'right')}
  </div>
}
