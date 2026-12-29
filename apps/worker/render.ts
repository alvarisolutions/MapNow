import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'
import { mapMark } from '../../packages/brand/mark'
import { PDFDocument } from 'pdf-lib'
import { zipSync, strToU8 } from 'fflate'
import {
  bundleName,
  bounds,
  figures,
  hectares,
  holds,
  date,
  sameSurvey,
  surveyName,
  type Source,
  type Areas,
  type Figure,
  type Project,
  type Plan,
  type Point,
  type Run,
  type Shape,
} from '../../packages/contracts'
import build from '../../package.json'
import catalogue from '../../test-kit/fixtures/catalogue.json'
import { colors, palette, titleCase, visible, figureKeys } from '../../packages/contracts/layers'
import { pathFor, check, hash } from './data'
import { requestWorkspace } from './db'
const xml = (s: any) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const scales = [1000, 2000, 2500, 5000, 6000, 7500, 10000, 15000, 20000, 25000, 50000]
function frame(p: Project, plan: Plan, id: Figure) {
  const style = plan.layouts[id] || {}
  let [w, h] = style.paper === 'A4' ? [297, 210] : [420, 297]
  if (style.portrait) [w, h] = [h, w]
  const x = style.legend === 'left' ? 81 : 10,
    y = 25,
    width = w - 91,
    height = h - 59
  const l = visible(p, plan)
  const required = figureKeys[id].filter(
    (k) => !['roads', 'parcels', 'wetlands', 'drainage'].includes(k),
  )
  const [west, south, east, north] = bounds(required.flatMap((k) => (l[k] || []).map((f) => f.geometry)))
  const padding = id === 'F01' ? 1.8 : 1.12
  const min = padding * 1000 * Math.max((east - west) / width, (north - south) / height)
  const scale = scales.find((v) => v >= min && (!style.scale || v === style.scale))
  return { w, h, x, y, width, height, scale, style, centre: [(west + east) / 2, (south + north) / 2] }
}
export function scaleFor(p: Project, plan: Plan, id: Figure) {
  return frame(p, plan, id).scale
}
function bindings(p: Project, plan: Plan) {
  // Older local samples predate the verifiedFixture field. Their source has the kit's relative path.
  const path = catalogue.cases.find((c) => c.id === p.caseId)?.source
  const kit = p.sources.find((s) => s.info.verifiedFixture === p.caseId || s.name === path)
  const works = plan.disturbance
    ? undefined
    : p.sources.find((s) => s.info.replacement?.layer === plan.source) || kit
  const survey = !plan.survey
    ? undefined
    : surveyName(plan) === 'S2'
      ? p.sources.find((s) => s.info.correctedSurvey === 'S2')
      : kit
  return { kit, works, survey }
}
const sourceDate = (s: Source) =>
  s.info.sourceDate ||
  s.info.replacement?.sourceDate ||
  (s.info.verifiedFixture ? catalogue.fixtureDate : s.date)
const titleFor = (p: Project, plan: Plan, id: Figure) =>
  plan.layouts[id]?.title || (id === 'F03' && p.srid === 28349 ? 'Drainage' : figures[id])
