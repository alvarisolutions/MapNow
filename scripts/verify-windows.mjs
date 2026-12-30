// Run from the repository. Extract the actual ZIP to a separate temporary
// directory so no installed development modules can satisfy missing imports.
import { execFileSync, spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { basename, dirname, resolve, join, sep, relative } from 'node:path'
import { readFile, realpath, mkdtemp, rm, access, cp, readdir, writeFile } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'fflate'
import { PDFDocument } from 'pdf-lib'
assert.equal(process.platform, 'win32')
const root = await realpath(tmpdir())
const unpacked = await mkdtemp(join(root, 'mapnow-exercise-'))
const archive = resolve('output/launch/MapNow-Windows-Training.zip')
const contents = execFileSync('tar.exe', ['-tf', archive], { encoding: 'utf8', windowsHide: true })
  .trim()
  .split(/\r?\n/)
  .map((s) => s.replaceAll('\\', '/'))
assert.ok(
  contents.every((p) => p.startsWith('MapNow/') && !p.split('/').includes('..') && !p.includes(':')),
)
assert.ok(!contents.some((f) => /\.env|\.vercel|sales-guide|Facilitator|\.sqlite$|\.pem$/i.test(f)))
execFileSync('tar.exe', ['-xf', archive, '-C', unpacked], { windowsHide: true })
const program = join(unpacked, 'MapNow', 'app')
const hash = (data) => createHash('sha256').update(data).digest('hex')
assert.equal(
  hash(await readFile(join(program, 'dist', 'index.html'))),
  hash(await readFile('dist/index.html')),
)
for (const file of [
  'Start MapNow.cmd',
  'app/Third-party notices.txt',
  'app/LICENSE',
  'Corrected survey exercise/MN00_S2.gpkg',
  'Wattlebend exercise/Read me.txt',
  'Wattlebend exercise/WB07_works_D.dxf',
  'Wattlebend exercise/Wattlebend-B.pdf',
])
  await access(join(unpacked, 'MapNow', file))
const origin = 'http://127.0.0.1:5391'
const limits = Date.now() + 1800000
// Never carry a keep-alive connection across worker restarts. The renderer
// can also hold the event loop past the idle connection timeout. Only repeat
// an interrupted read when the same child is still running.
async function fromLocal(url, options = {}) {
  assert.equal(new URL(url).origin, origin)
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetch(url, {
        redirect: 'error',
        signal: AbortSignal.timeout(600000),
        ...options,
        headers: { ...options.headers, connection: 'close' },
      })
    } catch (error) {
      if (
        options.method === 'POST' ||
        attempt >= 2 ||
        child?.exitCode !== null ||
        !['ECONNRESET', 'UND_ERR_SOCKET'].includes(error.cause?.code)
      )
        throw error
      console.log('Reopening the loopback connection for an interrupted read.')
      await delay(1000)
    }
  }
}
const call = async (endpoint, body) => {
  const r = await fromLocal(origin + '/api' + endpoint, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-MapNow': 'local' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(600000),
  })
  assert.equal(r.status, 200, endpoint)
  return r.json()
}

