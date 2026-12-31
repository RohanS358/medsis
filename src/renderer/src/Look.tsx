import { Check } from 'lucide-react'
import { memo, useEffect, useRef } from 'react'
import { plainName, readLook, SHAPES, TINTS, writeLook, type Shape } from '../../shared/looks.ts'
import { api } from './api.ts'
import { useShell } from './ui.tsx'

/* The phone's drawings, on a square of 100 (phone/ui.html and ui/Medicine.kt). Change them together. */
const mix = (a: string, b: string, p: number) => `color-mix(in oklab,${a},${b} ${p * 100}%)`, hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36) }
const F = (d: string, c: string, more = '') => `<path d="${d}" style="fill:${c}" ${more}/>`
const line = (x: number, y: number, x2: number, y2: number, c: string, w: number, more = '') => `<path d="M${x} ${y}L${x2} ${y2}" fill="none" style="stroke:${c}" stroke-width="${w}" stroke-linecap="round" ${more}/>`
const shine = (x: number, y: number, x2: number, y2: number) => line(x, y, x2, y2, '#fff', 5, 'opacity=".8"')
const box = (x: number, y: number, w: number, h: number, r: number) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`
const shade = (c: string) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255); return r > b + .4 && g > .45 ? mix(c, '#E0302E', .42) : mix(c, '#3A1488', .34) }
/** A flat shape with a hard band of light on its left and of shade on its right. */
const lit = (d: string, c: string, by: number) => { const id = hash(d + by); return `<clipPath id="c${id}"><path d="${d}"/></clipPath><mask id="m${id}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="600" height="600"><path d="${d}" fill="#fff"/><path d="${d}" fill="#000" transform="translate(${-by} ${-by * .3})"/></mask>${F(d, mix(c, '#fff', .38))}<g clip-path="url(#c${id})">${F(d, c, `transform="translate(${by * .8} ${by * .35})"`)}</g>${F(d, shade(c), `mask="url(#m${id})"`)}` }
const tilt = (h: string, a = -32) => `<g transform="rotate(${a} 50 50)">${h}</g>`, sticker = (x: number, y: number, w: number, h: number, t: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/>` + line(x + 7, y + h * .36, x + w - 14, y + h * .36, t, 4) + line(x + 7, y + h * .7, x + w * .55, y + h * .7, mix(t, '#fff', .5), 4)
const STEEL = '#8E93A8', PALE = TINTS.white, dark = (t: string) => mix(t, '#3A1488', .3)
const DRAW: { [s in Shape]: (t: string, other: string) => string } = {
  round: t => lit('M15 50a35 35 0 1 0 70 0a35 35 0 1 0 -70 0z', t, 8) + line(50, 24, 50, 76, dark(t), 3.5) + shine(27, 40, 33, 30),
  oval: t => tilt(lit(box(9, 32, 82, 36, 18), t, 7) + line(50, 38, 50, 62, dark(t), 3.5) + shine(24, 41, 38, 41)),
  capsule: (t, u) => tilt(lit('M27 32H50V68H27a18 18 0 0 1 0-36z', t, 7) + lit('M50 32H73a18 18 0 0 1 0 36H50z', u, 7) + line(50, 33, 50, 67, dark(t), 2) + shine(24, 41, 40, 41)),
  gel: t => tilt(lit('M50 27C76 27 91 38 91 50S76 73 50 73S9 62 9 50S24 27 50 27z', t, 9) + F('M30 40C40 33 58 33 68 37C58 42 42 42 32 47z', '#fff', 'opacity=".75"')),
  syrup: t => F(box(38, 20, 24, 16, 2), mix(t, '#000', .3)) + lit(box(24, 32, 52, 60, 12), t, 8) + lit(box(34, 8, 32, 16, 5), PALE, 5) + sticker(24, 50, 52, 26, t) + shine(33, 41, 41, 41),
  drops: t => lit('M42 4Q50-2 58 4V24H42z', TINTS.pink, 4) + lit(box(35, 22, 30, 14, 4), PALE, 4) + lit(box(27, 36, 46, 56, 12), t, 8) + sticker(27, 54, 46, 24, t) + shine(36, 45, 43, 45),
  inhaler: t => lit(box(40, 6, 30, 34, 7), PALE, 5) + lit('M36 30H74V84Q74 92 66 92H20Q12 92 12 84V70Q12 64 18 64H36z', t, 8) + F(box(12, 70, 9, 16, 3), mix(t, '#000', .35)) + shine(45, 42, 45, 56),
  needle: t => tilt(line(50, 80, 50, 97, STEEL, 3) + lit(box(38, 24, 24, 54, 5), PALE, 5) + F(box(41, 46, 18, 29, 3), t) + [36, 46, 56, 66].map(y => line(54, y, 59, y, STEEL, 2)).join('') + F(box(46, 8, 8, 20, 2), STEEL) + lit(box(35, 3, 30, 8, 4), t, 3), 40),
  cream: t => lit('M26 8H74L66 70H34z', t, 8) + F(box(24, 4, 52, 8, 2), mix(t, '#000', .25)) + lit(box(37, 70, 26, 22, 5), PALE, 5) + line(39, 34, 60, 34, '#fff', 5) + line(41, 46, 55, 46, '#fff', 4, 'opacity=".7"'),
  sachet: t => lit('M22 14L30 20L38 14L46 20L54 14L62 20L70 14L78 20V88H22z', t, 8) + sticker(22, 42, 56, 28, t) + shine(31, 30, 41, 30),
  patch: t => tilt(lit(box(8, 30, 84, 40, 20), t, 7) + F(box(35, 34, 30, 32, 5), '#fff', 'opacity=".55"') + [[43, 43], [57, 43], [50, 50], [43, 57], [57, 57]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" style="fill:${dark(t)}"/>`).join('')),
  jar: t => F(box(33, 24, 34, 14, 3), mix(t, '#000', .35)) + lit(box(22, 32, 56, 58, 13), t, 9) + lit(box(27, 9, 46, 19, 6), '#E9DFFF', 6) + [40, 50, 60].map(x => line(x, 15, x, 22, '#B9A3EE', 3)).join('') + sticker(22, 51, 56, 23, t) + shine(33, 41, 41, 41),
}
/** A bottle nobody has chosen a colour for gets one by its name, the same on the phone. */
const PAINT = ['#2F9BE8', '#E8456F', '#7A4FD6', '#F5892F', '#2FB97C', '#E9A91C']
const paintOf = (name: string) => { let a = 7; for (const c of plainName(name).toLowerCase()) a = (Math.imul(a, 31) + c.charCodeAt(0)) | 0; return PAINT[(a & 0x7fffffff) % 6] }

