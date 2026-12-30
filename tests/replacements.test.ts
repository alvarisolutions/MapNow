import { before, after, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { type Project, type Source, hectares } from '../packages/contracts'
import { init, close } from '../apps/worker/db'
import { create, hash, inspect, inspectPackage, pathFor, read, report, save } from '../apps/worker/data'
import { assess, generate, intact, refer, returnedReview, useSource } from '../apps/worker/service'

import wb from '../packages/training/wattlebend/checks.json'
import {
  applyStandard,
  examples,
  isExample,
  standardSchema,
  figureNumber,
} from '../packages/contracts/standards'

before(init)
after(close)
const files = 'docs/consultant-trial/Consultant/Inputs/'
const s2 = 'docs/training/inputs/MN00_S2.gpkg'

async function upload(p: Project, path: string, name = path.split('/').at(-1)!, sql?: string) {
  const id = randomUUID()
  const file = pathFor(p.id) + '/' + id
  writeFileSync(file, readFileSync(path))
  if (sql) {
    const db = new DatabaseSync(file)
    try {
      // The copied file's R-tree triggers require a GDAL-enabled SQLite. The
      // negative cases only edit attributes, never geometry or spatial indexes.
      const triggers = db
        .prepare("select name from sqlite_schema where type='trigger' and name like 'rtree_works_d_%'")
        .all()
      for (const { name } of triggers)
        db.exec('DROP TRIGGER "' + String(name).replaceAll('"', '""') + '"')
      db.exec(sql)
    } finally {
      db.close()
    }
  }
  const source: Source = {
    id,
    name,
    info: await inspect(file, name),
    hash: hash(readFileSync(file)),
    date: new Date().toISOString(),
  }
  await inspectPackage(p, source)
  p.sources.push(source)
  save(p, 'Inspected synthetic test input')
  return source
}

test('replacement layers retain the verified survey and distinguish a small gap, zero and an unrequested result', async () => {
  let p = create('MN00', {}, true)
  const a = await generate(p, p.plan)
  for (const revision of ['D', 'E', 'F']) {
    const previous = p.plan
    const s = await upload(p, files + 'works_' + revision + '.gpkg')
    assert.equal(s.info.replacement.revision, revision)
    assert.equal(s.info.replacement.units, 'metres')
    assert.equal(s.info.replacement.sourceDate.slice(0, 10), '2026-12-26')
    assert.equal(p.plan, previous)
    p = await useSource(p, s.id, false)
    assert.equal(p.plan.revision, revision)
    assert.equal(p.plan.source, 'works_' + revision.toLowerCase())
    const result = await assess(p, p.plan, a)
    if (revision === 'D') {
      assert.equal(result.areas.overlapM2, 11700)
      assert.equal(result.changes.addedM2, 1500)
      assert.equal(result.changes.removedM2, 1500)
      assert.equal(result.changes.overlapM2, 1200)
      assert.deepEqual(result.areas.classes, { good: 5700, degraded: 6000 })
    } else if (revision === 'E') {
      assert.ok(Math.abs(result.areas.gapM2! - 1) < 0.01)
      assert.equal(hectares(result.areas.gapM2), '1 m²')
      assert.equal(result.status, 'withheld')
      assert.equal(result.holds.F05, 'HOLD_SURVEY_GAP')
      assert.equal(result.areas.overlapM2, null)
      assert.equal(result.areas.classes, null)
      assert.equal(result.shapes.overlap, null)
      assert.equal(result.changes.overlapM2, null)
    } else {
      assert.equal(result.areas.worksM2, 10000)
      assert.equal(result.areas.gapM2, 0)
      assert.equal(result.areas.overlapM2, 0)
      assert.equal(result.status, 'verified_zero')
      const skipped = await assess(p, { ...p.plan, figures: ['F01', 'F02', 'F03', 'F04'] }, a)
      assert.equal(skipped.status, 'not_requested')
      assert.equal(skipped.areas.overlapM2, null)
      assert.equal(skipped.areas.classes, null)
      assert.equal(skipped.changes.overlapM2, null)
      p.layers.vegetation.pop()
      const damaged = await assess(p, p.plan, a)
      assert.equal(damaged.status, 'withheld')
      assert.equal(damaged.holds.F05, 'HOLD_SURVEY')
    }
  }
  assert.equal(a.plan.revision, 'A')
  assert.ok(intact(p, a))
})

test('an unfamiliar package cannot replace a revision, bypass confirmation or self-certify a survey', async () => {
  const p = create('CUSTOM', {}, true)
  const d = files + 'works_D.gpkg'
  await upload(p, files + 'MN00.gpkg')
  assert.equal((await upload(p, d)).info.reason, 'HOLD_SURVEY')
  p.plan.basis = 'Confirmed MN00 test site'
  assert.equal((await upload(p, d, 'works_E.gpkg')).info.reason, 'HOLD_REVISION')
  assert.equal(
    (await upload(p, d, 'D.gpkg', "UPDATE works_d SET revision='X'")).info.reason,
    'HOLD_REVISION',
  )
  assert.equal(
    (await upload(p, d, 'D.gpkg', "UPDATE works_d SET case_id='XX'")).info.reason,
    'HOLD_REVIEW',
  )
  assert.equal(
    (await upload(p, d, 'D.gpkg', "UPDATE gpkg_spatial_ref_sys SET definition='unknown'")).info.reason,
    'HOLD_CRS',
  )
  const altered = await upload(p, s2, 'S2.gpkg', 'UPDATE vegetation SET is_native=0')
  assert.equal(altered.info.correctedSurvey, undefined)
  await assert.rejects(useSource(p, altered.id, true))
  await assert.rejects(assess(p, { ...p.plan, surveyRevision: 'S2' }))
  const s = await upload(p, d)
  const duplicate = await upload(p, d)
  assert.equal(duplicate.info.reason, 'HOLD_REVISION')
  await assert.rejects(useSource(p, duplicate.id, false))
  await assert.rejects(assess(p, { ...p.plan, source: 'works_d', revision: 'D' }))
  const selected = await useSource(p, s.id, false)
  await assert.rejects(assess(selected, { ...selected.plan, revision: 'A' }))
  writeFileSync(pathFor(p.id) + '/' + s.id, 'changed')
  await assert.rejects(assess(selected, selected.plan))
})

test('a returned review binds the corrected survey to a new run and preserves prior evidence', async () => {
  let p = create('MN00', {}, true)
  const a = await generate(p, p.plan)
  const b = await generate(p, { ...p.plan, source: 'works_b', revision: 'B' })
  assert.equal(b.changes.overlapM2, 2400)
  const title = await generate(p, { ...p.plan, layouts: { F01: { title: 'New location title' } } })
  assert.equal(title.changes.measurementsRecomputed, false)
  assert.equal(title.changes.overlapM2, 0)
  assert.equal(title.changes.addedM2, 0)
  assert.equal(title.changes.removedM2, 0)
  assert.equal(title.shapes.added, null)
  assert.equal(title.shapes.removed, null)
  assert.deepEqual(title.changes.redrawn, ['F01'])
  const c = await generate(p, { ...p.plan, source: 'works_c', revision: 'C' })
  const task = refer(p, c, 'F05', 'Is a replacement survey available?')
  assert.throws(() => returnedReview(p, p.plan, task.id))
  task.state = 'Returned for rerun'
  assert.throws(() => returnedReview(p, { ...p.plan, figures: ['F01'] }, task.id))
  const source = await upload(p, s2)
  p = await useSource(p, source.id, true)
  const revised = await generate(p, p.plan, undefined, undefined, task.id)
  assert.equal(revised.plan.surveyRevision, 'S2')
  assert.deepEqual(revised.changes.redrawn, ['F04', 'F05'])
  assert.deepEqual(revised.areas.classes, { good: 5700, degraded: 9600 })
  assert.equal(revised.areas.overlapM2, 15300)
  assert.equal(revised.changes.overlapM2, null)
  assert.equal((await assess(p, p.plan, a)).changes.overlapM2, null)
  assert.equal(report('Earlier 1.05 ha', revised, a).status, 'not_comparable')
  const saved = read(p.id)
  assert.equal(saved.tasks[0].runId, c.id)
  assert.equal(saved.tasks[0].rerunId, revised.id)
  assert.equal(saved.tasks[0].state, 'Rechecked')
  const prior = saved.runs.find((r) => r.id === c.id)!
  assert.equal(prior.holds.F05, 'HOLD_SURVEY_GAP')
  assert.equal(prior.areas.overlapM2, null)
  assert.equal(prior.areas.gapM2, 1900)
  assert.ok(intact(saved, prior))
})

test('registered control drawing requires the matching project, grid controls and unchanged file', async () => {
  const filename = 'WB07_works_D.dxf'
  const source = 'packages/training/wattlebend/' + filename
  const wrongSite = create('MN00', {}, true)
  const wrong = await upload(wrongSite, source)
  assert.equal(wrong.info.reason, 'HOLD_REGISTRATION')
  await assert.rejects(useSource(wrongSite, wrong.id, false))
  let p = create('WB07', {}, true)
  assert.equal((await inspect(source, 'works_D.dxf')).reason, 'HOLD_REVISION')
  const altered = pathFor(p.id) + '/' + randomUUID()
  const original = readFileSync(source, 'ascii')
  const changed = original.replace('401691.735', '401692.735')
  assert.notEqual(original, changed)
  writeFileSync(altered, changed)
  const rejected = await inspect(altered, filename)
  assert.equal(rejected.reason, 'HOLD_REGISTRATION')
  assert.equal(rejected.registeredDrawing, undefined)
  const d = await upload(p, source)
  assert.equal(p.plan.revision, 'A')
  assert.equal(d.info.controls.length, 3)
  assert.equal(d.info.exclusions, 2)
  assert.equal(d.info.units, 'metres')
  p = await useSource(p, d.id, false)
  const result = await assess(p, p.plan)
  assert.equal(p.plan.revision, 'D')
  assert.ok(Math.abs(result.areas.worksM2! - wb.drawing.works) < 0.001)
  assert.ok(Math.abs(result.areas.overlapM2! - wb.drawing.overlap) < 0.001)
  assert.equal((await upload(p, source)).info.reason, 'HOLD_REVISION')
  writeFileSync(pathFor(p.id) + '/' + d.id, changed)
  await assert.rejects(assess(p, p.plan))
})

test('consultancy standards preserve titles and verify the selected data and survey', async () => {
  const p = create('WB07', {}, true)
  const standard = examples[0]
  const rekeyed = Object.fromEntries(Object.entries(standard).reverse())
  assert.ok(isExample(rekeyed as typeof standard))
  assert.ok(!isExample({ ...standard, company: 'Another practice' }))
  for (const override of [
    { mark: 'custom' },
    { header: '#ffffff' },
    { boundary: standard.works },
    { first: 96 },
    { unexpected: true },
    { datasets: ['MN00', 'MN00'] },
  ])
    assert.ok(!standardSchema.safeParse({ ...standard, ...override }).success)
  p.plan.layouts.F03 = { title: 'Surface water' }
  const plan = { ...p.plan, ...applyStandard(p.plan, standard) }
  assert.equal(plan.layouts.F03?.title, 'Surface water')
  assert.equal(plan.waterWorks, true)
  assert.equal(figureNumber(standard, 'F03'), '2.3')
  assert.equal((await assess(p, plan)).eligible.length, 5)
  await assert.rejects(assess(p, { ...plan, standard: { ...standard, datasets: ['MN00'] } }), /dataset/)
  await assert.rejects(assess(p, { ...plan, standard: { ...standard, surveys: ['S2'] } }), /survey/)
  p.layers.trees[0].properties.label = 'Changed'
  await assert.rejects(assess(p, plan), /layer has changed/)
})
test('reopening a curved works drawing preserves both park exclusions without a second difference', async () => {
  const p = create('WB07', {}, true)
  const plan = { ...p.plan, revision: 'B', source: 'works_b' }
  const initial = await generate(p, { ...plan, figures: ['F02', 'F05'] })
  const again = await assess(p, plan)
  assert.equal(initial.shapes.works?.coordinates.length, 3)
  assert.equal(again.changes.addedM2, 0)
  assert.equal(again.changes.removedM2, 0)
  assert.equal(again.changes.overlapM2, 0)
  assert.equal(again.shapes.added, null)
  assert.deepEqual(again.changes.reused, ['F02', 'F05'])
  const next = await assess(p, { ...plan, source: 'works_c', revision: 'C' })
  assert.ok(Math.abs(next.areas.gapM2! - wb.plans.C.outside) < 0.001)
  assert.equal(next.holds.F05, 'HOLD_SURVEY_GAP')
  assert.equal(next.areas.overlapM2, null)
  assert.ok(Math.abs(next.changes.addedM2! - (wb.plans.C.works - wb.plans.B.works)) < 0.001)
})
