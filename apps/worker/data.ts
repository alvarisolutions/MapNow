import { DatabaseSync } from 'node:sqlite'
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, renameSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import wkx from 'wkx'
import { root, analyse, requestWorkspace } from './db'
import {
  type Layers,
  type Shape,
  type Point,
  type Project,
  type Source,
  type Plan,
  sameSurvey,
  ids,
  num,
  hectares,
  type Run,
} from '../../packages/contracts'
import { trainingName } from '../../packages/contracts/redwood'
import { catalogue, dataPath, fixtureDate } from '../../packages/training/catalogue'
import wb from '../../packages/training/wattlebend/checks.json'
import { unzipSync } from 'fflate'
import * as shapefile from 'shapefile'
import { SaxesParser } from 'saxes'
import proj4 from 'proj4'
export const fixtures = 'test-kit/fixtures'
// Pinned synthetic training material only. A self-declared inventory is not evidence of completeness.
const s2Digest = 'e747ca6e75698dd097db1fc06e46672cf3955df168600552d7edf827e524ed5f'
export const hash = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex')
export const now = () => new Date().toISOString()
export function check(value: unknown, message = 'Invalid input'): asserts value {
  if (!value) throw Error(message)
}
const folder = () => (requestWorkspace.getStore()?.directory || root) + '/projects'
export function pathFor(id: string) {
  check(/^[\da-f-]{36}$/.test(id))
  return folder() + '/' + id
}
export function read(id: string): Project {
  const path = pathFor(id) + '/project.json'
  check(existsSync(path), 'Project not found')
  return JSON.parse(readFileSync(path, 'utf8'))
}
export function projects() {
  mkdirSync(folder(), { recursive: true })
  return readdirSync(folder())
    .filter((id) => existsSync(pathFor(id) + '/project.json'))
    .map(read)
}
export function save(p: Project, message: string) {
  const dir = pathFor(p.id)
  mkdirSync(dir, { recursive: true })
  if (p.version)
    check(
      p.version === read(p.id).version,
      'Another user changed the project. Reopen before continuing.',
    )
  p.version++
  p.date = now()
  p.events.unshift({ message, at: p.date })
  const tmp = dir + '/' + randomUUID() + '.json'
  writeFileSync(tmp, JSON.stringify(p))
  renameSync(tmp, dir + '/project.json')
  return p
}
export function gpkg(file: string) {
  const db = new DatabaseSync(file, { readOnly: true, allowExtension: false })
  const layers: Layers = Object.create(null)
  let srid = 0,
    count = 0
  try {
    db.exec('pragma trusted_schema=off;pragma query_only=on;')
    const tables = db
      .prepare('select table_name,column_name,srs_id from gpkg_geometry_columns limit 51')
      .all()
    check(tables.length > 0 && tables.length <= 50, 'Invalid GeoPackage layer count')
    for (const row of tables) {
      const table = String(row.table_name),
        col = String(row.column_name)
      check(
        /^[a-zA-Z]\w{0,62}$/.test(table) && !Object.hasOwn(Object.prototype, table),
        'Unsupported layer name',
      )
      check(!srid || srid === row.srs_id, 'Mixed projections require review')
      srid = Number(row.srs_id)
      check(
        db
          .prepare(
            "select 1 from sqlite_schema where type='table' and name=? and sql not like '%VIRTUAL%'",
          )
          .get(table),
      )
      layers[table] = db
        .prepare('select * from "' + table + '" limit 10001')
        .all()
        .map((r) => {
          check(++count <= 10000, 'Too many features')
          check(r[col] instanceof Uint8Array)
          const b = Buffer.from(r[col] as Uint8Array)
          check(b.toString('ascii', 0, 2) === 'GP' && b[2] === 0)
          const skip = [0, 32, 48, 48, 64][(b[3] >> 1) & 7]
          check(
            skip != null && (b[3] & 1 ? b.readInt32LE(4) : b.readInt32BE(4)) === srid,
            'Mismatched geometry projection',
          )
          const geometry = wkx.Geometry.parse(b.subarray(8 + skip)).toGeoJSON() as Shape
          delete r[col]
          return { geometry, properties: r }
        })
    }
    const metadata = db
      .prepare(
        `select c.table_name, c.last_change, c.srs_id as srid, g.geometry_type_name, g.z, g.m,
              s.organization, s.organization_coordsys_id, s.definition
       from gpkg_contents c join gpkg_geometry_columns g on c.table_name=g.table_name
       join gpkg_spatial_ref_sys s on s.srs_id=c.srs_id
       where c.data_type='features' limit 51`,
      )
      .all()
    const row = metadata[0]
    const validProfile =
      metadata.length === 1 &&
      row.table_name === tables[0].table_name &&
      row.srid === srid &&
      row.organization === 'EPSG' &&
      row.organization_coordsys_id === srid &&
      row.geometry_type_name === 'POLYGON' &&
      row.z === 0 &&
      row.m === 0 &&
      /UNIT\[\s*"met(?:re|er)"\s*,\s*1(?:\.0+)?\s*[,\]]/i.test(String(row.definition))
    const modified = Date.parse(String(row?.last_change))
    return {
      layers,
      srid,
      validProfile,
      sourceDate: Number.isFinite(modified) ? new Date(modified).toISOString() : undefined,
    }
  } finally {
    db.close()
  }
}
export function create(
  caseId: string,
  opts: Partial<Project> = {},
  studio = false,
  id: string = randomUUID(),
) {
  const item = catalogue.cases.find((c) => c.id === caseId)
  check(item || caseId === 'CUSTOM', 'Unknown example')
  const file = item ? dataPath(item) : ''
  const { layers, srid } = item ? gpkg(file) : { layers: {} as Layers, srid: 7850 }
  if (caseId === wb.id) check(hash(readFileSync(file)) === wb.sha256, 'Wattlebend source has changed.')
  const p: Project = {
    id,
    caseId,
    srid,
    version: 0,
    studio,
    date: now(),
    archived: false,
    code: opts.code || caseId,
    name: opts.name || item?.name || 'Untitled',
    lead: opts.lead || 'Local consultant',
    layers,
    plan: {
      basis: item && caseId !== 'PW01' ? 'Confirmed test polygon · ' + caseId : '',
      revision: 'A',
      source: 'works_a',
      survey: !!item,
      figures: ids,
      provider: 'available',
      layouts: {},
      ...(caseId === 'WB07' ? { waterWorks: true } : {}),
    },
    runs: [],
    tasks: [],
    decisions: {},
    events: [],
    accepted: [],
    sources: item
      ? [
          {
            name: item.source,
            id: randomUUID(),
            date: fixtureDate(caseId),
            hash: hash(readFileSync(file)),
            info: {
              srid,
              layers: Object.keys(layers),
              verifiedFixture: item.id,
              sourceDate: fixtureDate(caseId),
            },
          },
        ]
      : [],
  }
  return save(p, 'Created synthetic project')
}
export function search({
  text = '',
  lot = '',
  plan = '',
}: {
  text?: string
  lot?: string
  plan?: string
}) {
  const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
  return catalogue.addressCandidates
    .filter(
      (c) =>
        (!lot || c.lot === lot) &&
        (!plan || clean(c.plan) === clean(plan)) &&
        (!text ||
          [
            trainingName(c.address + ' ' + c.locality),
            c.address + ' ' + c.locality,
            c.locality,
            'Lot ' + c.lot + ' ' + c.plan,
            c.lot + ' ' + c.plan,
          ].some((s) => clean(s).includes(clean(text)))),
    )
    .map((c) => ({ ...c, address: trainingName(c.address), locality: trainingName(c.locality) }))
}
export function register(csv: string, limit: number) {
  const lines = csv
    .trim()
    .split(/[\r\n]+/)
    .slice(1)
    .map((s) => s.split(','))
  const rows = lines.map(([id, role, ...values]) => {
    const [x, y, e, n, srid] = values.map(Number)
    check(
      [x, y, e, n].every(Number.isFinite) && srid === 7850 && ['fit', 'check'].includes(role),
      'Invalid ground control',
    )
    return { id, role, x, y, e, n }
  })
  const fit = rows.filter((r) => r.role === 'fit'),
    checks = rows.filter((r) => r.role === 'check')
  check(
    fit.length >= 4 && checks.length && new Set(rows.map((r) => r.x + ',' + r.y)).size === rows.length,
    'Use four distinct fit points and an independent check',
  )
  const m = Array.from({ length: 3 }, () => [0, 0, 0, 0, 0])
  for (const { x, y, e, n } of fit) {
    const a = [x, y, 1, e, n]
    m.forEach((row, i) => a.forEach((v, j) => (row[j] += a[i] * v)))
  }
  for (let i = 0; i < 3; i++) {
    let p = i
    for (let j = i + 1; j < 3; j++) if (Math.abs(m[j][i]) > Math.abs(m[p][i])) p = j
    ;[m[p], m[i]] = [m[i], m[p]]
    const k = m[i][i]
    check(Math.abs(k) > 1e-8, 'Degenerate control points')
    m[i] = m[i].map((x) => x / k)
    m.forEach((r, j) => {
      if (j !== i) m[j] = r.map((x, h) => x - r[i] * m[i][h])
    })
  }
  const transform = m.map((r) => r.slice(3))
  const error = ({ x, y, e, n }: (typeof rows)[number]) =>
    Math.hypot(...[e, n].map((v, j) => m[0][3 + j] * x + m[1][3 + j] * y + m[2][3 + j] - v))
  const rmse = Math.sqrt(fit.reduce((s, r) => s + error(r) ** 2, 0) / fit.length),
    maxCheck = Math.max(...checks.map(error))
  return {
    fitCount: fit.length,
    checkCount: checks.length,
    transform,
    rmse,
    maxCheck,
    maxFit: Math.max(...fit.map(error)),
    residuals: rows.map((r) => ({ ...r, error: error(r) })),
    withinTolerance: limit > 0 && rmse <= limit && maxCheck <= limit,
    approved: false,
  }
}
export function report(text: string, run?: Run, old?: Run, historical = false) {
  const previous = old?.areas.overlapM2,
    current = run?.areas.overlapM2
  const compatible =
    previous != null &&
    current != null &&
    (run?.plan && old?.plan ? sameSurvey(run.plan, old.plan) : !run?.plan && !old?.plan)
  const hits = [] as {
    start: number
    end: number
    context: string
    match: string
    metric?: 'works' | 'ambiguous'
    currentArea?: string
  }[]
  const fromWorks = old?.areas.worksM2,
    toWorks = run?.areas.worksM2
  const comparableWorks = !!(
    old?.ready?.includes('F02') &&
    run?.ready?.includes('F02') &&
    fromWorks != null &&
    toWorks != null
  )
  if (text && compatible && !historical) {
    for (const m of text.matchAll(
      /(?<![\w.,])([0-9]+(?:,\d{3})*(?:\.\d+)?)\s*(hectares?|ha|m²|m2|sq\.?\s*m)(?!\w)/gi,
    )) {
      const isHa = /^h/i.test(m[2])
      const value = Number(m[1].replaceAll(',', ''))
      // Compare at the precision printed in the extract. Do not round a
      // small, non-zero area down to an apparent confirmed zero.
      const places = Math.min(6, Math.max(isHa ? 2 : 0, m[1].split('.')[1]?.length ?? 0))
      const factor = 10 ** places
      const display = (area: number) => Math.round((isHa ? area / 10000 : area) * factor + 1e-9) / factor
      const sameValue = (area: number) => value === display(area) && (area === 0 || value !== 0)
      const overlap = sameValue(previous)
      const works = comparableWorks && sameValue(fromWorks!)
      const replacement = (area: number) => {
        if (isHa && places === 2) return hectares(area)
        if (area !== 0 && !display(area)) return hectares(area)
        return (
          display(area).toLocaleString('en-AU', { maximumFractionDigits: places }) +
          (isHa ? ' ha' : ' m²')
        )
      }
      if (
        (overlap && display(previous) !== display(current)) ||
        (works && display(fromWorks!) !== display(toWorks!))
      ) {
        const start = m.index!,
          end = start + m[0].length
        hits.push({
          start,
          end,
          match: m[0],
          context: text.slice(Math.max(0, start - 60), end + 60),
          ...(works
            ? overlap
              ? { metric: 'ambiguous' as const }
              : { metric: 'works' as const, currentArea: replacement(toWorks!) }
            : { currentArea: replacement(current) }),
        })
      }
    }
  }
  return {
    matches: hits.length,
    hits,
    sourceChanged: false,
    newValueHa:
      hits.some((h) => !h.metric) && current != null && (current === 0 || current >= 50)
        ? num(current)
        : null,
    proposedReplacements: historical ? 0 : hits.filter((h) => h.metric !== 'ambiguous').length,
    status: !text
      ? 'not_supplied'
      : historical
        ? 'historical'
        : !compatible
          ? 'not_comparable'
          : 'checked',
  }
}

