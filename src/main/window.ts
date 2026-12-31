/** Where the window was, read back from a file that may be half written, from another screen, or not ours. Anything odd means the usual size. */
export interface Area { x: number; y: number; width: number; height: number }
const USUAL = { width: 1280, height: 860 }

/** `areas`: the screens there are now. The window keeps its place only if its title bar can still be reached on one of them. */
export function windowFrom(text: string, areas: Area[]): Partial<Area> & { width: number; height: number } {
  let was: Partial<Area> | null = null
  try { was = JSON.parse(text) } catch { /* damaged */ }
  const { x, y, width, height } = was ?? {}
  if (![width, height].every(n => Number.isFinite(n) && n! >= 400 && n! <= 20000)) return USUAL
  const size = { width: Math.round(width!), height: Math.round(height!) }
  if (![x, y].every(n => Number.isFinite(n))) return size
  const on = areas.find(a => x! + size.width > a.x + 100 && x! < a.x + a.width - 100 && y! >= a.y - 20 && y! < a.y + a.height - 60)
  if (on) return { x: Math.round(x!), y: Math.round(y!), ...size }
  const main = areas[0] ?? USUAL
  return { width: Math.min(size.width, main.width), height: Math.min(size.height, main.height) }
}
