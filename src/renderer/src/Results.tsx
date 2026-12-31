import { ArrowDown, ArrowRight, ArrowUp, Plus } from 'lucide-react'
import { useState } from 'react'
import type { Entry, Overview, Series } from '../../shared/types.ts'
import { ago, human } from '../../shared/dates.ts'
import { mark, MAIN, moved, shown, type Mark } from '../../shared/summary.ts'
import { api } from './api.ts'
import { grow } from './motion.ts'
import { EntryForm } from './History.tsx'
import { Chip, Fold, PageFrame, Words, useShell } from './ui.tsx'

interface Dot { date: string; value: number; value2?: number; mine?: Entry }

/** What she measured herself, for the same chart. */
export const homeDots = (data: Overview, s: Series): Dot[] => data.history.filter(e => e.category === 'reading' && ((s.key === 'bp' && e.data.kind === 'Blood pressure') || (s.key === 'weight' && e.data.kind === 'Weight'))).map(e => {
  const [value, value2] = e.data.value.split('/').map(Number)
  return { date: e.data.when || e.createdAt.slice(0, 10), value, value2, mine: e }
})

/** Never colour alone: an arrow or a tick, and the word. */
export function Flag({ s, m = s ? mark(s) : null }: { s?: Series; m?: Mark }) {
  if (!m) return null
  const arrow = m.is === 'Inside' ? '\u2713' : m.is === 'Higher' ? '\u2191' : '\u2193'
  return <b className={`flag ${m.is === 'Inside' ? 'is-good' : m.critical ? 'is-critical' : 'is-out'}`}><i aria-hidden="true">{m.critical ? arrow + arrow : arrow}</i>{m.is === 'Inside' ? 'In range' : `${m.critical ? 'Critical, ' : ''}${m.is === 'Higher' ? 'above range' : 'below range'}`.replace(/^[ab]/, c => c.toUpperCase())}</b>
}

