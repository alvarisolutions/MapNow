import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PDFDocument } from 'pdf-lib'
import { unzipSync, strFromU8 } from 'fflate'
import { init, close } from '../apps/worker/db'
import { create, hash, pathFor, read, save } from '../apps/worker/data'
import { assess, generate, intact, refer } from '../apps/worker/service'
import { mapIllustration, lotSketch, mapName } from '../packages/contracts/redwood'
import { type Project, type Run } from '../packages/contracts'

function evidence(p: Project, r: Run) {
  const set = p.runs.indexOf(r) + 1
  const seq = String(set).padStart(3, '0')
  const expected = [
    p.code,
    r.plan.revision,
    seq,
    'R' + r.id,
    r.held.length ? 'INCOMPLETE_DRAFT.zip' : 'DRAFT.zip',
  ].join('_')
  assert.deepEqual(
    Object.keys(r.manifest).filter((k) => k.endsWith('.zip')),
    [expected],
  )
  const bytes = readFileSync(pathFor(p.id) + '/' + r.id + '/' + expected)
  assert.equal(hash(bytes), r.manifest[expected])
  const bundle = unzipSync(bytes)
  const text = (name: string) => strFromU8(bundle[name])
  const manifest = JSON.parse(text('manifest.json'))
  assert.equal(manifest.archive, expected)
  assert.equal(manifest.runId, r.id)
  assert.equal(manifest.projectId, p.id)
  assert.equal(manifest.design, r.plan.revision)
  assert.equal(manifest.set, set)
  assert.equal(manifest.setVersion, seq)
  assert.equal(manifest.overlapStatus, r.status)
  assert.equal(manifest.overlapM2, r.areas.overlapM2)
  assert.equal(manifest.overlapChangeM2, r.changes.overlapM2)
  assert.ok(text('index.txt').includes(expected))
  assert.ok(text('index.txt').includes(p.id))
  assert.ok(text('review-summary.txt').includes(r.id))
  assert.deepEqual(
    Object.keys(manifest.files).sort(),
    Object.keys(bundle)
      .filter((k) => k !== 'manifest.json')
      .sort(),
  )
  for (const [file, digest] of Object.entries(manifest.files)) assert.equal(hash(bundle[file]), digest)
  assert.equal(Object.keys(bundle).filter((k) => k.endsWith('.png')).length, r.ready.length)
  const [columns, ...rows] = text('areas.csv')
    .split('\r\n')
    .map((row) => row.split(','))
  const area = (metric: string) => {
    const row = rows.find((row) => row[0] === metric)
    assert.ok(row)
    assert.equal(row.length, columns.length)
    return Object.fromEntries(columns.map((k, i) => [k, row[i]]))
  }
  const overlap = area('overlapM2')
  assert.equal(overlap.run_id, r.id)
  assert.equal(overlap.design, r.plan.revision)
  assert.equal(overlap.figure, 'F05')
  assert.equal(overlap.source_ids, p.sources[0].id)
  return { text, manifest, area, overlap, bundle, expected }
}

test('exercise road labels never rename an uploaded road', () => {
  for (const [id, legacy, current] of [
    ['MN00', 'Example Road', 'Redwood Road'],
    ['MN00', 'Sample Avenue', 'Smith Street'],
    ['WG02', 'Sample Avenue', 'Karri Street'],
    ['EX04', 'Example Road', 'Banksia Drive'],
    ['EX04', 'Sample Avenue', 'Jarrah Street'],
  ]) {
    assert.equal(mapName(id, legacy), current)
    assert.equal(mapName('CUSTOM', legacy), legacy)
  }
})

