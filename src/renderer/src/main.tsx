import './styles.css'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { Safe } from './Safe.tsx'

// The scrollbar is clear while something moves and fades after; styles.css does the fading.
const resting = new WeakMap<HTMLElement, number>()
addEventListener('scroll', e => {
  const el = e.target
  if (!(el instanceof HTMLElement)) return
  el.dataset.scrolling = ''
  clearTimeout(resting.get(el)); resting.set(el, window.setTimeout(() => delete el.dataset.scrolling, 900))
}, { capture: true, passive: true })

createRoot(document.getElementById('root')!).render(<Safe><App /></Safe>)
