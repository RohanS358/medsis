/**
 * Newer versions of Medsis. The installed app looks on GitHub at the start and every six hours, fetches a newer one quietly, and puts it in
 * when she says so, or when Medsis is closed. Only the version is asked for; nothing about her is sent. Each file is checked against its sum.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import updater from 'electron-updater'

const PAGE = 'https://github.com/RohanS358/medsis/releases/latest'

/** `leaving`: Medsis is about to close for the update. `openUrl`: where it can't be put in by itself. */
export function keepUpdated(leaving: () => void, openUrl: (url: string) => void) {
  const { autoUpdater } = updater, mac = process.platform === 'darwin', kind = join(process.resourcesPath, 'package-type')
  let version = ''
  // macOS puts in only what a company has signed, so there it is a link.
  autoUpdater.autoDownload = !mac
  // A .deb needs the computer's password: not something to be asked while closing.
  autoUpdater.autoInstallOnAppQuit = !mac && !(existsSync(kind) && readFileSync(kind, 'utf8').trim() === 'deb')
  autoUpdater.logger = null
  autoUpdater.on(mac ? 'update-available' : 'update-downloaded', (u: { version: string }) => { version = u.version })
  autoUpdater.on('error', e => console.error('update:', e.message.split('\n')[0])) // no internet, or nothing published: next time
  const look = () => { if (!version) void autoUpdater.checkForUpdates().catch(() => {}) } // said by 'error' above
  setTimeout(look, 20000); setInterval(look, 6 * 3600000)
  return {
    /** The version that waits, or ''. */
    ready: () => version,
    install() {
      if (!version) return
      if (mac) return openUrl(PAGE)
      leaving(); autoUpdater.quitAndInstall(true, true)
    },
  }
}
