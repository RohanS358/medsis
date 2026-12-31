/** Runs while packaging: stops the build if anything but the app itself got in, if the AI engine or the listening was left out, or if the model got in: the app fetches that itself, and with it the installer would be too big for one file. */
const { listPackage } = require('@electron/asar'), { existsSync } = require('node:fs'), { join } = require('node:path')
exports.default = async ({ appOutDir, packager }) => {
  const base = packager.platform.name === 'mac' ? join(appOutDir, `${packager.appInfo.productFilename}.app`, 'Contents', 'Resources') : join(appOutDir, 'resources')
  const extra = listPackage(join(base, 'app.asar'), {}).map(f => f.replaceAll('\\', '/')).filter(f => !/^\/(out|node_modules)(\/|$)|^\/package\.json$/.test(f))
  if (extra.length) throw new Error('These must not be in the installer: ' + extra.slice(0, 5).join(', '))
  const os = packager.platform.buildConfigurationKey
  for (const [path, run] of [[join(base, 'resources', 'ai', os), `npm run ai -- ${os} --engine`], [join(base, 'resources', 'ear', 'encoder.int8.onnx'), 'npm run ear']]) if (!existsSync(path)) throw new Error(`Missing from the installer: ${path}. First run: ${run}`)
  if (existsSync(join(base, 'resources', 'ai', 'models'))) throw new Error('The model must not be in the installer')
}
