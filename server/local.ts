/**
 * Opens Medsis, with the online half beside it when it is set up on this computer: Postgres in Docker, and the server.
 * That needs the file Google gave you, saved as server/google.json. Without it, or without Docker, Medsis opens all the same.
 *   node server/local.ts <command to open the app>     (npm start, npm run dev)
 *   node server/local.ts                               (npm run server:local: only the server)
 */
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { start } from './index.ts'

const app = process.argv.slice(2), file = join(import.meta.dirname, 'google.json')
const docker = (...a: string[]) => execFileSync('docker', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
async function online(): Promise<() => Promise<void>> {
  if (app.length && !process.env.MEDSIS_SERVER && !JSON.parse(readFileSync(join(import.meta.dirname, '../resources/online.json'), 'utf8')).server) throw new Error('online is switched off in resources/online.json')
  if (!existsSync(file)) throw new Error('there is no server/google.json')
  if (await fetch('http://127.0.0.1:8787/health').then(r => r.ok, () => false)) { console.log('The Medsis server is already running.'); return async () => {} }
  const { client_id, client_secret } = JSON.parse(readFileSync(file, 'utf8')).installed
  // Reachable only from this computer, so the password is no secret. The data stays in the volume "medsis-local".
  if (!docker('ps', '-q', '-f', 'name=^medsis-local$')) docker('run', '--rm', '-d', '--name', 'medsis-local', '-p', '127.0.0.1:54330:5432', '-e', 'POSTGRES_PASSWORD=local', '-v', 'medsis-local:/var/lib/postgresql/data', 'postgres:17-alpine')
  for (let i = 0; ; i++) try {
    const s = await start({ databaseUrl: 'postgres://postgres:local@127.0.0.1:54330/postgres', clientId: client_id, clientSecret: client_secret, port: 8787, host: '127.0.0.1' })
    console.log('The Medsis server is ready on this computer. Google sign-in works.')
    return async () => { await s.close(); docker('stop', 'medsis-local') }
  } catch (e) { if (i > 60) throw e; await wait(500) }
}
const stop = await online().catch(e => { console.warn(`Medsis opens without its online half: ${(e as Error).message.split('\n')[0]}`); if (!app.length) process.exit(1); return async () => {} })
let ending = false, child: ChildProcess | null = null
const end = () => { if (!ending) { ending = true; child?.kill(); void stop().finally(() => process.exit(0)) } }
process.on('SIGINT', end); process.on('SIGTERM', end)
if (app.length) child = spawn(app[0], app.slice(1), { stdio: 'inherit', shell: process.platform === 'win32' }).on('exit', end).on('error', end)
