/** Starts the server. `npm run server` bundles this into one file for cPanel. */
import { start } from './index.ts'

const env = (k: string) => { const v = process.env[k]; if (!v) { console.error(`Please set ${k}. See server/README.md.`); process.exit(1) } return v }
start({ databaseUrl: env('DATABASE_URL'), clientId: env('GOOGLE_CLIENT_ID'), clientSecret: env('GOOGLE_CLIENT_SECRET'), port: Number(process.env.PORT ?? 8787) }).then(
  s => { console.log(`Medsis server on port ${s.port}`); for (const x of ['SIGINT', 'SIGTERM'] as const) process.once(x, () => void s.close().then(() => process.exit(0))) },
  e => { console.error('could not start:', e.message); process.exit(1) })
