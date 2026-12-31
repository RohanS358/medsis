/** Draws the graphs in the README's Benchmarks. Change the numbers here, then run: node docs/benchmarks.mjs */
import { mkdirSync, writeFileSync } from 'node:fs'

// [question set, answered by rules, answered by the AI, wrong]
const sets = [
  ["Maya's questions, the main set", 26, 5, 0],
  ['Written later, in rougher words', 5, 15, 0],
  ['A second unseen set', 8, 7, 0],
  ['Things it must decline', 1, 14, 0],
  ['Talking, in words no rule knows', 6, 7, 0],
  ['Picking the right tool, asked directly', 0, 52, 3],
]
const danger = [['Real dangers', 'noticed', 10, 12], ['Harmless remarks', 'asked about needlessly', 2, 38]]
// [what, from, to, label] in seconds
const times = [
  ['With the graphics card', [['Answered by rules', 0, .3, 'under 0.3 s'], ['Needs the AI, typical', .5, 1, '0.5 to 1 s'], ['First question after a start', 0, 6.7, '6.7 s']]],
  ['Processor only', [['Answered by rules', 0, .3, 'under 0.3 s'], ['Needs the AI, typical', 5, 10, '5 to 10 s'], ['First question after a start', 0, 18.8, '18.8 s']]],
]
const models = [['Qwen3.5 2B (used)', 87], ['Gemma 4 E2B', 58]], NUMBERS = 87

const W = 800, X = 300, RULE = '#008573', AI = '#e58a74', WRONG = '#a42528', EMPTY = '#e2dbd1'
const text = (x, y, s, c = '', a = 'start') => `<text x="${x}" y="${y}" class="${c}" text-anchor="${a}">${s}</text>`
/** A bar with its far end rounded, or square where another part follows. */
const bar = (x, y, w, h, fill, round = true) => {
  const r = round ? Math.min(4, w / 2) : 0
  return `<path fill="${fill}" d="M${x} ${y}h${w - r}q${r} 0 ${r} ${r}v${h - 2 * r}q0 ${r} ${-r} ${r}h${r - w}z"/>`
}
const key = (y, items) => { let x = 28; return items.map(([c, s, w]) => { const g = `<rect x="${x}" y="${y - 11}" width="12" height="12" rx="3" fill="${c}"/>` + text(x + 19, y, s, 's'); x += w; return g }).join('') }
const save = (name, h, title, body) => writeFileSync(new URL(`benchmarks/${name}.svg`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" role="img" aria-label="${title}"><style>text{font-family:"Rethink Sans",Inter,"Segoe UI",Helvetica,Arial,sans-serif;font-size:15px;fill:#102e30}.t{font-size:18px;font-weight:700}.s{font-size:14px;fill:#41595a}.b{font-weight:700}.w{fill:#fff;font-weight:600;font-size:13px}.d{font-weight:600;font-size:13px}</style><rect width="${W}" height="${h}" rx="16" fill="#fbf8f4"/>${text(28, 38, title, 't')}${body}</svg>\n`)
const axis = (x, y, h) => `<path d="M${x} ${y}v${h}" stroke="#c9c4bc"/>`
mkdirSync(new URL('benchmarks/', import.meta.url), { recursive: true })

{
  const k = 7, top = 92
  save('answers', top + sets.length * 38 + 12, 'Questions answered correctly', key(66, [[RULE, 'Right, by rules alone', 180], [AI, 'Right, with the AI', 158], [WRONG, 'Wrong', 0]]) + axis(X, top - 4, sets.length * 38)
    + sets.map(([name, ...n], i) => {
      const y = top + i * 38 + 4, all = n[0] + n[1] + n[2]
      let x = X
      const parts = n.map((v, j) => {
        if (!v) return ''
        const last = !n.slice(j + 1).some(Boolean), w = v * k - (last ? 0 : 2)
        const g = bar(x, y, w, 22, [RULE, AI, WRONG][j], last) + (w >= 18 ? text(x + w / 2, y + 16, v, j === 1 ? 'd' : 'w', 'middle') : '')
        x += v * k
        return g
      }).join('')
      return text(X - 14, y + 16, name, '', 'end') + parts + text(x + 10, y + 16, `${all - n[2]} of ${all}`, 'b')
    }).join(''))
}
save('danger', 222, 'Danger, in words no rule knows', danger.map(([name, what, n, all], i) => {
  const y = 84 + i * 66
  return text(X - 14, y, name, '', 'end') + text(X - 14, y + 19, what, 's', 'end')
    + Array.from({ length: all }, (_, j) => `<circle cx="${X + 8 + j % 19 * 20}" cy="${y - 1 + Math.floor(j / 19) * 20}" r="7" fill="${j < n ? (i ? WRONG : RULE) : EMPTY}"/>`).join('')
    + text(X + 392, y + 5, `${n} of ${all}`, 'b')
}).join('') + text(28, 204, 'One dot is one sentence. Filled dots are the ones counted.', 's'))
{
  const k = 21, rows = times.flatMap(([m, r]) => r).length, end = 70 + times.length * 34 + rows * 30
  let y = 58
  const body = times.map(([machine, r]) => {
    y += 34
    return text(28, y - 10, machine, 'b') + r.map(([name, a, b, label], i) => {
      const at = y; y += 30
      return text(X - 14, at + 14, name, '', 'end') + (a ? `<rect x="${X + a * k}" y="${at}" width="${(b - a) * k}" height="18" rx="4" fill="${AI}"/>` : bar(X, at, b * k, 18, i ? AI : RULE)) + text(X + b * k + 9, at + 14, label, 'b')
    }).join('')
  }).join('')
  save('time', end + 28, 'Seconds until the answer', [0, 5, 10, 15, 20].map(s => `<path d="M${X + s * k} 60V${end - 6}" stroke="${s ? '#e8e2d9' : '#c9c4bc'}"/>` + text(X + s * k, end + 12, s + ' s', 's', 'middle')).join('') + body)
}
save('models', 134, `Numbers copied correctly from photos of papers, of ${NUMBERS}`, axis(X, 56, 68) + models.map(([name, n], i) => text(X - 14, 79 + i * 34, name, '', 'end') + bar(X, 63 + i * 34, n * 4.7, 22, i ? '#b9b4ac' : AI) + text(X + n * 4.7 + 9, 79 + i * 34, n, 'b')).join(''))
