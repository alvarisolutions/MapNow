import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import {
  type Project,
  type Shape,
  type Point,
  type Plan,
  type Run,
  type Assessment,
  type Figure,
  sameSurvey,
  ids,
} from '../../packages/contracts'
import { standardSchema } from '../../packages/contracts/standards'
import { standardSource } from './data'
import { keysFor, visible } from '../../packages/contracts/layers'
import {
  check,
  now,
  save,
  pathFor,
  hash,
  verifiedInventory,
  sourceIntact,
  replacementSite,
} from './data'
import { analyse } from './db'
import { publish, scaleFor, sheetProfile } from './render'
import { z } from 'zod'
const polygon = z.object({
  type: z.enum(['Polygon', 'MultiPolygon']),
  coordinates: z.array(z.any()).min(1),
})
const figure = z.enum(ids as [Figure, ...Figure[]])
export const planSchema = z.object({
  revision: z.string().regex(/^[A-Z0-9-]{1,12}$/),
  source: z.string().regex(/^(works_[a-z]|earthworks|drawing)$/),
  survey: z.boolean(),
  surveyRevision: z.enum(['S1', 'S2']).optional(),
  basis: z.string().trim().max(300),
  figures: z
    .array(figure)
    .min(1)
    .max(5)
    .transform((x) => Array.from(new Set(x))),
  provider: z.enum(['available', 'print_denied', 'timeout', 'complete_empty']),
  standard: standardSchema.optional(),
  waterWorks: z.boolean().optional(),
  layouts: z.partialRecord(
    figure,
    z.object({
      title: z.string().trim().min(1).max(45).optional(),
      legend: z.enum(['left', 'right']).optional(),
      scale: z.number().optional(),
      paper: z.enum(['A3', 'A4']).optional(),
      portrait: z.boolean().optional(),
    }),
  ),
  site: polygon.optional(),
  disturbance: polygon.optional(),
  concept: z.boolean().optional(),
  parcelIds: z.array(z.string()).optional(),
})
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
export async function useSource(p: Project, sourceId: string, survey: boolean) {
  const item = p.sources.find((s) => s.id === sourceId)
  check(
    item && !item.info.reason && sourceIntact(p, item),
    'Check the inspected source version before continuing.',
  )
  check(replacementSite(p), 'Confirm the sample site and its verified inventory first.')
  if (p.caseId === 'WB07')
    check(!survey && item.info.registeredDrawing, 'Use the registered WB07 drawing.')
  const plan = { ...p.plan }
  const layers = { ...p.layers }
  if (survey) {
    check(
      item.info.correctedSurvey === 'S2',
      'A verified corrected survey with its complete inventory is required.',
    )
    layers.survey_extent_s2 = item.info.layers.survey_extent
    layers.vegetation_s2 = item.info.layers.vegetation
    plan.surveyRevision = 'S2'
    plan.survey = true
  } else {
    const replacement = item.info.replacement
    check(replacement, 'Select an inspected replacement drawing.')
    const { layer, revision } = replacement
    check(
      !layers[layer] || same(layers[layer], item.info.layers[layer]),
      'Revision already assigned to another drawing.',
    )
    layers[layer] = item.info.layers[layer]
    plan.source = layer
    plan.revision = revision
  }
  const next = { ...p, layers, plan }
  check(
    verifiedInventory(next, plan, visible(next, plan)),
    'Survey or inventory evidence is unavailable.',
  )
  await assess(next, plan)
  return save(next, 'Selected ' + (survey ? 'survey S2' : 'works ' + plan.revision) + ' · ' + item.name)
}

function checkSelection(p: Project, plan: Plan) {
  standardSource(p, plan)
  if (plan.surveyRevision === 'S2')
    check(p.layers.survey_extent_s2 && p.layers.vegetation_s2, 'Select verified survey S2 first.')
  if (!plan.disturbance && plan.source.startsWith('works_')) {
    check(plan.revision === plan.source.slice(-1).toUpperCase(), 'Design label mismatch')
    const file = p.sources.find((s) => s.info.replacement?.layer === plan.source)
    if (file)
      check(
        sourceIntact(p, file) && same(file.info.layers[plan.source], p.layers[plan.source]),
        'Reopen the registered works source before generating this revision.',
      )
    if (['MN00', 'WB07'].includes(p.caseId) && !['A', 'B', 'C'].includes(plan.revision))
      check(file, 'Select a verified replacement drawing for this revision.')
  }
}

