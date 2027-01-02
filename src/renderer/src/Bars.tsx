import { useEffect, useRef } from 'react'
import { still } from './motion.ts'
import { loudness } from './voice.ts'

/** The AI at work, as bars, like on the phone (ui/Voice.kt). They follow the real sound: her voice while it listens, and its own while it reads aloud. While it `thinks` a wave runs through them. */
const HEIGHTS = [.3, .42, .34, .5, .4, .58, .46, .4, .62, .5, .44, .7, .56, 1, .56, .7, .44, .5, .62, .4, .46, .58, .4, .5, .34, .42, .3]
export function Bars({ thinks }: { thinks?: boolean }) {
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const bars = [...box.current!.children] as HTMLElement[], calm = still()
    let level = 0, frame = 0
    const draw = (t: number) => {
      if (thinks) { bars.forEach((b, i) => { b.style.scale = `1 ${(calm ? .35 : .16 + .5 * (.5 + .5 * Math.sin(t / 260 - i * .45))).toFixed(3)}` }); frame = requestAnimationFrame(draw); return }
      const now = loudness()
      level += (now - level) * (now > level ? .45 : .12) // up at once, down gently
      // Without movement they only grow and shrink together.
      bars.forEach((b, i) => { const wave = calm ? .8 : .5 + .5 * Math.sin(t / 1000 * (5 + i * 5 % 4 * 1.6) + i * 1.7); b.style.scale = `1 ${(.12 + .88 * HEIGHTS[i] * (.1 + .9 * level * (.35 + .65 * wave))).toFixed(3)}` })
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [thinks])
  return <span className="bars" ref={box} aria-hidden="true">{HEIGHTS.map((_, i) => <i key={i} />)}</span>
}
