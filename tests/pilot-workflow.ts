import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { pilotRequest, type Broker } from '../apps/worker/pilot'
import { hash } from '../apps/worker/data'
import { unzipSync, strFromU8 } from 'fflate'
import { applyStandard, examples } from '../packages/contracts/standards'
import wb from '../packages/training/wattlebend/checks.json'
import type { Project, Plan, Run } from '../packages/contracts'

export async function exercisePilot(db: Broker) {
  const call = async (path: string, body?: any) => {
    const u = new URL(path, 'https://exercise.invalid')
    const answer = await pilotRequest(
      { route: u.pathname, query: u.searchParams, method: body ? 'POST' : 'GET', body },
      db,
    )
    if ('file' in answer) return answer.file
    return answer.json as any
  }
  await assert.rejects(call('/projects', { caseId: 'CUSTOM' }))
  await assert.rejects(call('/projects', { caseId: 'MN00', layers: {} }))
  let sample: Project = await call('/projects', { caseId: 'MN00', name: 'Redwood Road' })
  let route = '/p/' + sample.id
  const get = (): Promise<Project> => call(route)
  await assert.rejects(call(route + '/upload', { data: 'unsupported' }))
  await assert.rejects(
    call(route + '/plan', {
      version: 1,
      plan: { ...sample.plan, site: { type: 'Polygon', coordinates: [[[1, 1]]] } },
    }),
  )
  assert.equal((await get()).version, 1)
  const calculate = async (revision: string, partial = false, reviewId?: string) => {
    const p = await get()
    const plan: Plan = { ...p.plan, revision, source: 'works_' + revision.toLowerCase() }
    const a = await call(route + '/assess', { plan })
    const request = { version: p.version, plan, id: randomUUID(), allowPartial: partial, reviewId }
    if (partial) await assert.rejects(call(route + '/generate', { ...request, allowPartial: false }))
    const j = await call(route + '/generate', request)
    assert.deepEqual(j, await call(route + '/generate', request))
    assert.deepEqual(await call('/jobs/' + j.id + '?project=' + p.id), j)
    const saved = await get()
    assert.equal(saved.version, p.version + 1)
    const r = saved.runs.at(-1)!
    assert.equal(r.id, j.id)
    assert.equal(r.areas.overlapM2, a.areas.overlapM2)
    assert.equal(r.ready.length, partial ? 4 : 5)
    const archive = Object.keys(r.manifest).find((k) => k.endsWith('.zip'))!
    const f = await call(route + '/file/' + r.id + '/' + archive)
    assert.equal(hash(f.bytes), r.manifest[archive])
    const zip = unzipSync(f.bytes)
    const m = JSON.parse(strFromU8(zip['manifest.json']))
    assert.equal(m.runId, r.id)
    assert.equal(m.projectId, p.id)
    assert.equal(m.overlapM2, r.areas.overlapM2)
    assert.equal(hash((await call(route + '/file/' + r.id + '/maps.pdf')).bytes), r.manifest['maps.pdf'])
    await assert.rejects(call(route + '/file/' + r.id + '/missing.pdf'))
    return r as Run
  }
  const a = await calculate('A')
  assert.equal(a.areas.overlapM2, 10500)
  const b = await calculate('B')
  assert.equal(b.areas.overlapM2, 12900)
  assert.equal(b.changes.previousIntact, true)
  assert.deepEqual(b.changes.redrawn, ['F02', 'F05'])
  const { text } = await call(route + '/text')
  const report = await call(route + '/report', { old: a.id, run: b.id, text })
  assert.equal(report.hits.length, 2)
  const c = await calculate('C', true)
  assert.equal(c.areas.gapM2, 1900)
  assert.equal(c.areas.overlapM2, null)
  await assert.rejects(
    call(route + '/accept', { version: (await get()).version, run: c.id, confirm: true }),
  )
  const asked = await call(route + '/refer', {
    version: (await get()).version,
    run: c.id,
    figure: 'F05',
    message: 'Does S1 cover the eastern edge?',
  })
  const task = asked.tasks.at(-1)
  const returned = await call(route + '/comment', {
    version: asked.version,
    task: task.id,
    return: true,
    message: 'Use the corrected survey and rerun C.',
  })
  const inspected = await call(route + '/trainingSurvey', { version: returned.version })
  await call(route + '/useSurvey', { version: inspected.version, sourceId: inspected.sources.at(-1).id })
  const rechecked = await calculate('C', false, task.id)
  assert.equal(rechecked.plan.surveyRevision, 'S2')
  assert.equal(rechecked.changes.overlapM2, null)
  const final = await get()
  assert.equal(final.runs[2].areas.overlapM2, null)
  assert.equal(final.tasks[0].rerunId, rechecked.id)
  assert.deepEqual(final.accepted, [])
  await assert.rejects(call(route + '/archive', { version: sample.version }))
  assert.equal((await call(route + '/archive', { version: final.version })).archived, true)
  console.log('Invited workflow passed on embedded PostGIS. A, B, C, review and S2.')
  sample = await call('/projects', { caseId: 'WB07' })
  route = '/p/' + sample.id
  assert.equal(sample.layers.lots.length, 118)
  assert.equal(sample.sources[0].hash, wb.sha256)
  await assert.rejects(call(route + '/trainingSurvey', { version: 1 }))
  await assert.rejects(
    call(route + '/plan', {
      version: 1,
      plan: { ...sample.plan, standard: { ...examples[0], company: 'Altered' } },
    }),
  )
  await assert.rejects(call(route + '/upload', { data: 'blocked' }))
  await call(route + '/plan', {
    version: 1,
    plan: { ...sample.plan, ...applyStandard(sample.plan, examples[0]) },
  })
  const w1 = await calculate('A')
  const w2 = await calculate('B')
  assert.deepEqual(w2.changes.redrawn, ['F02', 'F03', 'F05'])
  assert.deepEqual(w2.changes.reused, ['F01', 'F04'])
  assert.equal(w2.origins.F01, w1.origins.F01)
  assert.ok(Math.abs(w2.areas.overlapM2! - wb.plans.B.overlap) < 0.001)
  const draft = await call(route + '/text')
  const results = await call(route + '/report', { old: w1.id, run: w2.id, text: draft.text })
  assert.equal(results.hits.length, 2)
  const w3 = await calculate('C', true)
  assert.equal(w3.areas.overlapM2, null)
  assert.equal(w3.holds.F05, 'HOLD_SURVEY_GAP')
  assert.ok(Math.abs(w3.areas.gapM2! - wb.plans.C.outside) < 0.001)
  console.log('Wattlebend A, B and partial C passed. Custom styles and foreign surveys rejected.')
}
