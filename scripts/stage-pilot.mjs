// Build a self-contained Vercel project for an invited synthetic exercise.
// --check uses fictional settings and the smoke directory. It never deploys.
import { inspectPublic } from './public-inventory.mjs'
import { mkdir, mkdtemp, readFile, writeFile, cp, readdir, stat } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import assert from 'node:assert/strict'

// --vercel writes only to the ignored build directory. It may never use the
// offline smoke settings or skip key validation through MAPNOW_RUNTIME_PROVISIONED.
const vercel = process.argv.includes('--vercel')
const checking = process.argv.includes('--check')
if (vercel) {
  assert.ok(!checking && process.env.VERCEL_ENV === 'production', 'Unknown deployment target')
  assert.ok(process.env.MAPNOW_ENQUIRIES === 'enabled', 'Production enquiries must be enabled')
} else await mkdir('.release', { recursive: true })
const dest = vercel
  ? 'dist-function'
  : checking
    ? await mkdtemp('.release/smoke-')
    : '.release/connected'
const source = process.env
const config = JSON.parse(await readFile('vercel.json', 'utf8'))
const workspace = config.headers.find((rule) => rule.source.includes('sign-in'))
const policy = workspace.headers.find((h) => h.key === 'Content-Security-Policy').value
const authProject = policy.match(/connect-src 'self' https:\/\/([a-z0-9]{20})\.supabase\.co;/)?.[1]
const project = checking ? 'x'.repeat(20) : vercel ? authProject : source.MAPNOW_PROJECT_REF
const url = checking ? 'https://' + project + '.supabase.co' : source.SUPABASE_URL
const key = checking ? 'sb_publishable_offlinecheck' : source.SUPABASE_PUBLISHABLE_KEY
const pilotKey = checking ? 'a'.repeat(64) : source.MAPNOW_PILOT_KEY
// Production secrets stay in Vercel. A stage may be built with public values
// once the operator verifies the server-only names in the linked project.
const configured = !vercel && !checking && source.MAPNOW_RUNTIME_PROVISIONED === '1'
assert.ok(/^[a-z0-9]{20}$/.test(project || ''), 'A project-specific Auth policy is required')
// Never echo a misconfigured key in hosted assertion output.
assert.ok(url === 'https://' + project + '.supabase.co', 'Unexpected Supabase origin')
assert.ok(/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key || ''), 'Missing or invalid publishable key')
if (!configured || pilotKey)
  assert.ok(/^[0-9a-f]{64}$/.test(pilotKey || ''), 'Missing or invalid workspace key')
assert.ok(checking || source.MAPNOW_PILOT === 'enabled', 'Production workspace must be enabled')
const profile = {
  ...source,
  MAPNOW_CONNECTED_STAGE: '1',
  MAPNOW_PILOT: 'enabled',
  SUPABASE_URL: url,
  SUPABASE_PUBLISHABLE_KEY: key,
  MAPNOW_PILOT_KEY: pilotKey,
}
if (checking) delete profile.MAPNOW_ENQUIRIES
if (profile.MAPNOW_ENQUIRIES === 'enabled') {
  if (!configured || profile.MAPNOW_ENQUIRY_KEY) {
    assert.ok(/^[0-9a-f]{64}$/.test(profile.MAPNOW_ENQUIRY_KEY || ''), 'Missing or invalid enquiry key')
    assert.ok(profile.MAPNOW_ENQUIRY_KEY !== pilotKey, 'Use separate workspace and enquiry keys')
  }
}
async function ensurePrivate(directory) {
  await mkdir(directory, { recursive: true })
  const paths = await readdir(directory)
  // New folder per build. A deployment can never accidentally reuse older private artifacts.
  assert.ok(
    paths.length === 0 || paths.every((n) => ['.gitignore', '.env.local', '.vercel'].includes(n)),
    'Choose a fresh stage. Review and move the previous generated stage aside before rebuilding.',
  )
}
if (!vercel) await ensurePrivate(dest)
const vite = resolve('node_modules/vite/bin/vite.js')
const run = (args, env) =>
  execFileSync(process.execPath, [vite, ...args], { env, stdio: 'inherit', windowsHide: true })