test('draft exports match the selected set, suppress withheld results and retain immutable evidence', async () => {
  await init()
  try {
    const p = create('MN00', {}, true)
    // The location-specific aerial and graphic subdivision must stay out of
    // user layers, unrelated exercises, renamed data and replacement designs.
    assert.equal(mapIllustration(p)?.asset, 'redwood')
    assert.ok(lotSketch(p, p.plan).length > 0)
    assert.equal(mapIllustration({ ...p, caseId: 'CUSTOM' }), undefined)
    assert.equal(mapIllustration({ ...p, srid: 28349 }), undefined)
    assert.equal(mapIllustration({ ...p, caseId: 'WG02' }), undefined)
    assert.deepEqual(lotSketch(p, { ...p.plan, source: 'submitted' }), [])
    const different = structuredClone(p)
    different.layers.roads![0].properties.data_kind = 'uploaded'
    assert.equal(mapIllustration(different), undefined)
    assert.deepEqual(lotSketch(different, p.plan), [])
    const a = await generate(p, p.plan)
    const legacy = await assess(p, a.plan, { ...a, profile: undefined })
    assert.deepEqual(legacy.changes.redrawn, a.ready)
    assert.deepEqual(legacy.changes.reused, [])
    assert.equal(legacy.changes.previousIntact, true)
    const first = evidence(p, a)
    assert.equal(first.overlap.raw_m2, '10500')
    assert.equal(first.overlap.hectares, '1.05')
    assert.equal(first.overlap.delta_m2, '')
    assert.equal(first.manifest.sources[0].date, '2026-12-24')
    assert.equal(first.manifest.profile, 'vector-draft-v3')
    assert.equal(first.manifest.scales.F01, 2000)
    assert.equal(first.manifest.scales.F05, 1500)
    assert.equal(first.manifest.illustration.usedForAnalysis, false)
    assert.equal(first.manifest.print.dpi, 300)
    const sample = Buffer.from(first.bundle['MN00_A_001_F05_001_DRAFT.png'])
    assert.deepEqual([sample.readUInt32BE(16), sample.readUInt32BE(20)], [4961, 3508])
    const phys = sample.indexOf('pHYs')
    assert.ok(phys > 0)
    assert.deepEqual(
      [sample.readUInt32BE(phys + 4), sample.readUInt32BE(phys + 8), sample[phys + 12]],
      [11811, 11811, 1],
    )
    const b = await generate(p, { ...p.plan, revision: 'B', source: 'works_b' })
    const second = evidence(p, b)
    assert.deepEqual(second.manifest.originRuns, {
      F01: a.id,
      F02: b.id,
      F03: a.id,
      F04: a.id,
      F05: b.id,
    })
    assert.equal(second.overlap.raw_m2, '12900')
    assert.equal(second.overlap.previous_m2, '10500')
    assert.equal(second.overlap.delta_m2, '2400')
    assert.equal(second.area('good').delta_m2, '0')
    assert.equal(second.area('degraded').delta_m2, '2400')
    assert.equal(second.area('sharedM2').raw_m2, '21000')
    assert.equal(second.area('changedLandM2').raw_m2, '6000')
    assert.match(second.text('changes.csv'), /F05,,,[^\r\n]*redrawn,Works revision changed/)
    assert.match(second.text('changes.csv'), /F03,,,[^\r\n]*reused,Sheet inputs unchanged/)
    for (const id of b.ready) {
      const origin = b.origins[id]
      const reused = origin === '001'
      const file = 'MN00_B_002_' + id + '_' + origin + '_DRAFT.png'
      assert.equal(
        hash(second.bundle[file]) === hash(first.bundle['MN00_A_001_' + id + '_001_DRAFT.png']),
        reused,
      )
    }
    const stale = read(p.id)
    const c = await generate(p, { ...p.plan, revision: 'C', source: 'works_c' })
    assert.throws(() => save(stale, 'Should not commit'), /changed/)
    assert.ok(intact(p, a) && intact(p, c))
    assert.deepEqual(c.changes.reused, ['F01', 'F03', 'F04'])
    const { bundle, manifest, text, overlap } = evidence(p, c)
    assert.deepEqual(manifest.omissions, { F05: 'HOLD_SURVEY_GAP' })
    assert.match(text('index.txt'), /Omitted F05/)
    assert.match(text('areas.csv'), /overlapM2,,withheld,HOLD_SURVEY_GAP/)
    for (const field of ['raw_m2', 'hectares', 'previous_m2', 'delta_m2'])
      assert.equal(overlap[field], '')
    assert.doesNotMatch(text('areas.csv'), /good|degraded/)
    assert.match(text('review-summary.txt'), /HOLD_SURVEY_GAP.+Ecology/)
    assert.match(text('changes.csv'), /F05,,,[^\r\n]*omitted,HOLD_SURVEY_GAP/)
    assert.match(text('change-log.txt'), /Overlap change \(m²\) Unavailable/)
    assert.ok(Object.keys(bundle).every((k) => !k.includes('_F05_')))
    const pdf = await PDFDocument.load(bundle['maps.pdf'])
    assert.equal(pdf.getPageCount(), 4)
    for (const page of pdf.getPages()) {
      assert.ok(Math.abs((page.getWidth() * 25.4) / 72 - 420) < 0.01)
      assert.ok(Math.abs((page.getHeight() * 25.4) / 72 - 297) < 0.01)
    }
    const task = refer(p, c, 'F05', 'Local reviewer question')
    task.state = 'Returned for rerun'
    const rerun = await generate(p, b.plan, undefined, undefined, task.id)
    const checked = evidence(p, rerun)
    assert.equal(checked.overlap.delta_m2, '')
    assert.ok(checked.text('review-summary.txt').includes(task.id))
    assert.ok(checked.text('review-summary.txt').includes(c.id))
    assert.doesNotMatch(checked.text('review-summary.txt'), /Local reviewer question/)
    const skipped = await generate(p, { ...p.plan, figures: ['F01', 'F02', 'F03', 'F04'] })
    const optional = evidence(p, skipped)
    assert.equal(optional.overlap.status, 'not_requested')
    assert.equal(optional.overlap.raw_m2, '')
    assert.equal(optional.overlap.previous_m2, '')
    assert.deepEqual(optional.manifest.omissions, {})
    assert.doesNotMatch(optional.text('index.txt'), /Omitted F05/)
    assert.ok([a, b, c].every((r) => intact(p, r)))
    const copy = create('MN00', {}, true)
    const other = await generate(copy, { ...copy.plan, figures: ['F05'] })
    const duplicate = evidence(copy, other)
    assert.notEqual(first.expected, duplicate.expected)
  } finally {
    await close()
  }
})
