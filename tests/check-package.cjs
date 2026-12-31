/** Runs while packaging: stops the build if anything but the app itself got in, or if the AI or the listening was left out. */
const { listPackage } = require('@electron/asar'), { cpSync, existsSync } = require('node:fs'), { join } = require('node:path')
exports.default = async ({ appOutDir, packager }) => {
  const base = packager.platform.name === 'mac' ? join(appOutDir, `${packager.appInfo.productFilename}.app`, 'Contents', 'Resources') : join(appOutDir, 'resources')
  const extra = listPackage(join(base, 'app.asar'), {}).map(f => f.replaceAll('\\', '/')).filter(f => !/^\/(out|node_modules)(\/|$)|^\/package\.json$/.test(f))
  if (extra.length) throw new Error('These must not be in the installer: ' + extra.slice(0, 5).join(', '))
  const os = packager.platform.buildConfigurationKey, model = join(packager.projectDir, 'resources', 'ai', 'models')
  for (const [path, run] of [[join(base, 'resources', 'ai', os), `npm run ai -- ${os}`], [os === 'win' ? model : join(base, 'resources', 'ai', 'models'), 'npm run ai'], [join(base, 'resources', 'ear', 'encoder.int8.onnx'), 'npm run ear']]) if (!existsSync(path)) throw new Error(`Missing from the installer: ${path}. First run: ${run}`)
  if (os === 'win') cpSync(model, join(packager.projectDir, 'dist', 'ai-model'), { recursive: true })
}
