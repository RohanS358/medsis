import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import type { Doc, Line, Passage, Section, Table } from '../shared/types.ts'
import { datesIn } from '../shared/dates.ts'

/** Read a PDF into lines with positions, then into sections, tables and citable passages. */
export async function readPaper(bytes: Uint8Array, id: string, file: string): Promise<Doc> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 })
  const pdf = await task.promise
  const lines: Line[] = [], pages: Doc['pages'] = []
  for (let page = 1; page <= pdf.numPages; page++) {
    const p = await pdf.getPage(page)
    const [, , w, h] = p.view
    pages.push({ w, h })
    const rows = new Map<number, { x: number; w: number; h: number; text: string }[]>()
    for (const item of (await p.getTextContent()).items) {
      if (!('str' in item) || !item.str.trim()) continue
      const y = item.transform[5]
      const key = [...rows.keys()].find(k => Math.abs(k - y) < 2) ?? y
      rows.set(key, [...(rows.get(key) ?? []), { x: item.transform[4], w: item.width, h: item.height, text: item.str.trim() }])
    }
    for (const [y, cells] of [...rows].sort((a, b) => b[0] - a[0])) {
      cells.sort((a, b) => a.x - b.x)
      // Some programs write every word on its own. Words this close belong together; columns are further apart.
      for (let i = 1; i < cells.length; i++) { const a = cells[i - 1], b = cells[i], gap = b.x - a.x - a.w; if (gap < Math.max(a.h, b.h) * .35) { cells.splice(i - 1, 2, { x: a.x, w: b.x + b.w - a.x, h: Math.max(a.h, b.h), text: a.text + (gap > a.h * .08 ? ' ' : '') + b.text }); i-- } }
      const last = cells[cells.length - 1]
      const size = Math.max(...cells.map(c => c.h))
      lines.push({ page, x: cells[0].x, y: h - y - size, w: last.x + last.w - cells[0].x, h: size, text: cells.map(c => c.text).join(' '), cells })
    }
  }
  await task.destroy()
  if (!lines.length) throw new Error('This looks like a photo or scan. I can only read papers that contain real text.')

  return buildDoc(lines, pages, id, file)
}

/**
 * What one paper alone can't tell, the others may. 02/07/2026 is February if she has a paper that says 01/13/2026, and none that says 13/01/2026.
 * A slip with only a name on it is hers if her other papers carry that name.
 */
export function together(docs: Doc[]): Doc[] {
  const order = (d: Doc) => { const n = [...d.lines.map(l => l.text).join('\n').matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.]\d{4}\b/g)].map(m => [Number(m[1]), Number(m[2])]); return { month: n.some(([a, b]) => a <= 12 && b > 12 && b <= 31), day: n.some(([a, b]) => a > 12 && a <= 31 && b <= 12) } }
  const own = docs.map(order), all = own.filter((_, i) => docs[i].personal), abroad = all.some(o => o.month) && !all.some(o => o.day)
  const names = [...new Set(docs.filter(d => d.personal).flatMap(d => d.lines.flatMap(l => l.cells.map(c => c.text.match(WHOSE)?.[1].replace(/\s+(age|sex|dob|mrn|id|patient)\b.*$/i, '').trim().toLowerCase() ?? ''))))].filter(n => n.includes(' '))
  const hers = (d: Doc) => !!d.date && d.lines.some(l => names.some(n => (' ' + l.text.toLowerCase().replace(/[^\p{L}]+/gu, ' ') + ' ').includes(` ${n} `)))
  return docs.map((d, i) => {
    const flip = own[i].month ? !own[i].day : !own[i].day && abroad, [y, m, day] = d.date.split('-')
    return { ...d, ...(flip ? { monthFirst: true } : {}), ...(flip && d.unsure ? { date: `${y}-${day}-${m}` } : {}), personal: d.personal || hers(d) }
  }).sort((a, b) => a.date.localeCompare(b.date) || a.file.localeCompare(b.file))
}
const WHOSE = /^(?:patient(?:'?s)?(?: name)?|pt\.? name|child'?s name|name(?: of patient)?)\s*[:\-]\s*([A-Za-z][A-Za-z.'-]+(?: [A-Za-z][A-Za-z.'-]+)+)/i

