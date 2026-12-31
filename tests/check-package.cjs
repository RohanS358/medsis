/** Runs while packaging: stops the build if anything but the app itself got in, or if the AI or the listening was left out. */
const { listPackage } = require('@electron/asar'), { createReadStream, createWriteStream, existsSync, mkdirSync, statSync } = require('node:fs'), { join } = require('node:path'), { pipeline } = require('node:stream/promises')
/** The model in two files, which the Windows installer puts together again. */
const MODEL = 'sha256-b709d81508a078a686961de6ca07a953b895d9b286c46e17f00fb267f4f2d297'
async function parts(models, dist) {
  const from = join(models, 'blobs', MODEL), half = Math.ceil(statSync(from).size / 2)
  mkdirSync(dist, { recursive: true })
  for (const n of [0, 1]) await pipeline(createReadStream(from, { start: n * half, end: (n + 1) * half - 1 }), createWriteStream(join(dist, `Medsis-ai-${n + 1}.bin`)))
}
exports.default = async ({ appOutDir, packager }) => {
  const base = packager.platform.name === 'mac' ? join(appOutDir, `${packager.appInfo.productFilename}.app`, 'Contents', 'Resources') : join(appOutDir, 'resources')
  const extra = listPackage(join(base, 'app.asar'), {}).map(f => f.replaceAll('\\', '/')).filter(f => !/^\/(out|node_modules)(\/|$)|^\/package\.json$/.test(f))
  if (extra.length) throw new Error('These must not be in the installer: ' + extra.slice(0, 5).join(', '))
  const os = packager.platform.buildConfigurationKey, model = join(packager.projectDir, 'resources', 'ai', 'models')
  for (const [path, run] of [[join(base, 'resources', 'ai', os), `npm run ai -- ${os}`], [os === 'win' ? model : join(base, 'resources', 'ai', 'models'), 'npm run ai'], [join(base, 'resources', 'ear', 'encoder.int8.onnx'), 'npm run ear']]) if (!existsSync(path)) throw new Error(`Missing from the installer: ${path}. First run: ${run}`)
  if (os === 'win') await parts(model, join(packager.projectDir, 'dist'))
}