/** The picture of a medicine. Only drawn numbers and colours go in, never a name. */
export const Picture = memo(function Picture({ name, look, size }: { name: string; look?: string; size: number }) {
  const { shape, tint, other } = readLook(look)
  return <svg className="med-picture" viewBox="0 0 100 100" style={{ width: `${size / 16}rem`, height: `${size / 16}rem` }} aria-hidden dangerouslySetInnerHTML={{ __html: DRAW[shape](TINTS[tint] ?? paintOf(name), TINTS[other] ?? PALE) }} />
})

/** First the shape, then the colour. Each press is kept at once, and shows everywhere. */
export function LookBox({ name, close }: { name: string; close(): void }) {
  const { data, refresh, say } = useShell(), box = useRef<HTMLDialogElement>(null), done = useRef<HTMLButtonElement>(null), now = data.looks[name], { shape, tint, other } = readLook(now)
  useEffect(() => { box.current!.showModal(); done.current!.focus({ preventScroll: true }) }, [])
  const keep = async (s: Shape, a: string, b: string) => { try { await api.setLook(name, writeLook(s, a, b)); await refresh() } catch (e) { say((e as Error).message) } }
  const colours = (title: string, at: string, pick: (t: string) => void) => <fieldset className="look-colours"><legend>{title}</legend>{Object.entries(TINTS).map(([id, c]) => <label key={id} title={id}><input type="radio" className="sr" name={title} aria-label={id} checked={id === at} onChange={() => pick(id)} /><i style={{ background: c }}>{id === at && <Check size={18} strokeWidth={3.5} />}</i></label>)}</fieldset>
  return <dialog ref={box} className="dial look" aria-label={`Choose how ${name} looks`} onClose={close} onClick={e => { if (e.target === box.current) box.current.close() }}>
    <div className="look-now"><Picture name={name} look={now} size={132} /><h2>{name}</h2></div>
    <fieldset className="look-shapes"><legend>What does it look like?</legend>{SHAPES.map(([id, label]) => <label key={id}><input type="radio" className="sr" name="shape" checked={!!now && id === shape} onChange={() => keep(id, tint, other)} /><Picture name={name} look={[id, tint, other].join(':')} size={46} />{label}</label>)}</fieldset>
    {colours('Its colour', now ? tint : '', t => keep(shape, t, other))}
    {shape === 'capsule' && colours('The other half', other, t => keep(shape, tint, t))}
    <p>Look at the medicine itself. This picture is only yours, it does not come from your papers.</p>
    <button ref={done} className="btn primary" onClick={() => box.current!.close()}><Check size={18} />Done</button>
  </dialog>
}
