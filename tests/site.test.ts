import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const page = readFileSync('site/index.html', 'utf8')
test('the web page has every file it names, and an address for each installer', () => {
  const named = [...page.matchAll(/(?:src|href)="((?!https?:|#|data:|\$)[^"$]+)"|url\((lib[^)]+)\)/g)].map(m => m[1] ?? m[2])
  const list = (from: string) => [...page.match(new RegExp(`${from} = \\[([^\\]]+)\\]`))![1].matchAll(/'([^']+)'/g)].map(m => m[1])
  const films = list('FILMS'), shown = [...page.matchAll(/data-film="([^"]+)"/g)].map(m => m[1]).concat('today', 'today-dark')
  for (const f of [...named, 'phone.html', 'click.mp3', ...[...page.matchAll(/medsis\/(install\.\w+)/g)].map(m => m[1]), 'media/nepali.mp4', ...list('ORDER').map(n => `media/paper-${n}.webp`), ...shown.map(n => `media/${n}.${films.includes(n) ? 'mp4' : 'webp'}`)]) assert.ok(existsSync(`site/${f}`), `${f} is missing`)
  for (const end of ['win-x64.exe', 'mac-arm64.dmg', 'mac-x64.dmg', 'linux-x86_64.AppImage', 'linux-amd64.deb', 'android.apk']) assert.ok(page.includes(`'${end}'`), end)
})