// PostGIS can rotate the starting vertex of a ring when it unions the
// supplied works. Only skip the redundant difference for coordinate-identical
// polygons, including every exclusion. Never infer equality from a revision
// label or a rounded area. Any other geometry goes through the full overlay.
function sameFootprint(now?: Shape, prior?: Shape | null) {
  if (now?.type !== 'Polygon' || prior?.type !== 'Polygon') return false
  const a = now.coordinates as Point[][],
    b = prior.coordinates as Point[][]
  return (
    a.length === b.length &&
    a.length > 0 &&
    a.every((ring, i) => {
      const other = b[i]
      const n = ring.length - 1
      if (n < 3 || other.length !== ring.length || !same(ring[0], ring[n]) || !same(other[0], other[n]))
        return false
      const start = other.findIndex((p) => same(p, ring[0]))
      if (start < 0) return false
      return [1, -1].some((d) => ring.every((p, j) => same(p, other[(start + d * j + n) % n])))
    })
  )
}

export async function assess(p: Project, plan: Plan, old = p.runs.at(-1)): Promise<Assessment> {
  checkSelection(p, plan)
  const l = visible(p, plan)
  const features = ['site', 'works', 'survey_extent', 'vegetation', 'retention', 'envelope'].flatMap(
    (role) =>
      (l[role] || []).map((f) => ({
        role,
        geometry: f.geometry,
        code: f.properties.class_code,
        native: f.properties.is_native,
      })),
  )
  const unchanged = l.works?.length === 1 && sameFootprint(l.works[0].geometry, old?.shapes.works)
  if (old?.shapes.works && !unchanged)
    features.push({ role: 'old', geometry: old.shapes.works, code: null, native: null })
  const complete = verifiedInventory(p, plan, l)
  const a = await analyse(features, p.srid, complete)
  if (unchanged) {
    a.addedM2 = 0
    a.removedM2 = 0
    a.shapes.added = null
    a.shapes.removed = null
  }
  const issues: Assessment['holds'] = {}
  const conflict = !plan.basis && p.caseId === 'PW01'
  if (!plan.basis || !a.shapes.site)
    for (const id of ids) issues[id] = conflict ? 'HOLD_SITE_ID' : 'HOLD_SITE'
  if (!l.roads?.length) {
    issues.F01 ??= 'HOLD_CONTEXT'
    issues.F02 ??= 'HOLD_CONTEXT'
  }
  if (!l.works?.length) issues.F02 ??= 'HOLD_WORKS'
  if (plan.waterWorks && !l.works?.length) issues.F03 ??= 'HOLD_WORKS'
  if (plan.provider === 'print_denied') issues.F03 ??= 'HOLD_RIGHTS'
  if (
    !l.drainage ||
    plan.provider === 'timeout' ||
    (!l.wetlands && plan.provider !== 'complete_empty' && p.srid !== 28349)
  )
    issues.F03 ??= 'HOLD_PROVIDER'
  if (!complete) issues.F04 ??= 'HOLD_SURVEY'
  else if (a.invalidClass) issues.F04 ??= 'HOLD_CONDITION'
  if (plan.site || plan.disturbance || plan.concept) issues.F05 ??= 'HOLD_REVIEW'
  if (a.reason) issues.F05 ??= a.reason
  const affected = (id: Figure) => {
    if (!old?.ready.includes(id) || old.profile !== sheetProfile) return true
    const prev = old.plan
    if (
      !same(prev.standard, plan.standard) ||
      (id === 'F03' && !!prev.waterWorks !== !!plan.waterWorks) ||
      !same(prev.layouts[id], plan.layouts[id]) ||
      !same(prev.site, plan.site) ||
      prev.basis !== plan.basis
    )
      return true
    if (
      keysFor(p, plan, id).includes('works') &&
      (prev.source !== plan.source ||
        prev.revision !== plan.revision ||
        !same(plan.disturbance, prev.disturbance))
    )
      return true
    if (['F04', 'F05'].includes(id) && !sameSurvey(prev, plan)) return true
    return id === 'F03' && prev.provider !== plan.provider
  }
  const selected = plan.figures
  for (const id of selected) if (!issues[id] && !scaleFor(p, plan, id)) issues[id] = 'HOLD_SCALE'
  const held = selected.filter((id) => issues[id]),
    eligible = selected.filter((id) => !issues[id])
  const status = !selected.includes('F05')
    ? 'not_requested'
    : issues.F05
      ? 'withheld'
      : a.areas.overlapM2 === 0
        ? 'verified_zero'
        : 'calculated'
  if (status === 'withheld' || status === 'not_requested') {
    a.areas.classes = null
    a.areas.overlapM2 = null
    a.shapes.overlap = null
  }
  const prior = old?.areas.overlapM2
  return {
    areas: a.areas,
    shapes: a.shapes,
    holds: Object.fromEntries(held.map((id) => [id, issues[id]])),
    status,
    held,
    eligible,
    changes: {
      addedM2: a.addedM2,
      removedM2: a.removedM2,
      overlapM2:
        prior != null && a.areas.overlapM2 != null && sameSurvey(old!.plan, plan)
          ? a.areas.overlapM2 - prior
          : null,
      redrawn: eligible.filter(affected),
      reused: eligible.filter((id) => !affected(id)),
      previousIntact: !!old && intact(p, old),
      measurementsRecomputed: true,
    },
  }
}
export function intact(p: Project, r: Run) {
  return Object.entries(r.manifest).every(([key, h]) => {
    const f = pathFor(p.id) + '/' + r.id + '/' + key
    return existsSync(f) && hash(readFileSync(f)) === h
  })
}
export function returnedReview(p: Project, plan: Plan, reviewId?: string) {
  if (!reviewId) return
  const task = p.tasks.find((t) => t.id === reviewId)
  check(
    task && task.state === 'Returned for rerun' && plan.figures.includes(task.figure),
    'Select the returned review and include its figure in the new set.',
  )
  return task
}

