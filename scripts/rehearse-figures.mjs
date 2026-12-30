// Five fictional briefs, plus two independent controls. All inputs are supplied test sources.
// This is a repeatable engineering check. It collects no user or paired workflow timings.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { strFromU8, unzipSync } from 'fflate'
import { PDFDocument } from 'pdf-lib'

mkdirSync('tmp', { recursive: true })
const home = mkdtempSync('tmp/figure-check-')
console.log('Private rehearsal', home)
process.env.MAPNOW_HOME = home
delete process.env.MAPNOW_DATABASE_URL
const { init, close, requestWorkspace, analyse } = await import('../apps/worker/db.ts')
const { assess, generate, intact } = await import('../apps/worker/service.ts')
const { create, report, hash, pathFor } = await import('../apps/worker/data.ts')
const { examples, applyStandard } = await import('../packages/contracts/standards.ts')
const { extractPath } = await import('../packages/training/catalogue.ts')
const { ids, bundleName } = await import('../packages/contracts/index.ts')
const { sheetProfile } = await import('../apps/worker/sheet.ts')
const expected = new Map(
  readFileSync('test-kit/fixtures/expected.csv', 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => {
      const [id, rev, epsg, works, outside, overlap, status] = line.split(',')
      return [
        id + rev,
        {
          epsg: Number(epsg),
          works: Number(works),
          outside: Number(outside),
          overlap: overlap ? Number(overlap) : null,
          status,
        },
      ]
    }),
)
const wb = JSON.parse(readFileSync('packages/training/wattlebend/checks.json', 'utf8'))
for (const [rev, row] of Object.entries(wb.plans))
  expected.set('WB07' + rev, {
    ...row,
    epsg: 7850,
    status: row.overlap == null ? 'HOLD_SURVEY_GAP' : 'CALCULATED',
  })
