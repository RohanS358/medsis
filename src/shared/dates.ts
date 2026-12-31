const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "2026-05-12" -> "12 May 2026"; "2026-05" -> "May 2026" */
export function human(iso: string, withYear = true): string {
  const [y, m, d] = iso.split('-').map(Number)
  if (!m) return iso
  return [d, MONTHS[m - 1], withYear ? y : ''].filter(Boolean).join(' ')
}
/** How long ago, or how long until, seen from today: "7 weeks ago", "in 6 weeks". A bare month is counted in months. */
export function ago(iso: string, today: string): string {
  const n = iso.length > 7 ? daysBetween(iso, today) : 0, d = Math.abs(n), [y, m] = iso.split('-').map(Number), [ty, tm] = today.split('-').map(Number)
  const months = iso.length > 7 ? Math.floor(d / 30.4) : Math.abs((ty - y) * 12 + tm - m), past = iso.length > 7 ? n > 0 : iso < today.slice(0, 7)
  if (iso.length > 7 && d < 2) return n === 0 ? 'today' : n > 0 ? 'yesterday' : 'tomorrow'
  if (iso.length === 7 && !months) return 'this month'
  const [k, unit] = iso.length > 7 && d < 14 ? [d, 'day'] : iso.length > 7 && d < 63 ? [Math.round(d / 7), 'week'] : months < 24 ? [months, 'month'] : [Math.floor(months / 12), 'year'], long = `${k} ${unit}${k === 1 ? '' : 's'}`
  return past ? `${long} ago` : `in ${long}`
}
/** The same inside a sentence: "found February 2026" -> "found 10 months ago". Never for words quoted from a paper. */
export const fromToday = (text: string, today: string) => text.replace(/\b(?:(\d{1,2}) )?([A-Z][a-z]+) (\d{4})\b/g, (all, d, name, y) => { const m = monthNumber(name); return m ? ago(`${y}-${String(m).padStart(2, '0')}${d ? '-' + d.padStart(2, '0') : ''}`, today) : all })
export const humanise = (text: string) => text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, d => human(d))
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)
export function addMonths(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n)
  return d.toISOString().slice(0, 10)
}
export const addDays = (iso: string, n: number) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10)
/** This minute on the laptop's own clock: "2026-12-28T08:00" */
export const localMinute = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
/** "19:00" -> "7:00 pm" */
export const clock12 = (t: string) => `${Number(t.slice(0, 2)) % 12 || 12}:${t.slice(3, 5)} ${t < '12' ? 'am' : 'pm'}`
export const monthNumber = (name: string) => MONTHS.findIndex(m => m.toLowerCase() === name.toLowerCase()) + 1
/** The days of "2027-02" in weeks from Sunday, with null where the month has no day. */
export function weeksOf(month: string): (string | null)[][] {
  const first = month + '-01', count = daysBetween(first, addMonths(first, 1)), lead = new Date(first).getUTCDay()
  const cells = Array.from({ length: Math.ceil((lead + count) / 7) * 7 }, (_, i) => i >= lead && i < lead + count ? addDays(first, i - lead) : null)
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7))
}

const real = (y: number, m: number, d: number) => { const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; return y >= 1900 && y < 2070 && m >= 1 && m <= 12 && new Date(iso + 'T00:00:00Z').toISOString().slice(0, 10) === iso ? iso : '' }
const DATE = /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b|\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b|\b(\d{1,2})(?:st|nd|rd|th)?[-\s]+([A-Za-z]{3,9})\.?,?[-\s]+(\d{4})\b|\b([A-Za-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})\b/g
/** Dates as papers write them. 3/4/2026 is read day first (unless the paper is known to put the month first) and marked unsure. A Nepali year such as 2083 is not turned into one of these, but left out. */
export function datesIn(text: string, monthFirst = false): { iso: string; at: number; unsure: boolean }[] {
  const month = (s: string) => MONTHS.findIndex(m => m.slice(0, 3).toLowerCase() === s.slice(0, 3).toLowerCase() && m.toLowerCase().startsWith(s.toLowerCase().replace(/^sept$/, 'sep'))) + 1
  return [...text.matchAll(DATE)].flatMap(m => {
    const n = m.map(Number), first = n[4] > 12 || (n[5] <= 12 && !monthFirst)
    const iso = m[1] ? real(n[1], n[2], n[3]) : m[4] ? (first ? real(n[6], n[5], n[4]) : real(n[6], n[4], n[5])) : m[7] ? real(n[9], month(m[8]), n[7]) : real(n[12], month(m[10]), n[11])
    return iso ? [{ iso, at: m.index, unsure: !!m[4] && n[4] <= 12 && n[5] <= 12 && n[4] !== n[5] }] : []
  })
}

/** The name of the picture that says when a tablet is taken: the part of the day, with a small plate if it goes with a meal. */
export const sign = (s: { part: string; food: string[] }) => `time:${s.part}${s.food.length ? ':meal' : ''}`
