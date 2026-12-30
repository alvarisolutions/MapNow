// Internal training only. Use a fresh, verified Windows Node 24 archive.
import { cp, mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, basename, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
import { spawnSync } from 'node:child_process'

assert.equal(process.platform, 'win32')
assert.equal(process.arch, 'x64')
const artifact = 'node-v24.24.0-win-x64'
const dir = await mkdtemp('tmp/mapnow-win-')
const base = join(dir, 'MapNow')
const app = join(base, 'app')
const add = (source, name = source) =>
  cp(source, join(app, name), {
    recursive: true,
    filter: (f) => !f.endsWith('.map') && !f.endsWith('.d.ts'),
  })
const out = 'output/launch'
await mkdir(out, { recursive: true })
await mkdir(app, { recursive: true })
const archive = await readFile('tmp/' + artifact + '.zip')
assert.equal(
  createHash('sha256').update(archive).digest('hex'),
  '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc',
)
const files = unzipSync(archive, {
  filter: (item) => ['node.exe', 'LICENSE'].some((f) => item.name === artifact + '/' + f),
})
for (const name of ['node.exe', 'LICENSE'])
  await writeFile(join(app, name), files[artifact + '/' + name])
const env = await build({
  entryPoints: ['apps/worker/server.ts'],
  outfile: join(app, 'server.mjs'),
  bundle: true,
  platform: 'node',
  target: 'node24',
  treeShaking: true,
  format: 'esm',
  metafile: true,
  external: ['vite', '@electric-sql/*', '@resvg/resvg-js', 'pg-native'],
  banner: {
    js: "import {createRequire as mapNowCreateRequire} from 'node:module';import {fileURLToPath as mapNowFileUrlToPath} from 'node:url';import {dirname as mapNowParentDirectory} from 'node:path';const require=mapNowCreateRequire(import.meta.url);const __filename=mapNowFileUrlToPath(import.meta.url);const __dirname=mapNowParentDirectory(__filename);",
  },
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'warning',
})
for (const path of [
  '@resvg/resvg-js',
  '@resvg/resvg-js-win32-x64-msvc',
  '@electric-sql/pglite',
  '@electric-sql/pglite-postgis',
])
  await add('node_modules/' + path)
for (const file of [
  'apps/worker/spatial.sql',
  'packages/brand/print',
  'packages/training/wattlebend',
  'dist',
  'test-kit/fixtures',
  'output/pdf/MapNow-Training-Guide.pdf',
])
  await add(file)
for (const name of [
  'walkthrough.mp4',
  'walkthrough.webp',
  'walkthrough.vtt',
  'transcript.txt',
  'Inter-LICENSE.txt',
])
  await add('apps/site/public/' + name)
await add('scripts/windows-launcher.mjs', 'start.mjs')
await add('docs/training/inputs', '../Corrected survey exercise')
await add('docs/training/wattlebend.md', '../Wattlebend exercise/Read me.txt')
await add('packages/training/wattlebend/WB07_works_D.dxf', '../Wattlebend exercise/WB07_works_D.dxf')
await add('apps/site/public/example/Wattlebend-B.pdf', '../Wattlebend exercise/Wattlebend-B.pdf')
const modules = new Set()
for (const f of Object.keys(env.metafile.inputs)) {
  if (!f.includes('node_modules')) continue
  const prefix = f.slice(0, f.lastIndexOf('node_modules/') + 'node_modules/'.length)
  const child = f.slice(prefix.length)
  modules.add(
    prefix +
      child
        .split('/')
        .slice(0, child.startsWith('@') ? 2 : 1)
        .join('/'),
  )
}
for (const s of [
  '@fontsource-variable/inter',
  'react',
  'react-dom',
  'lucide-react',
  'maplibre-gl',
  '@supabase/supabase-js',
  '@resvg/resvg-js',
  '@resvg/resvg-js-win32-x64-msvc',
  '@electric-sql/pglite',
  '@electric-sql/pglite-postgis',
])
  modules.add('node_modules/' + s)
const notes = []
for (const mod of [...modules].sort()) {
  if (!existsSync(mod + '/package.json')) continue
  const m = JSON.parse(await readFile(mod + '/package.json', 'utf8'))
  notes.push(m.name + ' ' + m.version + ' · ' + (m.license || 'See project notice'))
  for (const name of (await readdir(mod)).filter((n) =>
    /^(license|notice|licence|copying)(\.|$)/i.test(n),
  )) {
    const t = await readFile(join(mod, name), 'utf8').catch(() => '')
    if (t) notes.push(t)
  }
}
await writeFile(join(app, 'Third-party notices.txt'), notes.join('\n\n'))
await writeFile(
  join(base, 'Start MapNow.cmd'),
  [
    '@echo off',
    'setlocal',
    'cd /d "%~dp0app"',
    '"node.exe" "start.mjs"',
    'if errorlevel 1 pause',
    'endlocal',
    '',
  ].join('\r\n'),
)
await writeFile(
  join(base, 'Read me first.txt'),
  (await readFile('docs/launch/windows.txt', 'utf8')).replace(/\r?\n/g, '\r\n'),
)
const result = spawnSync(join(app, 'node.exe'), [join(app, 'start.mjs'), '--smoke'], {
  stdio: 'inherit',
  windowsHide: true,
})
if (result.status !== 0) throw Error('Training package failed its launch check.')
const zip = resolve(out, 'MapNow-Windows-Training.zip')
const tar = spawnSync('tar.exe', ['-a', '-cf', zip, '-C', dir, basename(base)], {
  stdio: 'inherit',
  windowsHide: true,
})
assert.equal(tar.status, 0)
console.log('Internal training package', zip, 'checked staging copy', dir)