const one = (l: Line) => l.cells.length === 1
type Kind = 'skip' | 'title' | 'heading' | 'text'
const HEADING = /^(rx|℞|(provisional |final )?diagnos[ie]s|(known |drug )*allerg(y|ies)|(current |regular |discharge |new |home )?(medicines?|medications?|drugs|treatment|prescription)|advice|plan|vitals?|vital signs|(past |medical |family |social )*history|investigations?|(on |physical )?examination|findings|assessment|impression|results?|follow[- ]?up|(chief |presenting )?complaints?|summary|procedures?|recommendations?)( (list|given|advised|signs|on discharge|at discharge|started|stopped|on admission|notes?))?\s*:?$/i
const NAMED = /^(patient('?s)?( name| id| no\.?)?|pt\.? name|child'?s name|name( of patient)?|mrn|uhid|hospital no\.?|reg(istration|d)?\.? no\.?|age ?\/ ?sex)\s*[:\-]/i
export const KIND_OF_PAPER = /\b(prescription|report|summary|letter|visit note|consultation|certificate|record|referral|discharge)\b/i

/** Lines with positions -> title, date, sections, tables and citable passages. Used for PDFs and for photos she has checked. */
export function buildDoc(lines: Line[], pages: Doc['pages'], id: string, file: string): Doc {
  const all = lines.map(l => l.text).join('\n')
  // Papers that name their parts plainly, in larger letters, need no guessing. Everyone else's are worked out from how a paper usually looks.
  return /^Date: \d{4}-\d{2}-\d{2}/m.test(all) && lines.some(l => l.h >= 16) && lines.some(l => l.h >= 11.5 && l.h < 16) && !lines.some(l => l.h < 11.5 && one(l) && HEADING.test(l.text.trim())) ? plainDoc(lines, pages, id, file) : anyDoc(lines, pages, id, file)
}

function plainDoc(lines: Line[], pages: Doc['pages'], id: string, file: string): Doc {
  const body = lines.filter(l => l.h >= 9)
  const titleAt = body.findIndex(l => l.h >= 16)
  const all = body.map(l => l.text).join('\n')
  const doc: Doc = {
    id, file, title: body[titleAt].text, org: titleAt > 0 ? body[titleAt - 1].text : '', pages, lines, sections: [],
    date: datesIn(all.match(/^Date: (\d{4}-\d{2}-\d{2})/m)?.[1] ?? '')[0]?.iso ?? '',
    author: all.match(/^(?:Seen|Prescribed|Discharged|Reported|Given) by: (.+?)(?:,|$)/m)?.[1] ?? '',
    personal: /^Patient: /m.test(all),
  }
  const top = lines.indexOf(body[titleAt])
  return sections(doc, lines.map((l, i) => l.h < 9 || i <= top || /^(Date|Patient|(Seen|Prescribed|Discharged|Reported|Given) by): /.test(l.text) ? 'skip' : l.h >= 11.5 ? 'heading' : 'text'))
}

/** A paper from any clinic. What can't be told for certain is left empty, and the app says so. */
function anyDoc(lines: Line[], pages: Doc['pages'], id: string, file: string): Doc {
  const letters = (s: string) => s.replace(/[^A-Za-z]/g, '')
  const cells = lines.flatMap(l => l.cells.map(c => c.text)), top = lines.slice(0, 8).filter(l => one(l) && l.text.length < 70)
  const largest = top.reduce<Line | undefined>((a, l) => (!a || l.h > a.h ? l : a), undefined), titled = top.find(l => KIND_OF_PAPER.test(l.text)) ?? largest
  // The day it was written: named as such, or the only date near the top. Never a birthday or a coming visit.
  const found = lines.flatMap((l, line) => l.cells.flatMap(c => datesIn(c.text).map(d => ({ ...d, line, before: c.text.slice(0, d.at) })))).filter(d => !/birth|dob|born|follow|next|review|valid|expir|due|appointment|admi(ssion|tted)/i.test(d.before))
  const named = found.find(d => /(date|dated|visit|discharged?|reported|report)( on| date)?\s*[:\-]?\s*$/i.test(d.before)), near = found.filter(d => d.line < 12), date = named ?? (new Set(near.map(d => d.iso)).size === 1 ? near[0] : undefined)
  const doctor = cells.map(c => c.match(/^(?:consultant|doctor|physician|(?:seen|prescribed|discharged|reported|signed) by)\s*[:\-]\s*(.+?)(?:,|$)/i)?.[1]).find(Boolean) ?? cells.map(c => c.match(/^(Dr\.? .{2,40}?)(?:,|$)/)?.[1]).find(Boolean) ?? ''
  const doc: Doc = {
    id, file, title: titled?.text ?? file.replace(/\.\w+$/, ''), org: top.find(l => l !== titled && lines.indexOf(l) < lines.indexOf(titled!))?.text ?? '', pages, lines, sections: [],
    date: date?.iso ?? '', ...(date?.unsure ? { unsure: true } : {}), author: doctor, personal: cells.some(c => NAMED.test(c)),
  }
  const start = titled ? lines.indexOf(titled) : -1
  return sections(doc, lines.map((l, i) => {
    if (i <= start) return 'skip'
    const next = lines[i + 1], words = l.text.trim()
    if (!one(l) || words.length > 60 || datesIn(words).length || /[.,;]$/.test(words)) return 'text'
    return HEADING.test(words) || (letters(words).length > 3 && words === words.toUpperCase() && !/\d/.test(words)) || (next && !!next.cells.length && one(next) && l.h > next.h * 1.05 && letters(words).length > 3) ? 'heading' : 'text'
  }), true)
}

function sections(doc: Doc, kinds: Kind[], any = false): Doc {
  let section: Section | null = null
  doc.lines.forEach((l, i) => {
    if (kinds[i] === 'skip') return
    if (kinds[i] === 'heading') { section = { title: l.text.replace(/\s*:$/, ''), lines: [], passages: [], tables: [] }; doc.sections.push(section); return }
    if (!section) { section = { title: 'About this paper', lines: [], passages: [], tables: [] }; doc.sections.push(section) }
    section.lines.push(i)
  })
  for (const [n, s] of doc.sections.entries()) fillSection(doc, s, n, any)
  return doc
}

/** What a result begins with. A heading or the rest of a long line does not. */
const RESULT = /^([<>]?\s?\d|(positive|negative|detected|not detected|reactive|non-reactive|normal|nil|absent|present)\b)/i
const BULLET = /^[•\-–]\s*/

function fillSection(doc: Doc, s: Section, n: number, any: boolean) {
  const wide = Math.max(0, ...doc.lines.map(l => l.x + l.w)), numbered = /^\(?\d{1,2}[.)]\s+(?=\S)/, pair = /^[^:]{2,30}\s*:\s*\S/
  const add = (text: string, lines: number[]) => {
    if (text.trim()) s.passages.push({ id: `${doc.id}:${n}:${s.passages.length}`, docId: doc.id, section: s.title, text: text.trim(), lines } satisfies Passage)
  }
  let table: (Table & { cols: number[]; mids: number[] }) | null = null
  // Headings are often centred over their column, so elsewhere the nearest edge or middle decides.
  const place = (t: { cols: number[]; mids: number[] }, c: Line['cells'][number]) => { if (!any) return column(t.cols, c.x); const mid = c.x + (c.w ?? 0) / 2, far = t.cols.map((x, i) => Math.min(Math.abs(x - c.x), Math.abs(t.mids[i] - mid))); return far.indexOf(Math.min(...far)) }
  let para: { text: string; line: number }[] = []
  const flush = () => { if (para.length) sentences(para).forEach(p => add(p.text, p.lines)); para = [] }

  s.lines.forEach((i, k) => {
    const l = doc.lines[i], prev = k ? doc.lines[s.lines[k - 1]] : null
    const gap = prev && prev.page === l.page ? l.y - prev.y : 99
    const bullet = BULLET.test(l.text)
    // "Name: ...   Date: ..." side by side is not a table.
    if (any && l.cells.length >= 2 && l.cells.every(c => pair.test(c.text))) { flush(); table = null; for (const c of l.cells) add(c.text, [i]); return }
    // Lines this close are one row that was too long, unless a new one plainly begins: something in the first column, and a result in the second.
    const begins = table && l.cells.length >= 2 && place(table, l.cells[0]) === 0 && place(table, l.cells[1]) === 1 && RESULT.test(l.cells[1].text)
    if (table && gap < 16 && !bullet && !begins && l.x >= table.cols[0] - 1) { // a wrapped cell
      const row = table.rows[table.rows.length - 1]
      const cells = row?.cells ?? table.header
      for (const c of l.cells) { const at = place(table, c); cells[at] = `${cells[at]} ${c.text}`.trim() }
      row?.lines.push(i)
      return
    }
    if (gap > 25) table = null // a new table under the first
    if (l.cells.length >= 2 && !bullet) {
      flush()
      if (!table) {
        const next = doc.lines[s.lines[k + 1]]
        // "ALT  28" with no headings above: already a row.
        const bare = any && l.cells.length === 2 && /^[A-Za-z]/.test(l.cells[0].text) && /^\d/.test(l.cells[1].text) && !datesIn(l.cells[1].text).length
        const cols = l.cells.map(c => c.x), header = l.cells.map(c => bare ? '' : c.text)
        if (!bare && next && next.x < cols[0] - 5) { cols.unshift(next.x); header.unshift('') }
        table = { header, rows: [], cols, mids: cols.map((x, i) => { const c = l.cells[i - (cols.length - l.cells.length)]; return c ? c.x + (c.w ?? 0) / 2 : x }) }
        s.tables.push(table)
        if (bare) table.rows.push({ cells: l.cells.map(c => c.text), lines: [i] })
      } else {
        const cells = table.cols.map(() => '')
        for (const c of l.cells) { const at = place(table, c); cells[at] = `${cells[at]} ${c.text}`.trim() }
        table.rows.push({ cells, lines: [i] })
      }
      return
    }
    table = null
    if (bullet) { flush(); para.push({ text: l.text.replace(BULLET, ''), line: i }) }
    else {
      // Elsewhere a new line is a new thing, unless the one before it was full.
      if (any && (numbered.test(l.text) || (prev && prev.x + prev.w < wide * .8))) flush()
      para.push({ text: any ? l.text.replace(numbered, '') : l.text, line: i })
    }
  })
  flush()
  for (const t of s.tables) for (const r of t.rows) {
    add(r.cells.map((c, j) => (j === 0 || !t.header[j] ? c : c && `${t.header[j]}: ${c}`)).filter(Boolean).join('; '), r.lines)
  }
}

const column = (cols: number[], x: number) => { let at = 0; cols.forEach((c, i) => { if (x >= c - 3) at = i }); return at }

/** Split a paragraph into sentences, remembering which printed lines each one touches. */
function sentences(para: { text: string; line: number }[]) {
  const joined = para.map(p => p.text).join(' ')
  const out: { text: string; lines: number[] }[] = []
  let start = 0
  for (const end of [...[...joined.matchAll(/(?<!\b(?:Dr|Mr|Mrs|Ms|No|Tab|Cap|Inj|Syp|Syr|Ref|Pt|St|[A-Z]))\.(?=\s+[A-Z0-9])/g)].map(m => m.index + 1), joined.length]) {
    const lines: number[] = []
    let at = 0
    for (const p of para) { if (at < end && at + p.text.length > start) lines.push(p.line); at += p.text.length + 1 }
    const text = joined.slice(start, end).trim()
    if (/^\d+\.$/.test(text)) continue // "1." belongs to the sentence after it
    out.push({ text: text.replace(/^\d+\. /, ''), lines })
    start = end
  }
  return out
}