run(['build', '--config', 'apps/site/vite.config.ts', '--outDir', resolve(dest, 'public')], profile)
run(['build'], {
  ...profile,
  VITE_MAPNOW_PILOT: 'enabled',
  VITE_PILOT_URL: url,
  VITE_PILOT_PUBLIC_KEY: key,
})
await cp('dist-pilot/pilot-assets', dest + '/public/pilot-assets', { recursive: true })
await cp('dist-pilot/index.html', dest + '/public/pilot.html')
const paths = [
  'packages/training/wattlebend/WB07.gpkg',
  'packages/training/wattlebend/extract.txt',
  'test-kit/fixtures/MN00/MN00.gpkg',
  'test-kit/fixtures/MN00/extract.txt',
  'docs/training/inputs/MN00_S2.gpkg',
]
for (const name of paths) await cp(name, dest + '/' + name)
for (const name of ['R.ttf', 'B.ttf', 'redwood.jpg', 'coast.jpg', 'reserve.jpg', 'wattlebend.jpg'])
  await cp('packages/brand/print/' + name, dest + '/fonts/' + name)
await cp('apps/site/public/Inter-LICENSE.txt', dest + '/fonts/LICENSE.txt')
await mkdir(dest + '/api', { recursive: true })
const func = await build({
  entryPoints: ['apps/worker/pilot-http.ts'],
  outfile: dest + '/api/workspace.mjs',
  platform: 'node',
  target: 'node24',
  bundle: true,
  metafile: true,
  format: 'esm',
  packages: 'external',
  define: { 'process.env.MAPNOW_PILOT_FONTS': JSON.stringify(vercel ? 'dist-function/fonts' : 'fonts') },
  logLevel: 'warning',
})
if (profile.MAPNOW_ENQUIRIES === 'enabled') await cp('api/enquiries.mjs', dest + '/api/enquiries.mjs')
const pkg = JSON.parse(await readFile('package.json', 'utf8'))
const needed = new Set(
  Object.values(func.metafile.outputs).flatMap((item) =>
    item.imports
      .filter((i) => i.external)
      .map((i) =>
        i.path
          .split('/')
          .slice(0, i.path.startsWith('@') ? 2 : 1)
          .join('/'),
      ),
  ),
)
const deps = Object.fromEntries(Object.entries(pkg.dependencies).filter(([key]) => needed.has(key)))
assert.ok(deps['@resvg/resvg-js'] && deps.zod && deps.fflate)
await writeFile(
  dest + '/package.json',
  JSON.stringify(
    {
      name: 'mapnow-pilot',
      private: true,
      type: 'module',
      engines: { node: '24.x' },
      dependencies: deps,
    },
    null,
    2,
  ),
)
// A manual stage has its own project root. The Git stage keeps the exact
// configuration Vercel uses so the production audit checks the right policy.
if (!vercel) {
  const csp = config.headers[0].headers.find((h) => h.key === 'Content-Security-Policy')
  csp.value = policy.replace(/https:\/\/[a-z0-9]{20}\.supabase\.co/, url)
  config.headers = config.headers.filter((rule) => rule !== workspace)
  Object.assign(config, {
    framework: null,
    buildCommand: null,
    installCommand: 'npm install --omit=dev',
    outputDirectory: 'public',
    functions: {
      'api/workspace.mjs': {
        includeFiles:
          '{packages/training/wattlebend/*,test-kit/fixtures/MN00/*,docs/training/inputs/*,fonts/*}',
        maxDuration: 90,
      },
    },
  })
}
await writeFile(dest + '/vercel.json', JSON.stringify(config, null, 2))
await writeFile(dest + '/.vercelignore', checking ? '**/*\n' : '.env*\n.gitignore\n')
for (const file of await inspectPublic(dest + '/public', true)) {
  if (/\.(html|js|xml|css|txt|vtt)$/.test(file)) {
    const text = await readFile(dest + '/public/' + file, 'utf8')
    assert.ok(
      !(pilotKey && text.includes(pilotKey)) &&
        !(profile.MAPNOW_ENQUIRY_KEY && text.includes(profile.MAPNOW_ENQUIRY_KEY)),
      'Private configuration leaked into asset',
    )
    // Supabase JS checks startsWith("sb_secret_") when identifying key types.
    // Reject an actual key or restricted content without printing the matched asset.
    assert.ok(
      !/coterra|sb_secret_[A-Za-z0-9_-]+|alvarisolutions|Consultant-Exercise|pilot_access|MAPNOW_(ENQUIRY|PILOT)_KEY/i.test(
        text,
      ),
      'Unapproved content in ' + file,
    )
  }
}
const stageSize = (await stat(dest + '/api/workspace.mjs')).size
const file = await readFile(dest + '/public/index.html', 'utf8')
assert.ok(file.includes('href="/sign-in"'))
assert.equal(file.includes('id="enquiry"'), profile.MAPNOW_ENQUIRIES === 'enabled')
console.log('Built', dest, stageSize, 'server bytes', Object.keys(deps).length, 'runtime dependencies')
