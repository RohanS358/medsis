/** A photo of a paper. The AI only copies the print; Maya checks it against the photo; then the same rules that read PDFs read it. */
import type { Doc, Line } from '../shared/types.ts'
import { buildDoc, KIND_OF_PAPER } from './pdf.ts'

export const COPY_PROMPT = `Copy this photo of a medical paper exactly as printed. Do not leave anything out, explain or correct anything.
Write the main title as "# title", each section heading as "## heading", each table row as "| cell | cell |", each bullet as "- text". Copy all other lines as they are.`

/** Tidy what the model copied, without changing any word. */
export const tidy = (raw: string) => raw.replace(/^```\w*\s*$/gm, '').split('\n').map(l => l.replace(/\*\*/g, '').replace(/^#{3,}/, '##').trim())
  .filter(l => !/^\|[\s:|-]+\|$/.test(l) && !/^SYNTHETIC DOCUMENT|^Page \d+$/.test(l))
  .map(l => (l.startsWith('|') ? `| ${l.replace(/^\||\|$/g, '').split('|').map(c => c.trim()).join(' | ')} |` : l)).join('\n').replace(/\n{3,}/g, '\n\n').trim()

export function readPhotoText(text: string, id: string, file: string, page = { w: 595, h: 842 }): Doc {
  const rows = text.split('\n').map(l => l.trim()), lines: Line[] = []
  let y = 40, blank = false
  const put = (h: number, cells: string[], x = 62) => {
    y += blank ? 30 : cells.length > 1 ? 19.5 : 14.5
    blank = false
    const at = cells.map((c, i) => ({ x: cells.length > 1 ? 68 + i * 120 : x, text: c }))
    lines.push({ page: 1, x: at[0].x, y, w: cells.length > 1 ? 0 : cells[0].length * 5, h, text: cells.filter(Boolean).join(' '), cells: at.filter(c => c.text) })
  }
  const start = rows.findIndex(l => l.startsWith('# ')), next = rows.findIndex((l, i) => i > start && l)
  // "# Clinic" then "Visit note" on its own line: the second is the paper's title.
  // It is sometimes copied as "## Visit note", so what gives it away is the date or patient line right after it.
  const after = rows.find((l, i) => i > next && l) ?? ''
  const two = start >= 0 && next > 0 && !/^(\||-)|^[^:]{2,30}:\s*\S|\d/.test(rows[next]) && rows[next].length < 60 && (!rows[next].startsWith('#') || /^(Date|Patient):/.test(after))
    // "# Prescription" is a title already. What follows it is the patient, not another one.
    && !(KIND_OF_PAPER.test(rows[start]) && !KIND_OF_PAPER.test(rows[next]))
  rows.forEach((l, i) => {
    if (!l) { blank = true; return }
    if (i === start) put(two ? 12 : 18, [l.slice(2)])
    else if (two && i === next) put(18, [l.replace(/^#+ /, '')])
    else if (/^#+ /.test(l)) put(12, [l.replace(/^#+ /, '')])
    else if (l.startsWith('|')) put(10.5, l.replace(/^\||\|$/g, '').split('|').map(c => c.trim()))
    else put(10.5, [l.replace(/^[-*•] /, '• ')], /^[-*•] /.test(l) ? 76 : 62)
  })
  return { ...buildDoc(lines, [page], id, file), photo: true }
}
