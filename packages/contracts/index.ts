export const figures = {
  F01: 'Site location',
  F02: 'Development footprint',
  F03: 'Wetlands and drainage',
  F04: 'Vegetation condition',
  F05: 'Potential clearing',
} as const
export type Figure = keyof typeof figures
export const ids = Object.keys(figures) as Figure[]
export const holds: Record<string, string> = {
  HOLD_SITE_ID: 'Lot identifiers disagree. Confirm the boundary against a project record.',
  HOLD_SITE: 'Confirm a valid site and record its basis.',
  HOLD_WORKS: 'Select a registered disturbance footprint.',
  HOLD_OUTSIDE: 'The disturbance extends beyond the site. Review the boundary.',
  HOLD_EXCLUSION: 'Check exclusions against the selected disturbance.',
  HOLD_SURVEY: 'Select survey limits and a complete field inventory.',
  HOLD_SURVEY_GAP: 'Part of the footprint is outside the survey. Request ecological review.',
  HOLD_CONDITION: 'Review missing or conflicting field classes.',
  HOLD_NATIVE: 'Native status is unresolved. Check the inventory.',
  HOLD_RETENTION: 'Proposed retention intersects the disturbance. Resolve the conflict.',
  HOLD_CONTEXT: 'A permitted context layer is required.',
  HOLD_RIGHTS: 'The provider has withdrawn print rights. Select a permitted source.',
  HOLD_PROVIDER: 'Wetland records are unavailable. Retry the provider before drawing a conclusion.',
  HOLD_REVIEW: 'This drawing needs specialist review before measurement.',
  HOLD_SCALE: 'The required features do not fit this scale. Use automatic scale or a larger sheet.',
  HOLD_CRS: 'Confirm the source projection before use.',
  HOLD_REVISION: 'The file revision differs from the request.',
  HOLD_REGISTRATION: 'Register the drawing against trusted control points.',
  HOLD_DWG: 'Native DWG is blocked pending an approved converter and version checks.',
}
export type Point = [number, number]
export type Shape = { type: string; coordinates: any }
export type Feature = { geometry: Shape; properties: Record<string, any> }
export type Layers = Record<string, Feature[]>
export type Layout = {
  title?: string
  scale?: number
  legend?: 'left' | 'right'
  paper?: 'A3' | 'A4'
  portrait?: boolean
}
export type Plan = {
  revision: string
  figures: Figure[]
  survey: boolean
  surveyRevision?: 'S1' | 'S2'
  basis: string
  source: string
  standard?: import('./standards').Standard
  waterWorks?: boolean
  layouts: Partial<Record<Figure, Layout>>
  provider: string
  site?: Shape
  disturbance?: Shape
  concept?: boolean
  parcelIds?: string[]
}
export type Areas = {
  siteM2: number | null
  worksM2: number | null
  envelopeM2: number | null
  evaluatedM2: number | null
  exclusionM2: number | null
  retentionConflictM2: number | null
  gapM2: number | null
  overlapM2: number | null
  classes: Record<string, number> | null
}
export type Assessment = {
  areas: Areas
  shapes: Record<string, Shape | null>
  holds: Partial<Record<Figure, string>>
  status: 'calculated' | 'verified_zero' | 'withheld' | 'not_requested'
  eligible: Figure[]
  held: Figure[]
  changes: {
    addedM2: number | null
    removedM2: number | null
    overlapM2: number | null
    redrawn: Figure[]
    reused: Figure[]
    previousIntact: boolean
    measurementsRecomputed: boolean
  }
}
export type Run = Assessment & {
  profile?: string
  id: string
  date: string
  plan: Plan
  previous?: string
  ready: Figure[]
  manifest: Record<string, string>
  scales: Partial<Record<Figure, number>>
  origins: Partial<Record<Figure, string>>
}
export type Task = {
  id: string
  runId: string
  rerunId?: string
  figure: Figure
  discipline: string
  question: string
  date: string
  events: string[]
  state: string
}
export type Source = { id: string; name: string; hash: string; date: string; info: Record<string, any> }
export type Project = {
  id: string
  code: string
  name: string
  lead: string
  caseId: string
  srid: number
  version: number
  date: string
  archived: boolean
  studio: boolean
  layers: Layers
  plan: Plan
  runs: Run[]
  tasks: Task[]
  sources: Source[]
  accepted: string[]
  events: { at: string; message: string }[]
  decisions: Record<string, string>
  reference?: Record<string, any>
}
export const surveyName = (plan: Plan) => (plan.survey ? (plan.surveyRevision ?? 'S1') : 'None')

export const sameSurvey = (a: Plan, b: Plan) => surveyName(a) === surveyName(b)

export function bundleName(p: Project, r: Run, set: number) {
  const status = r.held.length ? 'INCOMPLETE_DRAFT' : 'DRAFT'
  return [p.code, r.plan.revision, String(set).padStart(3, '0'), 'R' + r.id, status].join('_') + '.zip'
}

export const num = (m2: number) =>
  ((Math.sign(m2) * Math.round(Math.abs(m2) / 100 + 1e-9)) / 100).toFixed(2)
export const hectares = (m2: number | null | undefined) =>
  m2 == null
    ? 'Withheld'
    : Math.abs(m2) > 0 && Math.abs(m2) < 50
      ? m2.toLocaleString('en-AU', { maximumSignificantDigits: 4 }) + ' m²'
      : num(m2) + ' ha'
export const date = (d: string) =>
  new Intl.DateTimeFormat('en-AU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Australia/Perth',
  }).format(new Date(d))
export function points(shape?: Shape | null): Point[] {
  if (!shape) return []
  const collect = (arr: any): Point[] =>
    typeof arr[0] === 'number' ? [arr as Point] : arr.flatMap(collect)
  return collect(shape.coordinates)
}
export function bounds(shapes: Shape[]) {
  const p = shapes.flatMap(points)
  if (!p.length) throw Error('No drawable features')
  return p.reduce(
    ([w, s, e, n], [x, y]) => [Math.min(w, x), Math.min(s, y), Math.max(e, x), Math.max(n, y)],
    [Infinity, Infinity, -Infinity, -Infinity],
  )
}
export function polygon(rings: Point[][]): Shape {
  return { type: 'Polygon', coordinates: rings.map((r) => [...r, r[0]]) }
}
export function propose(text: string, plan: Plan, duplicate?: string) {
  const rev = text.match(/\b(?:rev(?:ision)?|design|use|works)\s*([a-z])\b/i)?.[1]?.toUpperCase()
  const matched = ids.filter((id, i) =>
    new RegExp(
      id +
        '\\b|' +
        [
          'locality|location',
          'development|footprint',
          'wetland|drainage',
          'condition',
          'clearing|overlap|native vegetation',
        ][i],
      'i',
    ).test(text),
  )
  return {
    revision: rev || plan.revision,
    figures: /\ball\b/i.test(text)
      ? ids
      : /\b(change[ds]?|compare|same set)\b/i.test(text)
        ? plan.figures
        : matched.length
          ? matched
          : plan.figures,
    survey:
      text.match(/survey\s+(S\d+)\b/i)?.[1]?.toUpperCase() ?? (plan.survey ? surveyName(plan) : null),
    autoSubmitted: false,
    needsChoice: !!rev && duplicate === rev,
  }
}
