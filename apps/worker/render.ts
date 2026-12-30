import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { PDFDocument, PDFDict, PDFName, PDFRef } from 'pdf-lib'
import { draw, titleFor, sheetProfile } from './sheet'
export { scaleFor, sheetProfile } from './sheet'
import { mapIllustration, lotSketch } from '../../packages/contracts/redwood'
import { zipSync, strToU8 } from 'fflate'
import {
  bundleName,
  holds,
  date,
  sameSurvey,
  surveyName,
  type Source,
  type Areas,
  type Figure,
  type Project,
  type Plan,
  type Run,
} from '../../packages/contracts'
import build from '../../package.json'
import { catalogue } from '../../packages/training/catalogue'
import { figureNumber } from '../../packages/contracts/standards'
import { keysFor, visible } from '../../packages/contracts/layers'
import { pathFor, check, hash } from './data'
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
function credits(p: Project, r: Run, id: Figure, sources: ReturnType<typeof bindings>) {
  const works = keysFor(p, r.plan, id).includes('works')
  const survey = keysFor(p, r.plan, id).includes('survey_extent')
  return [
    'Synthetic ' + p.caseId,
    sources.kit ? 'Source ' + date(sourceDate(sources.kit)) : 'Concept drawing',
    ...(works && sources.works && sources.works !== sources.kit
      ? ['Works ' + date(sourceDate(sources.works))]
      : []),
    ...(survey && sources.survey && sources.survey !== sources.kit
      ? ['Survey ' + date(sourceDate(sources.survey))]
      : []),
    'Test use only',
  ]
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
    const layers = keysFor(p, r.plan, id).map((k) => (k === 'works' ? r.plan.source : k))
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
        if (old.profile !== sheetProfile) reasons.push('Print profile changed')
        if (JSON.stringify(old.plan.standard) !== JSON.stringify(r.plan.standard))
          reasons.push('Consultancy standard changed')
        if (id === 'F03' && !!old.plan.waterWorks !== !!r.plan.waterWorks)
          reasons.push('Works overlay changed')
        if (old.plan.revision !== r.plan.revision && keysFor(p, r.plan, id).includes('works'))
          reasons.push('Works revision changed')
        if (surveyChanged && keysFor(p, r.plan, id).includes('survey_extent'))
          reasons.push('Survey changed')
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
  const data = visible(p, r.plan, r)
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
  let plate: PDFRef | undefined
  for (const id of r.eligible) {
    let pdf: Uint8Array, png: Uint8Array
    if (old && r.changes.reused.includes(id)) {
      check(r.changes.previousIntact && old.ready.includes(id))
      check(
        old.profile === sheetProfile &&
          JSON.stringify(old.plan.standard) === JSON.stringify(r.plan.standard) &&
          (id !== 'F03' || !!old.plan.waterWorks === !!r.plan.waterWorks),
        'Drawing standard changed',
      )
      if (keysFor(p, r.plan, id).includes('works'))
        check(
          old.plan.revision === r.plan.revision && old.plan.source === r.plan.source,
          'Works revision changed',
        )
      if (keysFor(p, r.plan, id).includes('survey_extent'))
        check(sameSurvey(old.plan, r.plan), 'Survey changed')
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
      const sheet = await draw(p, r, id, credits(p, r, id, sources))
      png = sheet.png
      pdf = sheet.pdf
      r.scales[id] = sheet.scale
      r.origins[id] = seq
    }
    const parsed = await PDFDocument.load(pdf)
    check(parsed.getPageCount() === 1 && parsed.getPage(0).getWidth() > 500)
    const [page] = await full.copyPages(parsed, [0])
    // Copy the shared background once per compiled PDF. Each individual
    // PDF remains self contained. Only profile-matched sheets are reused.
    const images = page.node.Resources()?.lookup(PDFName.of('XObject'), PDFDict)
    const keyAerial = PDFName.of('Aerial'),
      ref = images?.get(keyAerial)
    if (images && ref instanceof PDFRef) {
      if (plate && ref !== plate) {
        images.set(keyAerial, plate)
        full.context.delete(ref)
      } else plate = ref
    }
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
          profile: r.profile,
          sheetIndex: r.ready.map((id) => ({
            id,
            figure: figureNumber(r.plan.standard, id),
            title: titleFor(p, r.plan, id),
            layers: keysFor(p, r.plan, id).filter((k) => data[k]?.length),
            origin: r.origins[id],
          })),
          print: { dpi: 300, text: 'Embedded Inter', geometry: 'PDF vector' },
          illustration: mapIllustration(p)
            ? {
                image: 'Fictional AI aerial, orientation only',
                sha256: mapIllustration(p)!.sha256,
                lots:
                  r.ready.some((id) => keysFor(p, r.plan, id).includes('works')) &&
                  lotSketch(p, r.plan).length
                    ? {
                        label: 'Illustrative subdivision only',
                        sha256: hash(JSON.stringify(lotSketch(p, r.plan))),
                      }
                    : undefined,
                usedForAnalysis: false,
              }
            : undefined,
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
