import { type Project, type Plan, type Layers, type Figure, type Assessment, type Shape } from './index'
export const palette: Record<string, [string, string, string, string?]> = {
  parcels: ['Parcels', '#a0a99b', 'none'],
  roads: ['Roads', '#fffef9', 'none'],
  wetlands: ['Wetlands', '#549aa9', '#93d7d9'],
  drainage: ['Drainage', '#3583b2', 'none'],
  vegetation: ['Vegetation condition', '#568755', '#7db878'],
  survey_extent: ['Survey extent', '#71579d', 'none', '7 5'],
  site: ['Site boundary', '#0d503f', 'none'],
  works: ['Development footprint', '#c45725', '#f8a369'],
  retention: ['Retention', '#2f75a4', '#acd2ec'],
  earthworks: ['Earthworks', '#9c5847', 'none', '7 4'],
  envelope: ['Envelope', '#614635', 'none', '6 3'],
  overlap: ['Native overlap', '#276634', '#389758'],
  gap: ['Survey gap', '#ac3426', '#fcad96'],
  added: ['Added land', '#125d89', '#80d7f5'],
  removed: ['Removed land', '#b84b2b', '#e68a77'],
}
export const colors: Record<string, string> = {
  excellent: '#29774c',
  very_good: '#58a461',
  good: '#91c77f',
  degraded: '#e4c47c',
  completely_degraded: '#cc916c',
  conservation: '#77b8d3',
  resource_enhancement: '#a7dde0',
  multiple_use: '#b0d8ca',
}
export const titleCase = (s: string) => s.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase())
export const figureKeys: Record<Figure, string[]> = {
  F01: ['parcels', 'roads', 'site'],
  F02: ['parcels', 'roads', 'earthworks', 'envelope', 'retention', 'works', 'site'],
  F03: ['roads', 'wetlands', 'drainage', 'site'],
  F04: ['roads', 'vegetation', 'survey_extent', 'site'],
  F05: ['vegetation', 'survey_extent', 'works', 'overlap', 'retention', 'site'],
}
export const one = (geometry?: Shape | null) => (geometry ? [{ geometry, properties: {} }] : [])
export function visible(p: Project, plan: Plan, a?: Assessment) {
  const l: Layers = { ...p.layers }
  if (plan.site) l.site = one(plan.site)
  l.works = plan.disturbance ? one(plan.disturbance) : l[plan.source] || []
  if (plan.surveyRevision === 'S2') {
    l.survey_extent = p.layers.survey_extent_s2
    l.vegetation = p.layers.vegetation_s2
  }
  if (!plan.survey) {
    delete l.vegetation
    delete l.survey_extent
  }
  if (plan.provider === 'timeout' || plan.provider === 'complete_empty') delete l.wetlands
  if (a) for (const k of ['gap', 'overlap', 'added', 'removed']) l[k] = one(a.shapes[k])
  return l
}