export async function generate(
  p: Project,
  request: Plan,
  onlyTitle?: Figure,
  jobId?: string,
  reviewId?: string,
) {
  const plan = planSchema.parse(request)
  check(plan.provider === p.plan.provider, 'Provider version has changed')
  checkSelection(p, plan)
  const task = returnedReview(p, plan, reviewId)
  const old = p.runs.at(-1)
  if (!onlyTitle && old && same({ ...old.plan, layouts: {} }, { ...plan, layouts: {} })) {
    const edited = plan.figures.filter((id) => !same(plan.layouts[id], old.plan.layouts[id]))
    if (edited.length === 1 && old.ready.includes(edited[0])) {
      const id = edited[0]
      if (same({ ...old.plan.layouts[id], title: undefined }, { ...plan.layouts[id], title: undefined }))
        onlyTitle = id
    }
  }
  if (onlyTitle)
    check(
      old &&
        same({ ...old.plan, layouts: {} }, { ...plan, layouts: {} }) &&
        old.ready.includes(onlyTitle),
    )
  // A stale or incomplete source must never revive a previous total via title-only reuse.
  if (old?.profile !== sheetProfile) onlyTitle = undefined
  if (onlyTitle && plan.survey && !verifiedInventory(p, plan, visible(p, plan))) onlyTitle = undefined
  const a =
    onlyTitle && old
      ? {
          ...old,
          shapes: { ...old.shapes, added: null, removed: null },
          changes: {
            ...old.changes,
            addedM2: old.shapes.works ? 0 : null,
            removedM2: old.shapes.works ? 0 : null,
            overlapM2: old.areas.overlapM2 == null ? null : 0,
            redrawn: [onlyTitle],
            reused: old.ready.filter((id) => id !== onlyTitle),
            measurementsRecomputed: false,
            previousIntact: intact(p, old),
          },
        }
      : await assess(p, plan)
  const r: Run = {
    ...a,
    profile: sheetProfile,
    plan,
    id: jobId || randomUUID(),
    previous: old?.id,
    date: now(),
    manifest: {},
    ready: [],
    scales: {},
    origins: {},
  }
  if (task) {
    task.rerunId = r.id
    task.state = r.eligible.includes(task.figure) ? 'Rechecked' : 'Returned for rerun'
    task.events.push(
      r.date +
        ' · ' +
        task.figure +
        ' rechecked in run ' +
        r.id +
        (r.held.includes(task.figure) ? ' · Held' : ' · Ready'),
    )
  }
  await publish(p, r, old)
  p.plan = plan
  p.runs.push(r)
  save(p, 'Generated ' + r.ready.length + ' internal drafts · design ' + plan.revision)
  return r
}
export function refer(p: Project, r: Run, id: Figure, question: string) {
  check(r.plan.figures.includes(id) && question.trim())
  const task = {
    id: randomUUID(),
    runId: r.id,
    figure: id,
    discipline: ['F04', 'F05'].includes(id) ? 'ecology' : 'cartography',
    question,
    date: now(),
    events: [] as string[],
    state: 'Open',
  }
  p.tasks.push(task)
  save(p, 'Requested ' + task.discipline + ' review · ' + id)
  return task
}