function extract(input: Buffer) {
  let total = 0,
    count = 0
  return unzipSync(input, {
    filter: (e) => {
      total += e.originalSize
      check(
        ++count <= 64 &&
          total <= 24e6 &&
          !e.name.includes('..') &&
          !/[\\:]/.test(e.name) &&
          !e.name.startsWith('/'),
        'Unsafe archive',
      )
      return true
    },
  })
}
// Read the supplied control drawing only. The exact byte check is the
// registration evidence here. Unrecognised DXFs remain inspection-only.
function readWattleDrawing(bytes: Buffer, name: string) {
  if (hash(bytes) !== wb.drawing.sha256) return
  if (name !== wb.drawing.file)
    return { reason: 'HOLD_REVISION', notice: 'The control drawing must keep its registered file name.' }
  const parts = bytes
    .toString('ascii')
    .trim()
    .split(/\r?\n/)
    .map((s) => s.trim())
  const pairs = Array.from(
    { length: parts.length / 2 },
    (_, i) => [Number(parts[i * 2]), parts[i * 2 + 1]] as const,
  )
  const units = pairs.findIndex(([code, tag]) => code === 9 && tag === '$INSUNITS')
  check(units >= 0 && pairs[units + 1][0] === 70 && pairs[units + 1][1] === '6', 'DXF must use metres.')
  const rings: Point[][] = []
  for (let i = 0; i < pairs.length; i++) {
    if (pairs[i][0] !== 0 || pairs[i][1] !== 'LWPOLYLINE') continue
    const start = i + 1
    while (i + 1 < pairs.length && pairs[i + 1][0] !== 0) i++
    const fields = pairs.slice(start, i + 1)
    const field = (code: number) => fields.find((row) => row[0] === code)?.[1]
    check(
      field(8) === (rings.length ? 'WB07_D_EXCLUDE' : 'WB07_D_WORKS') && field(70) === '1',
      'Check the closed works and exclusions.',
    )
    const pts: Point[] = []
    fields.forEach(([code, value], j) => {
      if (code !== 10) return
      check(fields[j + 1]?.[0] === 20)
      pts.push([Number(value), Number(fields[j + 1][1])])
    })
    check(pts.length >= 3 && pts.length === Number(field(90)) && pts.flat().every(Number.isFinite))
    rings.push([...pts, pts[0]])
  }
  check(
    rings.length === 3 &&
      wb.drawing.controls.every(([e, n]) => rings[0].some(([x, y]) => e === x && n === y)),
    'Check the three survey controls.',
  )
  return {
    registeredDrawing: true,
    controls: wb.drawing.controls,
    exclusions: rings.length - 1,
    validProfile: true,
    sourceDate: wb.sourceDate,
    srid: wb.drawing.srid,
    units: 'metres',
    needsRegistration: false,
    layers: {
      works_d: [
        {
          geometry: { type: 'Polygon', coordinates: rings },
          properties: { revision: 'D', drawing: 'WB-214', case_id: wb.id, data_kind: 'synthetic' },
        },
      ],
    },
  }
}
export async function inspect(file: string, name: string, expectedRevision?: string) {
  const data = readFileSync(file),
    ext = name.split('.').pop()!.toLowerCase()
  const text = () => data.toString('utf8')
  const info: Record<string, any> = { canMeasure: false, size: data.length }
  if (ext === 'gpkg') Object.assign(info, gpkg(file))
  else if (ext === 'pdf') {
    const b = data.toString('latin1')
    check(
      b.startsWith('%PDF-') && !/\/(JavaScript|JS|Launch|OpenAction|EmbeddedFile)\b/.test(b),
      'Unsafe or invalid PDF',
    )
    info.pages = (b.match(/\/Type\s*\/Page\b/g) || []).length
    info.frame = b.match(/\/MediaBox\s*\[([^\]]+)\]/)?.[1]
    info.srid = Number(b.match(/\/EPSG\s+(\d+)/)?.[1]) || null
    info.needsRegistration = !info.srid
    info.reason = info.srid ? 'HOLD_REVIEW' : 'HOLD_REGISTRATION'
  } else if (ext === 'dwg') {
    info.version = data.subarray(0, 6).toString()
    info.reason = 'HOLD_DWG'
  } else if (ext === 'dxf') {
    check(text().includes('ENTITIES'), 'Invalid DXF')
    const registered = readWattleDrawing(data, name)
    if (registered)
      return { ...info, ...registered, ...(registered.layers ? { counts: { works_d: 1 } } : {}) }
    info.layers = [...new Set([...text().matchAll(/^\s*8\s*\r?\n([^\n\r]+)/gm)].map((m) => m[1]))]
    info.units = text().match(/\$INSUNITS\s+70\s+(\d+)/)?.[1] ?? 'Unknown'
    info.needsRegistration = true
    info.reason = 'HOLD_REGISTRATION'
  } else if (ext === 'zip') {
    const z = extract(data),
      names = Object.keys(z)
    const shp = names.find((k) => /\.shp$/i.test(k))
    check(shp, 'Expected zipped shapefile')
    const part = (s: string) =>
      z[names.find((k) => k.toLowerCase() === shp.slice(0, -3).toLowerCase() + s) ?? '']
    if (!part('prj')) return { ...info, reason: 'HOLD_CRS' }
    check(part('shx') && part('dbf'), 'Missing shapefile index or attributes')
    info.wkt = Buffer.from(part('prj')).toString()
    check(/GDA2020_MGA_Zone_50/i.test(info.wkt) && /Meter/i.test(info.wkt), 'Unsupported projection')
    info.srid = 7850
    const fc = await shapefile.read(part('shp'), part('dbf'))
    info.layers = { outline: fc.features }
    const rev = fc.features[0]?.properties?.revision
    info.revision = rev
    if (expectedRevision && expectedRevision !== rev) info.reason = 'HOLD_REVISION'
    else {
      const a = await analyse(
        fc.features.map((f) => ({ geometry: f.geometry, role: 'works' })),
        info.srid,
      )
      info.areaM2 = a.areas.worksM2
    }
  } else if (['kml', 'kmz', 'geojson', 'json'].includes(ext)) {
    let geometries: Shape[] = []
    if (ext === 'kml' || ext === 'kmz') {
      const xml =
        ext === 'kmz'
          ? Buffer.from(
              Object.entries(extract(data)).find(([k]) => /\.kml$/i.test(k))?.[1] ?? [],
            ).toString()
          : text()
      check(!/<!DOCTYPE|<NetworkLink|<script|<href/i.test(xml), 'External references are disabled')
      const parser = new SaxesParser({ xmlns: true })
      let coords = false,
        buf = '',
        rings: Point[][] = []
      parser.on('opentag', (tag) => {
        if (tag.local === 'Polygon') rings = []
        if (tag.local === 'coordinates') {
          coords = true
          buf = ''
        }
      })
      parser.on('text', (s) => {
        if (coords) buf += s
      })
      parser.on('closetag', (tag) => {
        if (tag.local === 'coordinates') {
          coords = false
          rings.push(
            buf
              .trim()
              .split(/\s+/)
              .map((x) => x.split(',').slice(0, 2).map(Number) as Point),
          )
        }
        if (tag.local === 'Polygon') geometries.push({ type: 'Polygon', coordinates: rings })
      })
      parser.write(xml).close()
    } else {
      const geo = JSON.parse(text())
      check(!geo.crs, 'Legacy GeoJSON requires CRS review')
      geometries =
        geo.type === 'FeatureCollection'
          ? geo.features.map((f: any) => f.geometry)
          : [geo.geometry || geo]
    }
    check(geometries.length && geometries.length <= 5000)
    const convert = (c: any): any => {
      if (typeof c[0] !== 'number') return c.map(convert)
      check(
        c.length === 2 && c[0] > 110 && c[0] < 130 && c[1] < -10 && c[1] > -36,
        'Check WA longitude, latitude and dimensions',
      )
      return proj4('EPSG:4326', '+proj=utm +zone=50 +south +ellps=GRS80 +units=m', c)
    }
    info.layers = {
      outline: geometries.map((g) => ({
        geometry: { type: g.type, coordinates: convert(g.coordinates) },
        properties: {},
      })),
    }
    info.sourceSrid = 4326
    info.srid = 7850
    info.reason = 'HOLD_REVIEW'
  } else if (ext === 'csv') {
    info.fields = text()
      .split(/[\r\n]/)[0]
      .split(',')
    info.rows =
      text()
        .trim()
        .split(/[\r\n]+/).length - 1
    if (info.fields.includes('pdf_x_mm_from_left')) info.registration = register(text(), 0.25)
    info.reason = 'HOLD_REVIEW'
  } else if (['tif', 'tiff'].includes(ext)) {
    const t = await import('geotiff')
    const tif = await t.fromFile(file)
    try {
      const img = await tif.getImage()
      info.srid = img.getGeoKeys()?.ProjectedCSTypeGeoKey
      info.bounds = img.getBoundingBox()
      info.resolution = img.getResolution()
      info.width = img.getWidth()
      info.height = img.getHeight()
      info.noData = img.getGDALNoData()
    } finally {
      await tif.close()
    }
  } else throw Error('Unsupported file type')
  if (info.layers)
    info.counts = Object.fromEntries(
      Object.entries(info.layers as Layers).map(([k, v]) => [k, v.length]),
    )
  return info
}

