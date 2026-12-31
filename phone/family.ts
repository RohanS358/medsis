/** The laptop's real sharing (src/main/family.ts) on this computer, for the phone to find: node phone/family.ts <gradle command...> */
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { addressee, sealUpdate, startSharing } from '../src/main/family.ts'

const code = 'ABCDEFGHJKMNPQRSTVWXYZ2345678923', port = 47655
const record = JSON.parse(readFileSync(new URL('./rules/src/test/resources/golden/maya.record.json', import.meta.url), 'utf8'))
const update = { from: 'Maya', at: '2026-12-29T10:00', shares: { warnings: true, medicines: true, reminders: true, results: true, visits: true, history: true }, episodes: [], notes: [], alerts: [], disagreements: [], medicines: [], allergies: [], doses: null, reminders: [], results: record.series.map((s: any) => ({ label: s.label, unit: s.unit, range: s.range, points: s.points.map((p: any) => ({ date: p.date, value: p.value, value2: p.value2 })), doctorSays: s.doctorSays && { text: s.doctorSays.text, date: s.doctorSays.date } })), upcoming: [], questions: [], history: [] }
const stop = await startSharing({ update: id => id === addressee(code) ? sealUpdate(update, code) : null, reply: () => false }, port)
const [cmd, ...args] = process.argv.slice(2)
const p = spawn(cmd, args, { stdio: 'inherit', env: { ...process.env, MEDSIS_LAPTOP_PORT: String(port), MEDSIS_LAPTOP_CODE: code } })
p.on('exit', n => { stop(); process.exit(n ?? 1) })
