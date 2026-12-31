/** A real Postgres in a throwaway container, the real server, and a stand-in for Google. Needs Docker. */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { setTimeout as wait } from 'node:timers/promises'
import { start } from '../server/index.ts'

const docker = (...a: string[]) => execFileSync('docker', a, { encoding: 'utf8' }).trim()
export async function cloud() {
  const box = docker('run', '--rm', '-d', '-p', '127.0.0.1:0:5432', '-e', 'POSTGRES_PASSWORD=test', '--tmpfs', '/var/lib/postgresql/data', process.env.MEDSIS_POSTGRES ?? 'postgres:17-alpine')
  /** Google, as far as Medsis can tell. The code says who is signing in. */
  const google = createServer(async (req, res) => {
    let b = ''; for await (const d of req) b += d
    const p = new URLSearchParams(b), [sub, nonce, challenge] = p.get('code')!.split('~')
    if (createHash('sha256').update(p.get('code_verifier')!).digest('base64url') !== challenge || p.get('client_secret') !== 'secret') return void res.writeHead(400).end('{}')
    const claims = { iss: 'https://accounts.google.com', aud: sub === 'forged' ? 'another-app' : 'client', sub, nonce, exp: Date.now() / 1000 + 600, email: `${sub}@example.com`, given_name: sub[0].toUpperCase() + sub.slice(1) }
    res.end(JSON.stringify({ id_token: `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x` }))
  }).listen(0, '127.0.0.1')
  const url = `postgres://postgres:test@${docker('port', box, '5432/tcp').split('\n')[0]}/postgres`
  const up = async (port = 0) => { for (let i = 0; ; i++) try { return await start({ databaseUrl: url, clientId: 'client', clientSecret: 'secret', port, host: '127.0.0.1', googleToken: `http://127.0.0.1:${(google.address() as AddressInfo).port}` }) } catch (e) { if (i > 60) throw e; await wait(300) } }
  return { up, down: () => { google.close(); docker('rm', '-f', box) } }
}
/** What a browser does once someone picked their account on Google's page. */
export const pickAccount = (u: string, who: string) => { const p = new URL(u).searchParams; return fetch(`${p.get('redirect_uri')}/?${new URLSearchParams({ state: p.get('state')!, code: `${who}~${p.get('nonce')}~${p.get('code_challenge')}` })}`) }