export function Results() {
  const { data, refresh, say } = useShell(), [adding, setAdding] = useState(false)
  const main = data.series.filter(s => MAIN.includes(s.key)), other = data.series.filter(s => !MAIN.includes(s.key))
  return (
    <PageFrame plain title="My numbers" actions={<button className="btn primary" onClick={() => setAdding(!adding)}><Plus size={20} />Add mine</button>}>
      {adding && <EntryForm draft={{ category: 'reading', data: {} }} saveLabel="Save" onCancel={() => setAdding(false)} onSave={async d => { try { await api.saveEntry({ category: 'reading', data: d }); await refresh(); setAdding(false); say('Saved') } catch (e) { say((e as Error).message) } }} />}
      <div className="charts">
        {main.map(s => {
          const first = s.points[0], last = s.points.at(-1)!, own = homeDots(data, s), Way = last.value < first.value ? ArrowDown : last.value > first.value ? ArrowUp : ArrowRight
          return (
            <section key={s.key} className="chart">
              <header><h2><Words>{s.label}</Words></h2><p className="figure">{shown(last)}<small>{s.unit}</small></p>
                <p className="move">{first !== last && <><Way size={18} aria-hidden="true" />{`${moved(first, last)} ${shown(first)}`.replace(/^./, c => c.toUpperCase())}</>} <Flag s={s} /></p></header>
              <Plot s={s} own={own} />
              {own.length > 0 && <p className="key" ref={grow}><i className="dot" />From your papers<i className="dot own" />Measured by you</p>}
              {s.doctorSays ? <p className="says" title={`The doctor, ${human(s.doctorSays.date)}`}>"{s.doctorSays.text}" <Chip small refs={[s.doctorSays.ref]} /></p> : null}
              {s.key === 'hba1c' && <Fold title="What should it be?"><p>The laboratory's usual range is {s.range} %. Your doctor uses a target instead, and no paper says what yours is. It is on your list to ask.</p></Fold>}
            </section>
          )
        })}
      </div>
      <Fold icon="papers" title={`Other tests: ${other.length}`}><div className="table-wrap"><table>
        <thead><tr><th>Test</th><th>First</th><th>Latest</th><th>Laboratory's usual range</th><th>Now</th><th><span className="sr">Source</span></th></tr></thead>
        <tbody>{other.map(s => {
          const a = s.points[0], b = s.points.at(-1)!
          return <tr key={s.key}><th scope="row"><Words>{s.label}</Words></th><td>{a === b ? '' : <>{shown(a)} <small title={human(a.date)}>{ago(a.date, data.today)}</small></>}</td><td>{shown(b)} {s.unit} <small title={human(b.date)}>{ago(b.date, data.today)}</small></td><td>{s.range}</td><td><Flag s={s} /></td><td><Chip refs={[b.ref]} /></td></tr>
        })}</tbody>
      </table></div><p className="note">This is the laboratory's own range. What it means for you is a question for your doctor. Two arrows: past a general alert limit used by laboratories, not from your papers.</p></Fold>
    </PageFrame>
  )
}

const W = 420, H = 170, L = 18, R = 46, T = 26, B = 26
export function Plot({ s, own }: { s: Series; own: Dot[] }) {
  const { show, data, view } = useShell()
  const dots: (Dot & { refs: Parameters<typeof show>[0] })[] = [...s.points.map(p => ({ ...p, refs: p.ref ? [p.ref] : [] })), ...own.map(o => ({ ...o, refs: [{ kind: 'you' as const, entryId: o.mine!.id, quote: `${o.mine!.data.kind} ${o.mine!.data.value}` }] }))]
  const all = dots.flatMap(d => d.value2 ? [d.value, d.value2] : [d.value]), pad = (Math.max(...all) - Math.min(...all)) * 0.12 || 1
  const min = Math.min(...all) - pad * (s.points[0].value2 ? 2.6 : 1), max = Math.max(...all) + pad
  const t0 = Date.parse(s.points[0].date), t1 = Math.max(Date.parse(data.today), ...dots.map(d => Date.parse(d.date)))
  const x = (d: string) => L + (Date.parse(d) - t0) / (t1 - t0 || 1) * (W - L - R), y = (v: number) => T + (max - v) / (max - min) * (H - T - B)
  const path = (pick: (d: Dot) => number | undefined) => s.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date)} ${y(pick(p)!)}`).join('')
  // Only where she started and where she is now; pointing at a dot shows the rest. The technical view shows all that fit.
  let lastX = -99
  const labelled = new Set(s.points.map((p, i) => ({ p, i })).filter(({ p, i }) => { const at = x(p.date), ok = i === 0 || i === s.points.length - 1 || (view === 'technical' && at - lastX > 44 && x(s.points.at(-1)!.date) - at > 44); if (ok) lastX = at; return ok }).map(({ p }) => p.date))
  return (
    <svg className="plot" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`${s.label}: ${s.points.map(p => `${shown(p)} on ${human(p.date)}`).join(', ')}`}>
      <line x1={L} x2={W - 8} y1={H - B} y2={H - B} className="axis" />
      <path d={path(d => d.value)} className="trend" pathLength={1} />{s.points[0].value2 && <path d={path(d => d.value2)} className="trend" pathLength={1} />}
      {dots.map((d, i) => {
        const label = !d.mine && labelled.has(d.date)
        return (
          <g key={i} style={{ animationDelay: `${120 + i * 60}ms` }} className={`mark-dot ${d.mine ? 'own' : ''}`} role={d.refs.length ? 'button' : 'img'} tabIndex={0} aria-label={`${shown(d)} ${s.unit}, ${human(d.date)}.${d.refs.length ? ' Show source' : ''}`} onClick={() => show(d.refs)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(d.refs) } }}>
            <rect x={x(d.date) - 13} y={T - 20} width={26} height={H - T - B + 24} fill="transparent" />
            {[d.value, d.value2].map((v, k) => v && <g key={k}><circle cx={x(d.date)} cy={y(v)} r={5} />{label && <text x={x(d.date)} y={y(v) + (k ? 18 : -10)}>{v}</text>}</g>)}
            {label && <text className="when" x={x(d.date)} y={H - 8}>{human(d.date, false).replace(/^(\d+ \w{3})\w*/, '$1')}</text>}
            <g className="hover"><rect x={Math.min(Math.max(x(d.date) - 62, 0), W - 124)} y={0} width={124} height={22} rx={5} /><text x={Math.min(Math.max(x(d.date), 62), W - 62)} y={15}>{shown(d)}, {human(d.date, false)}</text></g>
          </g>
        )
      })}
    </svg>
  )
}