// The project keeps a snapshot of each layer. Only the original verified package or
// the separately pinned training survey can establish a complete inventory.
function kitSource(p: Project) {
  const item = catalogue.cases.find((c) => c.id === p.caseId)
  if (!item) return
  const source = p.sources.find((s) => s.info.verifiedFixture === p.caseId || s.name === item.source)
  const path = dataPath(item)
  if (
    source &&
    (source.name === item.source || sourceIntact(p, source)) &&
    existsSync(path) &&
    source.hash === hash(readFileSync(path))
  )
    return path
}

// A saved house style may be restricted to a reviewed source package. Compare
// the original bytes and the in-memory layers before allowing it to be used.
export function standardSource(p: Project, plan: Plan) {
  const s = plan.standard
  if (!s) return
  const id = p.caseId
  check(
    (id === 'WB07' || id === 'MN00') && s.datasets.includes(id),
    'This print standard does not include the selected dataset.',
  )
  check(
    !plan.site && !plan.concept && !plan.disturbance && !plan.parcelIds,
    'This standard requires the supplied project boundary and design.',
  )
  check(
    !plan.survey || s.surveys.includes(plan.surveyRevision ?? 'S1'),
    'The selected survey is outside this print standard.',
  )
  const file = kitSource(p)
  const expected =
    id === 'WB07' ? wb.sha256 : 'bc9ed23dc1c112cbeb74cd05ffe88bf90d5d09f80f5c4f5101084b071231d0bc'
  check(
    file && hash(readFileSync(file)) === expected,
    'Check the approved source file before applying this standard.',
  )
  const original = gpkg(file)
  check(
    original.srid === p.srid &&
      Object.keys(original.layers).every(
        (k) => JSON.stringify(original.layers[k]) === JSON.stringify(p.layers[k]),
      ),
    'An approved map layer has changed.',
  )
  check(
    original.layers[plan.source] ||
      p.sources.some((src) => src.info.replacement?.layer === plan.source && sourceIntact(p, src)),
    'Select an inspected works revision.',
  )
}

