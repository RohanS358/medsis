/** One person per laptop. After "Delete everything of mine" Medsis starts fresh, ready for the next person. */
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { createBackend, type Setup } from './backend.ts'

export async function createHub(o: Setup) {
  mkdirSync(o.dataDir, { recursive: true, mode: 0o700 })
  let b = await createBackend(o)
  const someone = () => b.account.state().state !== 'new'

  async function call(name: string, args: unknown[]): Promise<unknown> {
    if (name === 'account') return { ...b.account.state(), id: 'first' } // the id under which this window keeps her look and lock settings
    if (name === 'deleteAccount') {
      if (!b.account.isOpen()) throw new Error('Please sign in')
      await b.account.check(String(args[0]))
      if (b.account.cloud()?.token) await b.call('unlinkGoogle', []) // her online copy stays, for her other laptops
      b.close()
      for (const f of ['account.json', 'medsis.sealed', 'medsis.sealed.old', 'medsis.sealed.new', 'medsis.db', 'medsis.db-wal', 'medsis.db-shm', 'papers']) rmSync(join(o.dataDir, f), { recursive: true, force: true })
      b = await createBackend(o)
      return
    }
    return b.call(name, args)
  }
  return { call, tick: () => { if (someone()) b.tick() }, stayAwake: () => someone() && b.stayAwake(), close: () => b.close() }
}