function draw(p: Project, r: Run, id: Figure, sources: ReturnType<typeof bindings>) {
  const { w, h, x, y, width, height, scale, style, centre } = frame(p, r.plan, id)
  check(scale, 'Invalid scale')
  const legend = style.legend === 'left' ? 11 : w - 74
  const project = ([a, b]: Point) => [
    x + width / 2 + ((a - centre[0]) * 1000) / scale,
    y + height / 2 - ((b - centre[1]) * 1000) / scale,
  ]
  const path = (g: Shape) => {
    const line = (pts: Point[]) =>
      pts.length ? 'M' + pts.map((pt) => project(pt).join(',')).join(' L') : ''
    const poly = (rings: Point[][]) => rings.map((ring) => line(ring) + ' Z').join(' ')
    return g.type === 'Polygon'
      ? poly(g.coordinates)
      : g.type === 'MultiPolygon'
        ? g.coordinates.map(poly).join(' ')
        : g.type === 'MultiLineString'
          ? g.coordinates.map(line).join(' ')
          : line(g.coordinates)
  }
  const title = titleFor(p, r.plan, id)
  const label = (a: number, b: number, s: string, size = 3.4, bold = false, fill = '#183f34') =>
    `<text x="${a}" y="${b}" font-size="${size}" font-weight="${bold ? 700 : 400}" fill="${fill}">${xml(s)}</text>`
  const l = visible(p, r.plan, r)
  const legendRows = new Map<string, string>()
  let ink = '',
    annotations = ''
  for (const k of figureKeys[id])
    for (const f of l[k] || []) {
      const [name, stroke, base, dash] = palette[k]
      const cls = f.properties.class_code,
        fill = k === 'overlap' ? 'url(#native)' : k === 'works' ? 'url(#works)' : colors[cls] || base
      const d = path(f.geometry)
      if (!d) continue
      const line = k === 'roads' ? '#93998d' : stroke
      ink += `<path d="${d}" stroke="${line}" stroke-width="${k === 'site' || k === 'works' ? 1.05 : k === 'roads' ? 2 : 0.52}" stroke-dasharray="${dash || 'none'}" fill-rule="evenodd" fill="${fill}" fill-opacity="${k === 'works' ? 0.75 : 0.89}"/>`
      legendRows.set(
        cls
          ? titleCase(cls) + (k === 'vegetation' && f.properties.is_native === 0 ? ' (non-native)' : '')
          : name,
        ['roads', 'drainage', 'survey_extent'].includes(k)
          ? `<path d="M0 2h7" stroke="${line}" stroke-width="${k === 'roads' ? 1.7 : 0.7}" stroke-dasharray="${dash ? '2 1' : 'none'}"/>`
          : `<rect width="7" height="4" stroke="${line}" stroke-dasharray="${dash ? '2 1' : 'none'}" stroke-width=".5" fill="${fill}"/>`,
      )
      if (id === 'F01' && ['parcels', 'roads'].includes(k) && f.properties.label) {
        const [a, b, c, d] = bounds([f.geometry])
        let [px, py] = project([(a + c) / 2, (b + d) / 2])
        const vertical = d - b > 2 * (c - a)
        px = Math.max(x + 6, Math.min(px, x + width - 6))
        py = Math.max(y + 7, Math.min(py, y + height - 7))
        if (k === 'roads') {
          if (vertical) px -= 2.4
          else py += 3.7
        }
        annotations += `<g transform="translate(${px} ${py}) rotate(${vertical ? -90 : 0})" text-anchor="middle">${label(0, 1.1, f.properties.label, 3.2, true)}</g>`
      }
    }
  const bar = [1000, 500, 200, 100, 50, 25, 10].find((v) => (v * 1000) / scale <= width * 0.28)!
  const bw = (bar * 1000) / scale
  const legendItems = [...legendRows]
    .map(
      ([key, icon], i) =>
        `<g transform="translate(${legend} ${41 + i * 8})">${icon}${label(10, 3.3, key, 3.1)}</g>`,
    )
    .join('')
  const end = 44 + legendRows.size * 8
  let notes = ''
  if (id === 'F05') {
    notes =
      label(legend, end + 5, 'Evaluated footprint', 3.2, true) +
      label(legend, end + 11, hectares(r.areas.evaluatedM2)) +
      label(
        legend,
        end + 21,
        r.status === 'verified_zero' ? 'Potential overlap · verified zero' : 'Potential overlap',
        3.2,
        true,
      ) +
      label(legend, end + 28, hectares(r.areas.overlapM2), 4.8, true)
    Object.entries(r.areas.classes || {}).forEach(
      ([k, v], i) => (notes += label(legend, end + 36 + i * 5, titleCase(k) + '   ' + hectares(v), 3)),
    )
  }
  if (id === 'F03' && r.plan.provider === 'complete_empty')
    notes =
      label(legend, end + 6, 'Complete test coverage', 3.1) +
      label(legend, end + 12, 'No mapped wetlands returned', 3)
  if (id === 'F01') {
    notes =
      label(legend, end + 7, 'Locality · schematic', 3.6, true) +
      `<svg x="${legend}" y="${end + 11}" width="60" height="42" viewBox="${x - width} ${y - height} ${width * 3} ${height * 3}"><rect x="-500" y="-500" width="2000" height="2000" fill="#ebf0e5"/>${ink}<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="none" stroke="#bd532c" stroke-width="6"/></svg>`
  }
  const works = ['F02', 'F05'].includes(id)
  const hasSurvey = id === 'F04' || id === 'F05'
  const seq = String(p.runs.length + 1).padStart(3, '0')
  const sheetLabel = [
    p.code,
    id,
    ...(works ? ['Design ' + r.plan.revision] : []),
    'Sheet ' + seq,
    'Generated ' + date(r.date),
  ].join('  /  ')
  const credits = [
    'Synthetic ' + p.caseId,
    sources.kit ? 'Source ' + date(sourceDate(sources.kit)) : 'Concept drawing',
    ...(works && sources.works && sources.works !== sources.kit
      ? ['Works ' + date(sourceDate(sources.works))]
      : []),
    ...(hasSurvey
      ? [
          'Survey ' +
            surveyName(r.plan) +
            (sources.survey && sources.survey !== sources.kit
              ? ' ' + date(sourceDate(sources.survey))
              : ''),
        ]
      : []),
    'Test use only.',
  ].join(' · ')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Arial, DejaVu Sans, sans-serif">
 <defs>
 <pattern id="native" width="3.5" height="3.5" patternUnits="userSpaceOnUse" patternTransform="rotate(43)"><path d="M.5 0v3.5" stroke="#165c3b" stroke-width=".72"/></pattern>
 <pattern id="works" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-42)"><rect width="5" height="5" fill="#fdb788" fill-opacity=".28"/><path d="M.5 0v5" stroke="#c45725" stroke-width=".45"/></pattern>
 </defs>
 <rect width="${w}" height="${h}" fill="white"/>
 <rect x="10" y="6" width="${w - 20}" height=".8" fill="#116747"/>
 <rect x="${legend - 3}" y="25" width="67" height="${height}" fill="#f5f8f6"/>
 <rect x="${legend - 3}" y="25" width="67" height=".55" fill="#116747"/>
 <rect x="10" y="${h - 30}" width="${w - 20}" height=".35" fill="#9aaca3"/>
 <g transform="translate(${w - 53} ${h - 23.75}) scale(.14)">${mapMark()}</g>
 ${label(w - 41.8, h - 16, 'MapNow', 7, true, '#082f2d')}${label(w - 52.6, h - 10, 'SYNTHETIC TEST', 3.2, true, '#9b4025')}${label(10, 16, id + '   ' + title, Math.min(6, ((w - 103) / (title.length + 6)) * 1.65), true)}
 ${label(w - 87, 15, 'INTERNAL DRAFT', 5, true, '#9b4025')}
 <clipPath id="frame"><rect x="${x}" y="${y}" width="${width}" height="${height}"/></clipPath>
 <rect x="${x}" y="${y}" width="${width}" height="${height}" stroke="#9aaca3" stroke-width=".4" fill="#f2f5ef"/>
 <g clip-path="url(#frame)">${ink}${annotations}</g>
 ${label(legend, 34, 'Map key', 4.6, true)}${legendItems}${notes}
 <g transform="translate(${x + width - 12} 36)">${label(-1.4, 0, 'N', 4, true)}<path d="M0 2 L4 16 0 13 -4 16Z" fill="#163d32"/></g>
 <g transform="translate(${x + 5} ${y + height - 9})"><rect width="${bw}" height="2" fill="#193d31"/><rect x="${bw / 2}" width="${bw / 2}" height="2" stroke="#193d31" stroke-width=".3" fill="white"/>${label(0, -2, '0')}${label(bw - 6, -2, bar + ' m')}</g>
 ${label(10, h - 24, sheetLabel, Math.min(3.6, (1.65 * (w - 65)) / sheetLabel.length), true)}
 ${label(10, h - 17, '1:' + scale.toLocaleString('en-AU') + ' at ' + (style.paper || 'A3') + '   ·   ' + (p.srid === 7850 ? 'GDA2020 / MGA 50' : 'GDA94 / MGA 49') + '   ·   EPSG:' + p.srid + '   ·   metres')}
 ${label(10, h - 10, credits, Math.min(3.1, (1.8 * (w - 65)) / credits.length))}
 </svg>`
  const pilotFonts = requestWorkspace.getStore() && process.env.MAPNOW_PILOT_FONTS
  const png = new Resvg(
    pilotFonts ? svg.replace('Arial, DejaVu Sans, sans-serif', 'Inter, sans-serif') : svg,
    {
      fitTo: { mode: 'width', value: Math.round((w * 150) / 25.4) },
      font: pilotFonts
        ? {
            defaultFontFamily: 'Inter',
            loadSystemFonts: false,
            fontFiles: [pilotFonts + '/R.ttf', pilotFonts + '/B.ttf'],
          }
        : { defaultFontFamily: process.platform === 'win32' ? 'Arial' : 'DejaVu Sans' },
    },
  )
    .render()
    .asPng()
  check(png.readUInt32BE(16) > 1000, 'Insufficient image resolution')
  return { w, h, png, scale }
}
type Cell = string | number | null | undefined
function csv(rows: Cell[][]) {
  const escape = (cell: Cell) => {
    if (cell == null) return ''
    if (typeof cell === 'number') return String(cell) // Keep signed measurements numeric.
    const value = /^\s*[=+\-@]/.test(cell) ? "'" + cell : cell
    return /[",\r\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value
  }
  return rows.map((row) => row.map(escape).join(',')).join('\r\n')
}
const rule = 'postgis-v1'
const metricFigures: Record<Exclude<keyof Areas, 'classes'>, Figure> = {
  siteM2: 'F01',
  worksM2: 'F02',
  envelopeM2: 'F02',
  evaluatedM2: 'F05',
  exclusionM2: 'F05',
  retentionConflictM2: 'F05',
  gapM2: 'F05',
  overlapM2: 'F05',
}
function measurementTables(p: Project, r: Run, old: Run | undefined, set: number, sourceIds: string[]) {
  const areas: Cell[][] = [
    [
      'metric',
      'raw_m2',
      'status',
      'reason',
      'project_code',
      'project_id',
      'design',
      'set',
      'run_id',
      'figure',
      'class',
      'hectares',
      'previous_m2',
      'delta_m2',
      'previous_run_id',
      'rule',
      'source_ids',
      'works_layer',
      'survey',
    ],
  ]
  const changes: Cell[][] = [
    [
      'figure',
      'metric',
      'class',
      'previous_run_id',
      'run_id',
      'previous_design',
      'design',
      'previous_sheet',
      'sheet',
      'layers',
      'action',
      'reason',
    ],
  ]
  const surveyChanged = old && !sameSurvey(old.plan, r.plan)
  const change = (id: Figure, metric: string, cls: string, action: string, reason: string) => {
    const layers = figureKeys[id].map((k) => (k === 'works' ? r.plan.source : k))
    changes.push([
      id,
      metric,
      cls,
      old?.id,
      r.id,
      old?.plan.revision,
      r.plan.revision,
      old?.origins[id],
      r.origins[id],
      layers.join('|'),
      action,
      reason,
    ])
  }
  for (const id of new Set([...r.plan.figures, ...(old?.plan.figures ?? [])])) {
    if (!r.plan.figures.includes(id)) change(id, '', '', 'not_requested', 'Removed from request')
    else if (r.holds[id]) change(id, '', '', 'omitted', r.holds[id] + ' · ' + holds[r.holds[id]])
    else if (r.changes.reused.includes(id)) change(id, '', '', 'reused', 'Sheet inputs unchanged')
    else {
      const reasons = []
      if (!old?.ready.includes(id)) reasons.push('No previous ready sheet')
      else {
        if (old.plan.revision !== r.plan.revision && figureKeys[id].includes('works'))
          reasons.push('Works revision changed')
        if (surveyChanged && figureKeys[id].includes('survey_extent')) reasons.push('Survey changed')
        if (JSON.stringify(old.plan.layouts[id]) !== JSON.stringify(r.plan.layouts[id]))
          reasons.push('Print settings changed')
        if (id === 'F03' && old.plan.provider !== r.plan.provider) reasons.push('Context source changed')
      }
      change(id, '', '', 'redrawn', reasons.join(' | ') || 'Geometry or site confirmation changed')
    }
  }
  // Retain the original four leading columns for the kit's export reader. No previous
  // value or delta is meaningful for a withheld result or a different survey basis.
  const add = (id: Figure, key: string, value: number | null, prior?: number | null, cls = '') => {
    const overlap = key === 'overlapM2'
    const status = overlap ? r.status : value == null ? 'unavailable' : 'measured'
    const reason = overlap ? r.holds.F05 || '' : ''
    const comparable =
      value != null &&
      prior != null &&
      !(surveyChanged && id === 'F05') &&
      (!(overlap || cls) || r.changes.overlapM2 != null)
    const delta = comparable ? value - prior : null
    areas.push([
      key,
      value,
      status,
      reason,
      p.code,
      p.id,
      r.plan.revision,
      set,
      r.id,
      id,
      cls,
      value == null ? null : value / 10000,
      comparable ? prior : null,
      delta,
      old?.id,
      rule,
      sourceIds.join('|'),
      r.plan.source,
      surveyName(r.plan),
    ])
    const action = value == null ? status : r.changes.measurementsRecomputed ? 'recalculated' : 'reused'
    change(
      id,
      key,
      cls,
      action,
      reason || (surveyChanged && id === 'F05' ? 'Survey changed. No design-only delta.' : status),
    )
  }
  for (const key of Object.keys(metricFigures) as (keyof typeof metricFigures)[])
    add(metricFigures[key], key, r.areas[key], old?.areas[key])
  for (const [cls, value] of Object.entries(r.areas.classes || {}))
    add('F05', cls, value, old?.areas.classes?.[cls], cls)
  const { addedM2, removedM2 } = r.changes
  if (addedM2 != null && removedM2 != null && r.areas.worksM2 != null) {
    add('F02', 'addedM2', addedM2)
    add('F02', 'removedM2', removedM2)
    add('F02', 'sharedM2', r.areas.worksM2 - addedM2)
    add('F02', 'changedLandM2', addedM2 + removedM2)
  }
  return { areas: csv(areas), changes: csv(changes) }
}

export async function publish(p: Project, r: Run, old?: Run) {
  const sources = bindings(p, r.plan)
  const set = p.runs.length + 1
  const archive = bundleName(p, r, set)
  const available = r.status === 'calculated' || r.status === 'verified_zero'
  check(
    available === r.eligible.includes('F05') &&
      (available
        ? r.areas.overlapM2 != null &&
          r.areas.gapM2 === 0 &&
          (r.areas.overlapM2 === 0) === (r.status === 'verified_zero')
        : r.areas.overlapM2 == null && r.areas.classes == null && r.changes.overlapM2 == null),
    'Overlap evidence and figure status disagree',
  )
  const dir = pathFor(p.id) + '/' + r.id
  mkdirSync(dir, { recursive: true })
  const files: Record<string, Uint8Array> = {}
  const add = (key: string, bytes: Uint8Array | string) => {
    const data = typeof bytes === 'string' ? strToU8(bytes) : bytes
    writeFileSync(dir + '/' + key, data)
    files[key] = data
    r.manifest[key] = hash(data)
  }
  const full = await PDFDocument.create()
  const seq = String(set).padStart(3, '0')
  full.setTitle(archive.slice(0, -4))
  for (const id of r.eligible) {
    let pdf: Uint8Array, png: Uint8Array
    if (old && r.changes.reused.includes(id)) {
      check(r.changes.previousIntact && old.ready.includes(id))
      if (figureKeys[id].includes('works'))
        check(
          old.plan.revision === r.plan.revision && old.plan.source === r.plan.source,
          'Works revision changed',
        )
      if (figureKeys[id].includes('survey_extent')) check(sameSurvey(old.plan, r.plan), 'Survey changed')
      const get = (ext: string) =>
        readFileSync(
          pathFor(p.id) +
            '/' +
            old.id +
            '/' +
            Object.keys(old.manifest).find((k) =>
              k.endsWith('_' + id + '_' + old.origins[id] + '_DRAFT' + ext),
            ),
        )
      pdf = get('.pdf')
      png = get('.png')
      r.scales[id] = old.scales[id]
      r.origins[id] = old.origins[id]
    } else {
      const sheet = draw(p, r, id, sources)
      png = sheet.png
      const doc = await PDFDocument.create(),
        page = doc.addPage([(sheet.w * 72) / 25.4, (sheet.h * 72) / 25.4])
      page.drawImage(await doc.embedPng(png), { x: 0, y: 0, ...page.getSize() })
      pdf = await doc.save()
      r.scales[id] = sheet.scale
      r.origins[id] = seq
    }
    const parsed = await PDFDocument.load(pdf)
    check(parsed.getPageCount() === 1 && parsed.getPage(0).getWidth() > 500)
    const [page] = await full.copyPages(parsed, [0])
    full.addPage(page)
    const key = [p.code, r.plan.revision, seq, id, r.origins[id], 'DRAFT'].join('_')
    add(key + '.pdf', pdf)
    add(key + '.png', png)
    r.ready.push(id)
  }
  if (r.ready.length) {
    const mark = r.held.length ? 'INCOMPLETE · INTERNAL DRAFT' : 'INTERNAL DRAFT'
    const identity = [
      mark,
      'Synthetic test project · ' + p.name.replace(/[\r\n]+/g, ' ') + ' · ' + p.code,
      'Project ID ' + p.id,
      'Design ' + r.plan.revision + ' · Set ' + seq + ' · Survey ' + surveyName(r.plan),
      'Run ' + r.id,
      'Archive ' + archive,
      'Generated ' + r.date,
    ]
    const titles = Object.fromEntries(r.plan.figures.map((id) => [id, titleFor(p, r.plan, id)]))
    const active = [...new Set(Object.values(sources))].filter((s): s is Source => !!s)
    const sourceIds = active.map((s) => s.id)
    const linked = p.tasks.filter((t) => t.rerunId === r.id || t.runId === r.id)
    const issues = r.held.map((f) => 'Omitted ' + f + ' · ' + r.holds[f] + ' · ' + holds[r.holds[f]!])
    const originRuns = Object.fromEntries(
      r.ready.map((id) => [id, r.origins[id] === seq ? r.id : p.runs[Number(r.origins[id]) - 1].id]),
    )
    check(
      full.getPageCount() === r.ready.length && r.ready.length + r.held.length === r.plan.figures.length,
      'Sheet and omission counts disagree',
    )
    add('maps.pdf', await full.save())
    add(
      'index.txt',
      [
        ...identity,
        'Map sheets ' + r.ready.length + ' · Held ' + r.held.length,
        ...r.ready.map(
          (f) =>
            f +
            ' ' +
            titles[f].replace(/[\r\n]+/g, ' ') +
            ' · ' +
            (r.origins[f] === seq ? 'Rendered' : 'Reused') +
            ' · Sheet ' +
            r.origins[f],
        ),
        ...issues,
        'Native overlap status · ' + r.status,
      ].join('\r\n'),
    )
    const tables = measurementTables(p, r, old, set, sourceIds)
    add('areas.csv', tables.areas)
    add('changes.csv', tables.changes)
    add(
      'change-log.txt',
      [
        ...identity,
        'Previous run ' + (old?.id ?? 'None'),
        'Redrawn ' + (r.changes.redrawn.join(', ') || 'None'),
        'Reused ' + (r.changes.reused.join(', ') || 'None'),
        ...issues,
        'Measurements ' + (r.changes.measurementsRecomputed ? 'recomputed' : 'reused'),
        'Overlap change (m²) ' + (r.changes.overlapM2 ?? 'Unavailable'),
        ...(old && !sameSurvey(old.plan, r.plan)
          ? ['Survey basis changed. No design-only overlap change.']
          : []),
      ].join('\r\n'),
    )
    add(
      'review-summary.txt',
      [
        ...identity,
        'Snapshot at generation. Check Reviews for subsequent tasks and decisions.',
        'Sources · ' + (sourceIds.join(', ') || 'Concept drawing'),
        ...issues.map(
          (issue, i) => issue + ' · ' + (['F04', 'F05'].includes(r.held[i]) ? 'Ecology' : 'Cartography'),
        ),
        ...(r.areas.gapM2 ? ['Unsurveyed area (m²) ' + r.areas.gapM2] : []),
        ...linked.map(
          (t) => 'Task ' + t.id + ' · ' + t.figure + ' · ' + t.state + ' · Evidence run ' + t.runId,
        ),
        'Report author · ' +
          (available
            ? 'Check current and historical claims against this set.'
            : 'No current overlap value. Review earlier claims without proposing a replacement.'),
        'Consultant · Check source dates, site, revision, labels and print scale. Internal use only.',
      ].join('\r\n'),
    )
    add(
      'manifest.json',
      JSON.stringify(
        {
          mark,
          synthetic: true,
          archive,
          set,
          setVersion: seq,
          design: r.plan.revision,
          runId: r.id,
          previousRunId: old?.id ?? null,
          projectId: p.id,
          projectName: p.name,
          projectCode: p.code,
          author: p.lead,
          plan: r.plan,
          survey: surveyName(r.plan),
          sourceBindings: {
            context: sources.kit?.id,
            works: sources.works?.id,
            survey: sources.survey?.id,
          },
          sources: active.map((s) => ({
            id: s.id,
            name: s.name,
            hash: s.hash,
            date: sourceDate(s),
            grant: 'synthetic test use',
          })),
          crs: 'EPSG:' + p.srid,
          transformations: [],
          rule,
          profile: 'schematic-v1',
          software: {
            mapnow: build.version,
            renderer: build.dependencies['@resvg/resvg-js'],
            node: process.version,
          },
          date: r.date,
          figures: titles,
          ready: r.ready,
          overlapStatus: r.status,
          overlapM2: r.areas.overlapM2,
          gapM2: r.areas.gapM2,
          overlapChangeM2: r.changes.overlapM2,
          reviewIds: linked.map((t) => t.id),
          omissions: r.holds,
          scales: r.scales,
          origins: r.origins,
          originRuns,
          files: r.manifest,
        },
        null,
        2,
      ),
    )
    for (const [file, digest] of Object.entries(r.manifest))
      check(hash(readFileSync(dir + '/' + file)) === digest, 'Draft file does not match manifest')
    const zip = zipSync(files, { level: 0 })
    add(archive, zip)
  }
}