export function sourceIntact(p: Project, source: Source) {
  const file = pathFor(p.id) + '/' + source.id
  return existsSync(file) && hash(readFileSync(file)) === source.hash
}

export function verifiedInventory(p: Project, plan: Plan, selected: Layers) {
  if (!plan.survey || !selected.survey_extent?.length || !selected.vegetation?.length) return false
  const base = kitSource(p)
  if (!base) return false
  const s2 = plan.surveyRevision === 'S2'
  const source = p.sources.find((s) => s.info.correctedSurvey === 'S2' && s.hash === s2Digest)
  if (s2 && (p.caseId !== 'MN00' || !source || !sourceIntact(p, source))) return false
  const evidence = gpkg(s2 ? pathFor(p.id) + '/' + source!.id : base)
  return (
    evidence.srid === p.srid &&
    ['survey_extent', 'vegetation'].every(
      (key) => JSON.stringify(evidence.layers[key]) === JSON.stringify(selected[key]),
    )
  )
}

export function replacementSite(p: Project) {
  if (
    !['MN00', 'WB07'].includes(p.caseId) ||
    !p.plan.basis ||
    p.plan.site ||
    p.plan.concept ||
    p.plan.disturbance
  )
    return false
  return (
    p.srid === 7850 &&
    verifiedInventory(
      p,
      p.plan,
      p.plan.surveyRevision === 'S2'
        ? { survey_extent: p.layers.survey_extent_s2, vegetation: p.layers.vegetation_s2 }
        : p.layers,
    )
  )
}