let child, closed
async function stop() {
  if (!child) return
  if (child.exitCode === null) child.kill()
  await closed
  child = undefined
}
async function boot(home) {
  child = spawn(join(program, 'node.exe'), ['server.mjs', '--production'], {
    cwd: program,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PORT: '5391',
      MAPNOW_HOME: home,
      MAPNOW_DATABASE_URL: '',
      NODE_ENV: 'production',
      NODE_PATH: '',
      NODE_OPTIONS: '',
      MAPNOW_PILOT_FONTS: '',
    },
  })
  closed = once(child, 'close')
  child.stderr.on('data', (s) => {
    if (!String(s).includes('ExperimentalWarning')) console.error(String(s).slice(0, 270))
  })
  let ready = false
  child.stdout.on('data', (s) => {
    if (String(s).includes(origin)) ready = true
  })
  while (!ready) {
    assert.equal(child.exitCode, null, 'Bundled process did not start')
    assert.ok(Date.now() < limits, 'Engine startup timeout')
    await delay(700)
  }
}
const fresh = join(unpacked, 'work')
const restored = join(unpacked, 'restored')
try {
  await boot(fresh)
  console.log('Ready outside the project directory. Checking the five-sheet export.')
  const p = (await call('/projects')).projects.find((p) => p.caseId === 'MN00')
  assert.ok(p)
  const base = '/p/' + p.id
  const id = randomUUID()
  const job = await call(base + '/generate', {
    version: p.version,
    plan: p.plan,
    id,
    allowPartial: false,
  })
  assert.equal(job.id, id)
  while (Date.now() < limits) {
    await delay(850)
    const entry = await call('/jobs/' + id)
    assert.notEqual(entry.status, 'Failed', entry.message)
    if (entry.status === 'Ready') break
  }
  const run = (await call(base)).runs.find((r) => r.id === id)
  assert.equal(run.areas.overlapM2, 10500)
  assert.equal(run.ready.length, 5)
  const zipName = Object.keys(run.manifest).find((k) => k.endsWith('.zip'))
  const download = await fromLocal(origin + '/api' + base + '/file/' + id + '/' + zipName)
  assert.equal(download.status, 200)
  const bytes = new Uint8Array(await download.arrayBuffer())
  assert.equal(hash(bytes), run.manifest[zipName])
  const files = unzipSync(bytes)
  const manifest = JSON.parse(strFromU8(files['manifest.json']))
  assert.equal(manifest.projectId, p.id)
  assert.equal(manifest.runId, id)
  assert.equal(manifest.overlapM2, 10500)
  assert.equal(manifest.profile, 'vector-draft-v3')
  assert.equal(manifest.print.dpi, 300)
  assert.equal(manifest.print.geometry, 'PDF vector')
  assert.equal(manifest.illustration.usedForAnalysis, false)
  const pngs = Object.keys(files).filter((key) => key.endsWith('.png'))
  assert.equal(pngs.length, 5)
  for (const name of pngs) {
    const png = Buffer.from(files[name])
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [4961, 3508])
    const pos = png.indexOf('pHYs')
    assert.ok(pos > 0)
    assert.equal(png.readUInt32BE(pos + 4), 11811)
    assert.equal(png.readUInt32BE(pos + 8), 11811)
  }
  const doc = await PDFDocument.load(files['maps.pdf'])
  assert.equal(doc.getPageCount(), 5)
  for (const page of doc.getPages()) {
    assert.equal(Math.round((page.getWidth() * 25.4) / 72), 420)
    assert.equal(Math.round((page.getHeight() * 25.4) / 72), 297)
  }
  console.log(
    'Passed with packaged Node 24, isolated PostGIS, matched file hashes, 10,500 m2 and five A3 pages.',
  )

  // A second drawing verifies the desktop-only source and a multi-parcel
  // export outside the development tree. The expected geometry is pinned.
  const fixture = JSON.parse(await readFile('packages/training/wattlebend/checks.json', 'utf8'))
  const wattle = await call('/projects', { caseId: 'WB07', name: 'Wattlebend' })
  const route = '/p/' + wattle.id
  assert.equal(wattle.layers.lots.length, 118)
  assert.equal(wattle.layers.parcels.length, 4)
  const drawing = await fromLocal(origin + '/api' + route + '/trainingDrawing')
  assert.equal(drawing.status, 200)
  assert.equal(hash(new Uint8Array(await drawing.arrayBuffer())), fixture.drawing.sha256)
  assert.equal(
    hash(await readFile(join(unpacked, 'MapNow', 'Wattlebend exercise', fixture.drawing.file))),
    fixture.drawing.sha256,
  )
  const parkId = randomUUID()
  // Merely changing the revision label must not reissue drawing A as B.
  const stale = await fromLocal(origin + '/api' + route + '/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-MapNow': 'local' },
    body: JSON.stringify({
      version: wattle.version,
      plan: { ...wattle.plan, revision: 'B', waterWorks: true },
      id: randomUUID(),
      allowPartial: false,
    }),
  })
  assert.equal(stale.status, 400)
  const park = await call(route + '/generate', {
    version: wattle.version,
    plan: { ...wattle.plan, revision: 'B', source: 'works_b', waterWorks: true },
    id: parkId,
    allowPartial: false,
  })
  assert.equal(park.id, parkId)
  while (Date.now() < limits) {
    await delay(850)
    const entry = await call('/jobs/' + parkId)
    assert.notEqual(entry.status, 'Failed', entry.message)
    if (entry.status === 'Ready') break
  }
  const parkRun = (await call(route)).runs.find((r) => r.id === parkId)
  assert.equal(parkRun.ready.length, 5)
  assert.ok(Math.abs(parkRun.areas.overlapM2 - fixture.plans.B.overlap) < 0.001)
  const parkUrl = origin + '/api' + route + '/file/' + parkId + '/maps.pdf'
  const proof = await fromLocal(parkUrl)
  assert.equal(proof.status, 200)
  const sheets = new Uint8Array(await proof.arrayBuffer())
  assert.equal(hash(sheets), parkRun.manifest['maps.pdf'])
  assert.equal((await PDFDocument.load(sheets)).getPageCount(), 5)
  console.log(
    'Wattlebend sources, 118 original lots, registered DXF bytes and five design B maps passed.',
  )
  // Stop the single writer before taking a snapshot of this new test workspace.
  // Keep the original, the backup and the restored workspace disjoint.
  await stop()
  const snapshot = join(unpacked, 'snapshot')
  await cp(fresh, snapshot, { recursive: true, errorOnExist: true, force: false })
  await cp(snapshot, restored, { recursive: true, errorOnExist: true, force: false })
  const inventory = async (dir) => {
    const entries = await readdir(dir, { recursive: true, withFileTypes: true })
    const records = {}
    for (const item of entries) {
      if (item.isDirectory()) continue
      assert.ok(item.isFile() && !item.isSymbolicLink())
      const full = join(item.parentPath, item.name)
      records[relative(dir, full)] = hash(await readFile(full))
    }
    return records
  }
  const before = await inventory(fresh)
  assert.deepEqual(await inventory(snapshot), before)
  assert.deepEqual(await inventory(restored), before)
  await boot(restored)
  const record = await call(base)
  assert.equal(record.id, p.id)
  assert.deepEqual(record.runs.find((t) => t.id === id).manifest, run.manifest)
  assert.equal((await call('/jobs/' + id)).status, 'Ready')
  assert.equal(
    hash(new Uint8Array(await (await fromLocal(parkUrl)).arrayBuffer())),
    parkRun.manifest['maps.pdf'],
  )
  const rootUrl = origin + '/api' + base + '/file/' + id + '/'
  for (const [key, digest] of Object.entries(run.manifest)) {
    const res = await fromLocal(rootUrl + encodeURIComponent(key))
    assert.equal(res.status, 200, key)
    assert.equal(hash(new Uint8Array(await res.arrayBuffer())), digest, key)
  }
  // A deliberately damaged copy must be rejected by the restored app.
  const target = join(restored, 'projects', p.id, id, 'maps.pdf')
  assert.ok((await realpath(target)).startsWith(restored + sep))
  const original = await readFile(target)
  assert.equal(hash(original), run.manifest['maps.pdf'])
  await writeFile(target, original.subarray(0, 128))
  const mismatch = await fromLocal(rootUrl + 'maps.pdf')
  assert.equal(mismatch.status, 400)
  assert.match((await mismatch.json()).message, /Checksum mismatch/)
  await writeFile(target, original)
  assert.equal(
    hash(await (await fromLocal(rootUrl + 'maps.pdf')).arrayBuffer().then((b) => new Uint8Array(b))),
    run.manifest['maps.pdf'],
  )
  await stop()
  assert.deepEqual(await inventory(snapshot), before)
  assert.deepEqual(await inventory(fresh), before)
  console.log(
    'Reopened the saved job from an isolated restored copy.',
    Object.keys(before).length,
    'files reconciled. Damaged PDF denied and recovery verified.',
  )
} finally {
  await stop()
  const check = await realpath(unpacked)
  if (
    check === unpacked &&
    dirname(check) === root &&
    /^mapnow-exercise-[A-Za-z0-9]{6}$/.test(basename(check)) &&
    !check.startsWith(resolve('.') + sep)
  ) {
    await rm(check, { recursive: true, force: true, maxRetries: 4, retryDelay: 500 })
  }
}
