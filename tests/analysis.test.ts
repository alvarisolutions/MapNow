import test, { before, after } from 'node:test'
import { strict as assert } from 'node:assert'
import { init, close, analyse } from '../apps/worker/db'
import { register, report, gpkg, inspect, fixtures } from '../apps/worker/data'
import { readFileSync } from 'node:fs'
import { polygon, hectares } from '../packages/contracts'
before(init)
after(close)
const box = (w: number, h = 100) =>
  polygon([
    [
      [390000, 6460000],
      [390000 + w, 6460000],
      [390000 + w, 6460000 + h],
      [390000, 6460000 + h],
    ],
  ])
const feature = (role: string, width = 100, code = 'good', native: number | null = 1) => ({
  role,
  geometry: box(width),
  code,
  native,
})
const base = [feature('site'), feature('works'), feature('survey_extent')]
test('union before class totals, verified zero requires completeness', async () => {
  const v = feature('vegetation', 60)
  const a = await analyse([...base, v, v], 7850, true)
  assert.equal(a.areas.overlapM2, 6000)
  assert.equal((await analyse(base, 7850, true)).areas.overlapM2, 0)
  assert.equal((await analyse(base, 7850, false)).areas.overlapM2, null)
})
test('gaps, conflicting classes, retention and unknown status cannot publish', async () => {
  const v = feature('vegetation', 60)
  for (const features of [
    [...base, v, feature('vegetation', 50, 'degraded')],
    [...base, feature('vegetation', 50, 'good', null)],
    [...base, v, feature('retention', 1)],
    [...base.slice(0, 2), feature('survey_extent', 99.99999), v],
  ]) {
    const r = await analyse(features, 7850, true)
    assert.equal(r.areas.overlapM2, null)
    assert.equal(r.shapes.overlap, null)
    assert.equal(r.areas.classes, null)
  }
})
test('holes, exclusions and invalid rings', async () => {
  const hole = box(100)
  hole.coordinates.push([
    [390001, 6460001],
    [390003, 6460001],
    [390003, 6460004],
    [390001, 6460004],
    [390001, 6460001],
  ])
  const r = await analyse([...base.slice(0, 2), { role: 'survey_extent', geometry: hole }], 7850, true)
  assert.equal(r.areas.gapM2, 6)
  const ex = await analyse([...base, feature('exclusion', 20), feature('vegetation', 60)], 7850, true)
  assert.equal(ex.areas.overlapM2, 4000)
  const crossed = box(5)
  crossed.coordinates[0].reverse()
  const a = crossed.coordinates[0]
  ;[a[1], a[2]] = [a[2], a[1]]
  await assert.rejects(analyse([{ role: 'site', geometry: crossed }], 7850, true))
})
test('registration retains independent check', () => {
  const csv = readFileSync(fixtures + '/MN00/registration.csv', 'utf8')
  assert.equal(register(csv, 0.25).withinTolerance, true)
  assert.equal(register(csv.replace('390080', '390082'), 0.25).withinTolerance, false)
  assert.throws(() => register(csv.split('K1')[0], 0.25))
})
test('GeoPackage, KML, raster and shapefile are inspected from disk', async () => {
  assert.equal(gpkg(fixtures + '/EX04/EX04.gpkg').srid, 28349)
  for (const name of ['works_B.kml', 'works_B_shp.zip', 'context.tif']) {
    const info = await inspect(fixtures + '/MN00/' + name, name)
    assert.equal(info.srid, 7850)
  }
})
test('rounding and whole text tokens', () => {
  assert.equal(hectares(-1050), '-0.11 ha')
  const r = report(
    '1.05 ha vs 10.105 ha, 10,500 m²',
    { areas: { overlapM2: 12900 }, changes: { overlapM2: 2400 } } as any,
    { areas: { overlapM2: 10500 } } as any,
  )
  assert.equal(r.matches, 2)
})
