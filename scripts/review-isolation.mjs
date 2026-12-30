// Local release rehearsal. Never connects to a database, Auth service or external API.
// Run after building the site and staging the connected edition.
import assert from 'node:assert/strict'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pilotRequest, PilotProblem } from '../apps/worker/pilot.ts'
import { requestWorkspace } from '../apps/worker/db.ts'
import { read } from '../apps/worker/data.ts'
import { inspectPublic, validateNames } from './public-inventory.mjs'

const site = await inspectPublic('dist-site')
const connected = await inspectPublic('.release/connected/public', true)
assert.equal(site.length, 77)
assert.equal(connected.length, 98)
for (const list of [site, connected]) {
  for (const name of [
    '.env.production',
    'MapNow-Sales-Guide.pdf',
    'guide/Answers.csv',
    'docs/research/coterra-mapping/catalogue.json',
    'docs/sales/films/series.json',
    'tour/MapNow-Demo-Planner.pdf',
    'tour/MapNow-Source-Index.csv',
    'tour/extra-film.mp4',
    'tour/editor.wav',
    'story/MapNow-In-Minutes-mix.wav',
    'story/photography/aerial.png',
    'story/private.wav',
    'story/timing.json',
    'story/edit.json',
    'example/WB07_works_D.dxf',
    'story/WB07.gpkg',
    'MapNow-Public-Water-Check.pdf',
    'MapNow-Wattlebend-B.zip',
    'MapNow-Overview-Release.zip',
    'docs/sales/films/backup-overview.py',
    'MapNow-Wattlebend-Release.zip',
    'story/Example-A.zip',
    'map-library.pdf',
    'example/raw.gpkg',
    'pilot-assets/debug.js',
    'pilot-assets/redwood-00000000.jpg',
    'pilot-assets/client-12345678.jpg',
    'assets/index-XyZ00000.js',
  ]) {
    assert.throws(() => validateNames([...list, name], list === connected))
  }
  for (const required of [
    'story/MapNow-In-Minutes.mp4',
    'story/MapNow-In-Minutes.vtt',
    'overview.html',
    'story/MapNow-Wattlebend.vtt',
    'wattlebend.html',
    'example/Wattlebend-B.pdf',
  ]) {
    assert.throws(() =>
      validateNames(
        list.filter((f) => f !== required),
        list === connected,
      ),
    )
  }
  assert.throws(() =>
    validateNames(
      list.filter((f) => f !== 'walkthrough.vtt'),
      list === connected,
    ),
  )
  assert.throws(() =>
    validateNames(
      list.filter((f) => f !== 'tour/MapNow-Environmental-Mapping.vtt'),
      list === connected,
    ),
  )
}
assert.throws(() => validateNames(site, true))
assert.throws(() => validateNames(connected, false))
console.log(
  'Both public inventories passed. Extra files, missing captions and profile swaps were rejected.',
)

function rendezvous(count) {
  let resume
  const barrier = new Promise((resolve) => {
    resume = resolve
  })
  return async () => {
    if (--count === 0) resume()
    await barrier
  }
}
const make = (route, body, broker) =>
  pilotRequest({ route, method: 'POST', body, query: new URLSearchParams() }, broker)
const inspect = () => {
  const bound = requestWorkspace.getStore()
  assert.ok(bound)
  return bound.directory
}
const count = 5
const folders = new Set()
const created = new Map()
async function inside(item, sync) {
  const dir = inspect()
  assert.ok(!folders.has(dir))
  folders.add(dir)
  await sync()
  assert.equal(inspect(), dir)
  assert.deepEqual(readdirSync(join(dir, 'projects')), [item.project])
  const state = JSON.parse(item.state)
  assert.equal(state.id, item.project)
  assert.equal(read(item.project).id, item.project)
  assert.equal(read(item.project).name, state.name)
  return state
}
const barrier = rendezvous(count)
const tasks = Array.from({ length: count }, (_, i) =>
  make('/projects', { caseId: 'MN00', name: 'Fictional ' + i }, async (op, payload) => {
    assert.equal(op, 'create')
    const state = await inside(payload, barrier)
    assert.equal(state.name, 'Fictional ' + i)
    if (i === 2) throw new Error('Simulated storage interruption')
    created.set(payload.project, payload.state)
    return { saved: true }
  }),
)
const results = await Promise.allSettled(tasks)
assert.equal(results.filter((x) => x.status === 'rejected').length, 1)
assert.equal(results[2].reason?.message, 'Simulated storage interruption')
assert.equal(created.size, 4)
for (const folder of folders) assert.ok(!existsSync(folder))
assert.equal(requestWorkspace.getStore(), undefined)

const gate = rendezvous(created.size)
const records = [...created]
await Promise.all(
  records.map(async ([id, state]) => {
    const current = JSON.parse(state)
    const cmd = '/p/' + id + '/archive'
    const broker = async (op, payload) => {
      assert.equal(payload.project, id)
      if (op === 'open') return state
      assert.equal(op, 'save')
      const doc = await inside(payload, gate)
      assert.equal(doc.archived, true)
      assert.equal(doc.version, current.version + 1)
      assert.equal(doc.name, current.name)
      return { saved: true }
    }
    const response = await make(cmd, { version: current.version }, broker)
    assert.equal(response.json.id, id)
    assert.equal(response.json.archived, true)
    await assert.rejects(
      make(cmd, { version: current.version - 1 }, broker),
      (e) => e instanceof PilotProblem && e.status === 409,
    )
  }),
)
assert.equal(folders.size, 9)
for (const folder of folders) assert.ok(!existsSync(folder))
assert.equal(requestWorkspace.getStore(), undefined)
console.log(
  'Five simultaneous creates and four writes isolated. Simulated failure cleaned up. Every stale write was rejected.',
)
