import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import vercel from '../vercel.json'

test('Vercel traverses the library, workspace and exercise inputs', () => {
  const rules = new Set(readFileSync('.vercelignore', 'utf8').split(/\r?\n/))
  assert.ok(rules.has('/*'))
  // A trailing slash on a parent exception works in Git but hides its children
  // from the Vercel CLI. Check every parent as well as the individual files.
  for (const file of [
    'api/workspace.mjs',
    'api/enquiries.mjs',
    'apps/worker/pilot-http.ts',
    'scripts/stage-pilot.mjs',
    'scripts/build-vercel.mjs',
    'scripts/public-inventory.mjs',
    'docs/research/coterra-mapping/catalogue.json',
    'docs/research/coterra-mapping/use-cases.json',
    'docs/training/inputs/MN00_S2.gpkg',
    'test-kit/fixtures/catalogue.json',
    'test-kit/fixtures/MN00/MN00.gpkg',
    'packages/training/wattlebend/WB07.gpkg',
  ]) {
    const parts = file.split('/')
    let path = '!'
    for (const part of parts) {
      path += '/' + part
      assert.ok(rules.has(path), path)
    }
    assert.ok(readFileSync(file).length > 0, file)
  }
})

test('Git production serves the invited workspace beside the public site', () => {
  assert.equal(vercel.buildCommand, 'npm run build:vercel')
  assert.equal(vercel.outputDirectory, 'dist-function/public')
  assert.deepEqual(vercel.regions, ['syd1'])
  const routes = vercel.rewrites.filter((r) => r.destination === '/pilot.html').map((r) => r.source)
  assert.deepEqual(routes, [
    '/sign-in',
    '/projects',
    '/projects/:path*',
    '/p/:path*',
    '/settings',
    '/reviews',
    '/enquiries',
    '/training',
  ])
  const workspace = vercel.headers.find((h) => h.source.includes('sign-in'))!
  const matches = new RegExp('^' + workspace.source + '$')
  for (const path of [...routes, '/pilot.html']) assert.ok(matches.test(path.replace(':path*', 'new')))
  for (const path of ['/', '/overview', '/practice', '/watch', '/map-library']) {
    assert.ok(!matches.test(path))
  }
  assert.match(workspace.headers[0].value, /connect-src 'self' https:\/\/[a-z0-9]{20}\.supabase\.co;/)
  assert.match(workspace.headers[0].value, /worker-src 'self' blob:;/)
  const files = vercel.functions['api/workspace.mjs'].includeFiles.slice(1, -1).split(',')
  assert.ok(files.includes('dist-function/api/workspace.mjs') && files.includes('dist-function/fonts/*'))
  for (const file of files.filter((f) => !f.startsWith('dist-function/'))) {
    assert.ok(readFileSync(file).length)
  }
})

test('Missing or shared server keys block production, even with the manual stage override', () => {
  const gate = 'c'.repeat(64)
  const env = {
    VERCEL_ENV: 'production',
    MAPNOW_RUNTIME_PROVISIONED: '1',
    MAPNOW_PILOT: 'enabled',
    MAPNOW_ENQUIRIES: 'enabled',
    SUPABASE_URL: 'https://khqrshlvbdbhxxekwppv.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_offlinecheck',
    MAPNOW_PILOT_KEY: gate,
    MAPNOW_ENQUIRY_KEY: gate,
  }
  const cases: [NodeJS.ProcessEnv, RegExp][] = [
    [{ MAPNOW_PILOT_KEY: '' }, /Missing or invalid workspace key/],
    [{ MAPNOW_ENQUIRY_KEY: '' }, /Missing or invalid enquiry key/],
    [{}, /Use separate workspace and enquiry keys/],
    [{ MAPNOW_ENQUIRIES: '' }, /Production enquiries must be enabled/],
    [{ SUPABASE_URL: 'https://example.invalid' }, /Unexpected Supabase origin/],
    [{ VERCEL_ENV: 'preview' }, /Keep server keys in production only/],
  ]
  for (const [changes, message] of cases) {
    const result = spawnSync(process.execPath, ['scripts/build-vercel.mjs'], {
      env: { ...env, ...changes },
      encoding: 'utf8',
      windowsHide: true,
    })
    assert.equal(result.status, 1)
    assert.match(result.stderr, message)
    assert.ok(!(result.stdout + result.stderr).includes(gate))
  }
})
