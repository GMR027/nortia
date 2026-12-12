import { copyFileSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const publicRoot = join(webRoot, 'public', 'piper')
const ortRoot = join(publicRoot, 'ort')

function packageDir(name) {
  return dirname(require.resolve(name))
}

mkdirSync(ortRoot, { recursive: true })

const piperRoot = dirname(
  require.resolve('@diffusionstudio/piper-wasm/build/piper_phonemize.js'),
)
for (const file of ['piper_phonemize.data', 'piper_phonemize.wasm']) {
  copyFileSync(join(piperRoot, file), join(publicRoot, file))
}

const ortDist = packageDir('onnxruntime-web')
for (const file of readdirSync(ortDist)) {
  if (!file.endsWith('.wasm')) continue
  copyFileSync(join(ortDist, file), join(ortRoot, file))
}

console.log('Piper WASM assets copiados a apps/web/public/piper')