const closeArea = (actual, target) => {
  if (target === null) return assert.equal(actual, null)
  assert.ok(
    Number.isFinite(actual) && Math.abs(actual - target) < 0.001,
    String(actual) + ' m2 vs ' + target,
  )
}
const log = {
  profile: sheetProfile,
  version: process.version,
  synthetic: true,
  started: new Date().toISOString(),
  scope:
    'Automated file and geometry checks with fictional inputs only. No consultant time or commercial savings measured.',
  sets: [],
  controls: [],
}
const brief = [
  ['MN00', 'Redwood Road', 'ABC'],
  ['WB07', 'Wattlebend', 'ABC'],
  ['WG02', 'Wetland reserve', 'A'],
  ['EX04', 'Coastal lots', 'A'],
  ['TV05', 'Design reduction', 'AB'],
]
const destination = join(home, 'proofs')
mkdirSync(destination)
const hosted = process.argv.includes('--hosted')
const portrait = process.argv.includes('--portrait')
const demonstration = hosted || portrait
const mode = (hosted ? 'hosted' : 'desktop') + '-' + (portrait ? 'portrait' : 'landscape')
log.mode = mode
const getText = (files, name) => strFromU8(files[name])
function inspectValues(run, target) {
  closeArea(run.areas.worksM2, target.works)
  closeArea(run.areas.gapM2, target.outside)
  closeArea(run.areas.overlapM2, target.overlap)
  if (target.overlap != null) {
    assert.equal(run.status, 'calculated')
    closeArea(
      Object.values(run.areas.classes).reduce((a, b) => a + b, 0),
      target.overlap,
    )
    if (target.classes)
      for (const [k, v] of Object.entries(target.classes)) closeArea(run.areas.classes[k], v)
    assert.deepEqual(run.held, [])
  } else {
    assert.equal(run.areas.classes, null)
    assert.equal(run.holds.F05, target.status)
    assert.deepEqual(run.held, ['F05'])
    assert.equal(run.changes.overlapM2, null)
  }
}
async function rehearse([id, name, revisions]) {
  const p = create(id, { name })
  const settings =
    id === 'WB07'
      ? applyStandard(p.plan, examples[portrait ? 1 : 0])
      : portrait
        ? { layouts: Object.fromEntries(ids.map((i) => [i, { paper: 'A4', portrait: true }])) }
        : {}
  const drawings = {}
  for (const revision of revisions) {
    const prev = p.runs.at(-1)
    const plan = { ...p.plan, ...settings, revision, source: 'works_' + revision.toLowerCase() }
    const target = expected.get(id + revision)
    assert.equal(p.srid, target.epsg)
    const run = await generate(p, plan)
    assert.ok(intact(p, run))
    assert.equal(run.profile, sheetProfile)
    inspectValues(run, target)
    const reopened = await assess(p, run.plan)
    inspectValues(reopened, target)
    assert.equal(reopened.changes.addedM2, 0)
    assert.equal(reopened.changes.removedM2, 0)
    assert.deepEqual(reopened.changes.reused, run.ready)
    if (prev) {
      assert.ok(run.changes.previousIntact && intact(p, prev))
      const redrawn = ['F02', ...(plan.waterWorks ? ['F03'] : []), ...(run.held.length ? [] : ['F05'])]
      assert.deepEqual(run.changes.redrawn, redrawn)
      assert.deepEqual(
        run.changes.reused,
        run.ready.filter((x) => !redrawn.includes(x)),
      )
      if (target.overlap !== null) {
        closeArea(run.changes.overlapM2, target.overlap - prev.areas.overlapM2)
        closeArea(run.changes.addedM2 - run.changes.removedM2, target.works - prev.areas.worksM2)
      }
    }
    const bytes = readFileSync(join(pathFor(p.id), run.id, bundleName(p, run, p.runs.length)))
    const files = unzipSync(bytes)
    const manifest = JSON.parse(getText(files, 'manifest.json'))
    const combined = files['maps.pdf']
    assert.equal(Object.keys(files).length, 7 + run.ready.length * 2)
    assert.deepEqual(Object.keys(files).sort(), [...Object.keys(manifest.files), 'manifest.json'].sort())
    assert.ok(manifest.synthetic && manifest.mark.includes('INTERNAL DRAFT'))
    assert.equal(manifest.projectId, p.id)
    assert.equal(manifest.crs, 'EPSG:' + target.epsg)
    assert.equal(manifest.design, revision)
    assert.equal(manifest.runId, run.id)
    assert.equal(manifest.sources[0].hash, p.sources[0].hash)
    assert.equal(manifest.profile, sheetProfile)
    assert.deepEqual(manifest.omissions, run.holds)
    assert.deepEqual(
      manifest.sheetIndex.map((s) => s.id),
      run.ready,
    )
    assert.equal(
      manifest.sheetIndex.find((s) => s.id === 'F03').layers.includes('works'),
      !!plan.waterWorks,
    )
    if (id === 'WB07') {
      assert.equal(manifest.sheetIndex[1].figure, portrait ? 'A2' : '2.2')
      assert.ok(!manifest.sheetIndex[1].layers.includes('earthworks'))
      assert.ok(manifest.sheetIndex[1].layers.includes('lots'))
    }
    for (const [key, digest] of Object.entries(manifest.files)) assert.equal(hash(files[key]), digest)
    const sheets = await PDFDocument.load(combined)
    assert.equal(sheets.getPageCount(), run.ready.length)
    const dimensions = portrait ? [210, 297] : [420, 297]
    for (const [i, figure] of run.ready.entries()) {
      const page = sheets.getPages()[i]
      const find = (ext) =>
        Object.keys(files).find((k) => k.includes('_' + figure + '_') && k.endsWith('_DRAFT.' + ext))
      const pdf = files[find('pdf')],
        png = Buffer.from(files[find('png')])
      assert.equal((await PDFDocument.load(pdf)).getPageCount(), 1)
      assert.ok(
        Math.abs((page.getWidth() * 25.4) / 72 - dimensions[0]) < 0.1 &&
          Math.abs((page.getHeight() * 25.4) / 72 - dimensions[1]) < 0.1,
      )
      // Match the renderer's proportional height at the nearest 300 dpi
      // width. An A4 portrait PNG is 2480 × 3507 while the PDF is exact.
      const width = Math.round((dimensions[0] * 300) / 25.4)
      assert.deepEqual(
        [png.readUInt32BE(16), png.readUInt32BE(20)],
        [width, Math.round((width * dimensions[1]) / dimensions[0])],
      )
      const density = png.indexOf('pHYs')
      assert.ok(density > 0)
      assert.deepEqual(
        [png.readUInt32BE(density + 4), png.readUInt32BE(density + 8), png[density + 12]],
        [11811, 11811, 1],
      )
      const pair = [hash(pdf), hash(png)]
      if (run.changes.reused.includes(figure)) assert.deepEqual(pair, drawings[figure])
      else if (drawings[figure]) assert.notEqual(pair[1], drawings[figure][1])
      drawings[figure] = pair
    }
    const rows = getText(files, 'areas.csv')
      .split(/\r?\n/)
      .map((row) => row.split(','))
    const metric = (key) => rows.find((row) => row[0] === key)
    const overlap = metric('overlapM2')
    assert.equal(overlap[8], run.id)
    assert.equal(overlap[6], revision)
    assert.equal(overlap[2], run.status)
    closeArea(Number(metric('worksM2')[1]), target.works)
    closeArea(overlap[1] === '' ? null : Number(overlap[1]), target.overlap)
    const index = getText(files, 'index.txt')
    assert.ok(index.includes(run.id))
    if (run.held.length) {
      assert.ok(!Object.keys(files).some((n) => n.includes('_F05_')))
      assert.ok(index.includes('HOLD_SURVEY_GAP'))
      assert.equal(overlap[3], 'HOLD_SURVEY_GAP')
      for (const pos of [1, 11, 12, 13]) assert.equal(overlap[pos], '')
    }
    let matches
    if ((id === 'MN00' || id === 'WB07') && revision === 'B') {
      const result = report(readFileSync(extractPath(id), 'utf8'), run, prev)
      matches = result.hits.map((h) => h.match)
      assert.equal(matches.length, 2)
      assert.ok(!result.sourceChanged)
      if (id === 'WB07') assert.deepEqual(matches, ['10.96 ha', '2.08 ha'])
    }
    if (hosted) assert.ok(bytes.length < 4200000, 'Hosted ZIP exceeds release budget')
    const stem = join(destination, id + '-' + revision)
    writeFileSync(stem + '.zip', bytes)
    writeFileSync(stem + '.pdf', combined)
    const row = {
      id,
      revision,
      source: p.sources[0].hash,
      run: run.id,
      ready: run.ready.length,
      held: run.holds,
      works: run.areas.worksM2,
      gap: run.areas.gapM2,
      overlap: run.areas.overlapM2,
      scales: run.scales,
      redrawn: run.changes.redrawn,
      reused: run.changes.reused,
      matches,
      files: Object.keys(files).length,
      bytes: bytes.length,
      zip: hash(bytes),
      pdf: hash(combined),
    }
    log.sets.push(row)
    console.log(id, revision, row.ready, row.bytes, row.matches ?? '')
  }
}
async function checkAll() {
  for (const b of demonstration ? brief.slice(0, 2) : brief) await rehearse(b)
  if (!demonstration) {
    const kb = create('KB03'),
      pw = create('PW01')
    const k = await assess(kb, kb.plan),
      q = await assess(pw, pw.plan)
    inspectValues(k, expected.get('KB03A'))
    closeArea(k.areas.envelopeM2, 11900)
    assert.deepEqual(q.eligible, [])
    assert.equal(q.areas.overlapM2, null)
    assert.ok(ids.every((id) => q.holds[id] === 'HOLD_SITE_ID'))
    log.controls.push(
      'KB03 distinct envelope, works and overlap',
      'PW01 unresolved site stops every figure',
    )
  }
  log.finished = new Date().toISOString()
  writeFileSync(join(destination, 'checks.json'), JSON.stringify(log, null, 2) + '\n')
  console.log(
    'Verified',
    mode,
    log.sets.length,
    'sets',
    log.sets.reduce((n, s) => n + s.ready, 0),
    'sheets',
    log.sets.reduce((n, s) => n + s.files, 0),
    'files',
    destination,
  )
}
await init()
try {
  if (hosted)
    await requestWorkspace.run(
      { directory: home, measure: (...args) => requestWorkspace.exit(() => analyse(...args)) },
      checkAll,
    )
  else await checkAll()
} finally {
  await close()
}