// Inspection only records the candidate. A second explicit action binds it to the plan.
export async function inspectPackage(p: Project, source: Source) {
  const { name, info, hash: digest } = source
  const layers: Layers = info.layers
  const keys = Object.keys(layers)
  if (p.caseId === 'CUSTOM' && !p.runs.length && !p.plan.site && !p.plan.disturbance) {
    const kit = catalogue.cases.find((c) => hash(readFileSync(dataPath(c))) === digest)
    if (kit) {
      p.layers = { ...layers }
      p.srid = info.srid
      p.caseId = kit.id
      if (kit.id === 'WB07') p.plan.waterWorks = true
      p.plan.survey = true
      info.verifiedFixture = kit.id
      info.sourceDate = fixtureDate(kit.id)
      return
    }
  }
  const decline = (reason: string, notice: string) => {
    info.reason = reason
    info.notice = notice
  }
  const layer = keys[0]
  const survey = digest === s2Digest
  if (!survey && (keys.length !== 1 || !/^works_[a-z]$/.test(layer)))
    return decline(
      'HOLD_REVIEW',
      'Only a single, identified works revision or a verified sample can be assigned for measurement.',
    )
  if (
    (p.caseId === 'WB07' || info.registeredDrawing) &&
    (p.caseId !== 'WB07' ||
      digest !== wb.drawing.sha256 ||
      !info.registeredDrawing ||
      (p.sources[0]?.hash !== wb.sha256 &&
        !p.sources.some((s) => s.hash === wb.sha256 && s.info.verifiedFixture === 'WB07')))
  )
    return decline(
      'HOLD_REGISTRATION',
      'Use the registered Wattlebend control drawing with its original WB07 site only.',
    )
  if (!replacementSite(p))
    return decline(
      'HOLD_SURVEY',
      'Confirm the sample site, survey and complete inventory before adding a revision.',
    )
  if (survey) {
    if (p.sources.some((s) => s.info.correctedSurvey))
      return decline('HOLD_REVISION', 'Survey S2 is already registered. Reopen the existing source.')
    info.correctedSurvey = 'S2'
    info.units = 'metres'
    return
  }
  if (info.srid !== p.srid || !info.validProfile)
    return decline('HOLD_CRS', 'A two-dimensional polygon in EPSG:7850 with metre units is required.')
  const revision = layer.slice(-1).toUpperCase()
  const feature = layers[layer][0]
  if (
    layers[layer].length !== 1 ||
    feature.geometry.type !== 'Polygon' ||
    feature.properties.data_kind !== 'synthetic' ||
    feature.properties.case_id !== p.caseId ||
    !info.sourceDate
  )
    return decline(
      'HOLD_REVIEW',
      'Check the source date, case and synthetic status. One MN00 works polygon is required.',
    )
  const fileRevision = name.match(/(?:^|\W|_)works[ _-]([a-z])(?=[_. -])/i)?.[1].toUpperCase()
  if (feature.properties.revision !== revision || (fileRevision && fileRevision !== revision))
    return decline(
      'HOLD_REVISION',
      'The file, layer and revision must agree. Request a corrected drawing.',
    )
  if (p.layers[layer] || p.sources.some((s) => s.info.replacement?.layer === layer))
    return decline(
      'HOLD_REVISION',
      'This revision already exists. Use the existing source or request a distinct revision.',
    )
  const a = await analyse(
    [
      ...p.layers.site.map((f) => ({ role: 'site', geometry: f.geometry })),
      { role: 'works', geometry: feature.geometry },
    ],
    p.srid,
  )
  if (a.reason === 'HOLD_OUTSIDE')
    return decline('HOLD_OUTSIDE', 'Verify the site and drawing with the designer.')
  if (info.registeredDrawing && Math.abs(a.areas.worksM2 - wb.drawing.works) > 0.001)
    return decline('HOLD_REVIEW', 'Check the CAD area and park exclusions.')
  info.replacement = {
    layer,
    revision,
    sourceDate: info.sourceDate,
    units: 'metres',
    areaM2: a.areas.worksM2,
  }
  info.canMeasure = true
}
