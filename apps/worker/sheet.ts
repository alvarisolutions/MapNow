import { PrintPage } from './print-page'
import {
  bounds,
  date,
  figures,
  hectares,
  surveyName,
  type Figure,
  type Project,
  type Plan,
  type Point,
  type Run,
  type Shape,
} from '../../packages/contracts'
import { figureNumber } from '../../packages/contracts/standards'
import { colors, keysFor, palette, titleCase, visible } from '../../packages/contracts/layers'
import { mapIllustration, lotSketch, mapName } from '../../packages/contracts/redwood'
import { check } from './data'

export const sheetProfile = 'vector-draft-v3'
const scales = [1000, 1500, 2000, 2500, 3000, 5000, 6000, 7500, 10000, 15000, 20000, 25000, 50000]
const white = '#ffffff',
  ink = '#112d30',
  muted = '#415d5b',
  green = '#006450',
  light = '#a8b9b4'
const rust = '#9d3821',
  paper = '#f1f5f2'
type XY = (v: Point) => Point
type Paths = Point[][]
const box = (x: number, y: number, w: number, h: number): Paths => [
  [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ],
]
const rows = (g: Shape, xy: XY): Paths => {
  const paths: Paths =
    g.type === 'Polygon' || g.type === 'MultiLineString'
      ? g.coordinates
      : g.type === 'MultiPolygon'
        ? g.coordinates.flat()
        : g.type === 'LineString'
          ? [g.coordinates]
          : []
  return paths.filter((l) => l.length).map((l) => l.map(xy))
}
const isLine = (k: string) => ['roads', 'drainage', 'lots'].includes(k)
const pretty = (v: number) => v.toLocaleString('en-AU')
const crs = (p: Project) =>
  p.srid === 7850 ? 'GDA2020 / MGA zone 50' : p.srid === 28349 ? 'GDA94 / MGA zone 49' : 'EPSG ' + p.srid
export const titleFor = (p: Project, plan: Plan, id: Figure) =>
  plan.layouts[id]?.title || (id === 'F03' && p.srid === 28349 ? 'Drainage' : figures[id])

function frame(p: Project, plan: Plan, id: Figure) {
  const style = plan.layouts[id] || {}
  let [w, h] = style.paper === 'A4' ? [297, 210] : [420, 297]
  if (style.portrait) [w, h] = [h, w]
  const portrait = !!style.portrait
  const rail = portrait ? (w - 14) / 3 : w < 400 ? 64 : 72
  const left = style.legend === 'left'
  const x = portrait ? 13 : left ? rail + 16 : 13,
    y = 13,
    width = portrait ? w - 26 : w - rail - 29
  const height = portrait ? (w === 210 ? 135 : 220) : h - 57,
    legend = left ? 7 : w - rail - 7
  const l = visible(p, plan)
  const wb = p.caseId === 'WB07'
  const required = (
    wb && !plan.site && !plan.disturbance
      ? id === 'F04' || id === 'F05'
        ? ['site', 'survey_extent']
        : ['site']
      : keysFor(p, plan, id)
  ).filter((k) => !['roads', 'parcels', 'wetlands', 'drainage'].includes(k))
  let [west, south, east, north] = bounds(required.flatMap((k) => (l[k] || []).map((f) => f.geometry)))
  const padding = wb
    ? id === 'F01' || id === 'F03'
      ? style.paper === 'A4' && portrait
        ? 1.34
        : 1.3
      : 1.045
    : id === 'F01'
      ? style.paper === 'A4'
        ? 1.5
        : 1.68
      : id === 'F03'
        ? 1.22
        : 1.13
  const min = padding * 1000 * Math.max((east - west) / width, (north - south) / height)
  const standards = wb ? [1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, ...scales.slice(5)] : scales
  const scale = standards.find((v) => v >= min && (!style.scale || v === style.scale))
  if (wb && scale && !plan.site && !plan.disturbance) {
    // Keep the western wetland label and eastern road bend inside their frames.
    const span = (width * scale) / 1000
    const centre =
      401500 +
      (id === 'F03' ? Math.min(0, span / 2 - 448) : id === 'F01' ? Math.max(0, 448 - span / 2) : 0)
    const offset = centre - (west + east) / 2
    west += offset
    east += offset
    if (id === 'F04' || id === 'F05') {
      const adjust = 6458600 - (north + south) / 2
      north += adjust
      south += adjust
    }
  }
  return { w, h, x, y, width, height, legend, rail, scale, style, west, south, east, north }
}
export function scaleFor(p: Project, plan: Plan, id: Figure) {
  return frame(p, plan, id).scale
}

const codeLabel: Record<string, string> = {
  major_non_perennial: 'Major seasonal drainage',
  minor_non_perennial: 'Minor seasonal drainage',
  conservation: 'Conservation wetland',
  resource_enhancement: 'Resource enhancement',
  multiple_use: 'Multiple use wetland',
  good: 'Good',
  degraded: 'Degraded',
  excellent: 'Excellent',
  very_good: 'Very good',
  completely_degraded: 'Completely degraded',
}
const special: Record<string, string> = {
  lots: 'Illustrative lot layout',
  parcels: 'Parcel boundary',
  roads: 'Road centreline',
  overlap: 'Native overlap',
  works: 'Development footprint',
  unmapped: 'Outside survey',
  survey_extent: 'Survey limit',
}
const water: Record<string, string> = {
  conservation: '#408abf',
  resource_enhancement: '#4ab6ab',
  multiple_use: '#b8cce9',
}
const veg: Record<string, string> = {
  excellent: '#006943',
  very_good: '#379761',
  good: '#88c657',
  degraded: '#f1b358',
  completely_degraded: '#d16d4e',
}

function pointSymbol(pg: PrintPage, k: string, x: number, y: number, radius = 1.75) {
  if (k === 'trees') {
    const ring = Array.from({ length: 24 }, (_, i): Point => [
      x + radius * Math.cos((i * Math.PI) / 12),
      y + radius * Math.sin((i * Math.PI) / 12),
    ])
    pg.path([ring], true, { fill: '#ffe99f', stroke: '#452b50', width: 0.53 })
    pg.line(x - radius * 0.52, y, x + radius * 0.52, y, '#452b50', 0.32)
    pg.line(x, y - radius * 0.52, x, y + radius * 0.52, '#452b50', 0.32)
  } else {
    pg.rect(x - radius, y - radius, radius * 2, radius * 2, {
      fill: white,
      stroke: '#293e82',
      width: 0.53,
    })
    pg.rect(x - 0.55, y - 0.55, 1.1, 1.1, { fill: '#293e82' })
  }
}
function symbol(
  pg: PrintPage,
  k: string,
  paths: Paths,
  cls: string,
  legend: boolean,
  aerial: boolean,
  style?: Plan['standard'],
  overlay = false,
  wb = false,
) {
  if (!paths.length) return
  const closed =
    !isLine(k) && (!legend || !['survey_extent', 'parcels', 'envelope', 'earthworks'].includes(k))
  const line = (stroke: string, width: number, dash?: string, alpha?: number) =>
    pg.path(paths, closed, { stroke, width, dash, alpha })
  const fill = (fill: string, alpha: number) =>
    pg.path(paths, closed, { fill, alpha: legend ? 1 : alpha })
  switch (k) {
    case 'site':
      line(white, 1.9)
      line(style?.boundary || '#be2838', 0.92)
      break
    case 'parcels':
      line(white, 0.82)
      line('#353f46', 0.25)
      break
    case 'roads':
      if (!aerial) {
        line('#7b8585', 1.95)
        line(white, 1.37)
      } else {
        line(white, 0.74, undefined, 0.7)
        line('#596467', 0.23)
      }
      break
    case 'works':
      if (!overlay) fill('#ffdb5c', 0.46)
      line(white, overlay ? 1.26 : 1.48)
      line(
        style?.works || '#a64b04',
        overlay ? 0.71 : 0.85,
        style?.symbol === 'dashed' || (!style && overlay) ? '4 1.45' : undefined,
      )
      break
    case 'open_space':
      fill('#a4cf84', 0.89)
      line('#285d43', 0.35)
      break
    case 'streets':
      fill('#fffdf6', 0.88)
      line('#555c64', 0.23)
      break
    case 'trees':
    case 'quadrats': {
      const [a, , c] = paths[0]
      pointSymbol(pg, k, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, Math.min(1.66, 0.39 * (c[1] - a[1])))
      break
    }
    case 'lots':
      line('#343b3e', 0.24, undefined, 0.88)
      break
    case 'vegetation':
      fill(
        wb && cls === 'completely_degraded' ? '#e3c6a6' : veg[cls] || colors[cls] || '#8dbb81',
        wb && cls === 'completely_degraded' ? 0.58 : 0.76,
      )
      line('#42604a', 0.35)
      break
    case 'wetlands':
      fill(water[cls] || '#a4c8ed', 0.71)
      line('#235981', 0.43)
      break
    case 'survey_extent':
      line(white, 1.04, '3.8 1.8')
      line('#4b3b90', 0.63, '3.8 1.8')
      break
    case 'unmapped':
      fill('#ede8fb', 0.51)
      pg.hatch(paths, '#7367a1', 4.1, 0.28, true)
      break
    case 'overlap':
      pg.hatch(paths, '#084935', 3.05, 0.52)
      line('#073d31', 0.62)
      break
    case 'drainage': {
      const major = cls !== 'minor_non_perennial'
      line(white, major ? 1.48 : 1.11)
      line('#005ca4', major ? 0.92 : 0.59, major ? '5 1.3 1.1 1.3' : '2 1.4')
      break
    }
    case 'retention':
      fill('#b2e4ea', 0.35)
      line('#135897', 0.8, '4 2')
      break
    default:
      line(palette[k]?.[1] || ink, 0.54, '3 1.7')
  }
}
function border(
  pg: PrintPage,
  x: number,
  y: number,
  width: number,
  height: number,
  e: number,
  n: number,
  m: number,
) {
  const pitch =
    [10, 20, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000].find((v) => v / m >= 37) || 20000
  const opt = { colour: muted, align: 'centre' as const }
  for (let a = Math.ceil(e / pitch) * pitch; a < e + m * width; a += pitch) {
    const u = x + (a - e) / m
    if (u < x + 10 || u > x + width - 10) continue
    pg.line(u, y - 1.2, u, y + 1.4, ink)
    pg.line(u, y + height - 1.4, u, y + height + 1.15, ink)
    pg.label(u, y - 2.44, a + ' E', 2.88, opt)
    pg.label(u, y + height + 4.55, a + ' E', 2.88, opt)
  }
  for (let b = Math.floor(n / pitch) * pitch; b > n - m * height; b -= pitch) {
    const v = y + (n - b) / m
    if (v < y + 10 || v > y + height - 10) continue
    pg.line(x - 1.2, v, x + 1.4, v, ink)
    pg.line(x + width - 1.4, v, x + width + 1.2, v, ink)
    pg.label(x - 2.28, v, b + ' N', 2.88, { ...opt, angle: -90 })
    pg.label(x + width + 4.33, v, b + ' N', 2.88, { ...opt, angle: -90 })
  }
  pg.rect(x, y, width, height, { stroke: ink, width: 0.45 })
}

function footer(
  pg: PrintPage,
  p: Project,
  r: Run,
  id: Figure,
  title: string,
  scale: number,
  credits: string[],
  aerial: boolean,
) {
  const { w, h } = pg
  const y = h - 36,
    slim = w < 260,
    end = w - 7,
    fig = end - (slim ? 20 : 32),
    info = fig - (slim ? 58 : 77)
  const text = slim ? 44 : w < 400 ? 57 : 68
  const meta = { colour: muted, max: fig - info - 8 }
  const standard = r.plan.standard
  const sub = { bold: true, colour: standard?.header || green, max: info - text - 8 }
  const paperSize = r.plan.layouts[id]?.paper || 'A3'
  const seq = String(p.runs.length + 1).padStart(3, '0')
  const design = keysFor(p, r.plan, id).includes('works')
  const survey = id === 'F04' || id === 'F05'
  const revision = [
    p.code,
    ...(design
      ? [(p.caseId === 'WB07' && !r.plan.disturbance ? 'WB-214  /  ' : '') + 'Design ' + r.plan.revision]
      : []),
    ...(survey ? ['Survey ' + surveyName(r.plan)] : []),
    'Sheet ' + seq,
  ].join('   /   ')
  pg.rect(7, y, end - 7, 29, { stroke: ink, width: 0.42 })
  for (const a of [text, info, fig]) pg.line(a, y, a, y + 29, ink, 0.31)
  const mark = slim ? 8 : 12.3
  pg.image(slim ? 9 : 11, y + (slim ? 6 : 3.4), mark, mark, 'Mark')
  if (standard) {
    const name = standard.company
    const words = name.split(' ')
    const split = words
      .slice(1)
      .map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
      .sort((a, b) => Math.max(...a.map((t) => t.length)) - Math.max(...b.map((t) => t.length)))[0]
    const lines = split && name.length > 11 ? split : [name]
    lines.forEach((line, i) =>
      pg.label(
        (slim ? 9 : 11) + mark + 1.8,
        y + (lines.length === 2 ? 8.05 + i * 6.3 : 12),
        line,
        slim ? 3.8 : 4.88,
        { bold: true, colour: standard.header, max: text - (slim ? 9 : 11) - mark - 3.6 },
      ),
    )
  } else
    pg.label((slim ? 9 : 11) + mark + 1, y + 12.5, 'MapNow', slim ? 5.5 : 7, {
      bold: true,
      max: text - (slim ? 9 : 11) - mark - 4,
    })
  pg.label((text + 7) / 2, y + 22.83, 'INTERNAL DRAFT', slim ? 3.05 : 3.67, {
    bold: true,
    colour: rust,
    align: 'centre',
  })
  const project =
    p.caseId === 'MN00' && ['Example Road', 'Redwood Road', 'A site in three designs'].includes(p.name)
      ? 'Redwood Road subdivision'
      : p.name
  pg.label(text + 4, y + 6.3, project, slim ? 3.5 : 4.03, sub)
  pg.label(text + 4, y + 15.2, title, slim ? 5.5 : 6.75, { bold: true, max: info - text - 8 })
  pg.label(text + 4, y + 21, revision, 3.22, { bold: true, max: info - text - 8 })
  pg.label(text + 4, y + 26, credits.join('  ·  '), 3.02, { max: info - text - 8, colour: muted })
  pg.label(info + 4, y + 6.65, '1:' + pretty(scale) + ' at ' + paperSize + '  /  Print at 100%', 3.65, {
    ...meta,
    bold: true,
    colour: ink,
  })
  pg.label(info + 4, y + 12.35, crs(p) + '  ·  EPSG:' + p.srid, 3.07, meta)
  pg.label(info + 4, y + 18.05, 'Grid north  ·  Metres  ·  ' + date(r.date), 3.07, meta)
  pg.label(
    info + 4,
    y + 24.4,
    aerial ? 'Fictional AI aerial for orientation only' : 'Synthetic test data only',
    3.05,
    { ...meta, bold: true, colour: rust },
  )
  pg.rect(fig, y, end - fig, 29, { fill: standard?.header || '#073e38' })
  pg.label((fig + end) / 2, y + 9, 'FIGURE', 3.15, { bold: true, colour: white, align: 'centre' })
  pg.label((fig + end) / 2, y + 21.3, figureNumber(standard, id), slim ? 7.5 : 9.6, {
    max: end - fig - 3,
    bold: true,
    colour: white,
    align: 'centre',
  })
}
type Entry = { key: string; cls: string; label: string }
function keyPanel(
  pg: PrintPage,
  p: Project,
  r: Run,
  id: Figure,
  frm: ReturnType<typeof frame>,
  scale: number,
  items: Entry[],
  outside: boolean,
) {
  const { legend, rail: rw, y, height } = frm
  const standard = r.plan.standard
  const wb = p.caseId === 'WB07'
  const portrait = !!frm.style.portrait
  const width = rw - 9
  let x = legend + 4.5,
    end = x + width,
    centre = x + width / 2
  const top = portrait ? y + height + 9 : y - 5,
    bottom = pg.h - 39,
    short = pg.h < 250 || portrait
  const indexColumn = portrait ? (frm.style.legend === 'left' ? 7 + 2 * rw : 7) : legend
  const plate = mapIllustration(p)
  const aerial = !!plate
  const rule = (v: number) => pg.line(x, v, end, v, light, 0.27)
  const note = (v: number, s: string, bold = false, colour = muted) =>
    pg.label(x, v, s, short ? 2.99 : 3.26, { colour, bold, max: width })
  const label = (v: number, s: string) =>
    pg.label(x, v, s, short ? 3.28 : 3.61, { bold: true, colour: standard?.header || green, max: width })
  const measure = (v: number, s: string, num: string) => {
    pg.label(x, v, s, short ? 3.02 : 3.4, { colour: muted, max: width * 0.6 })
    pg.label(end, v, num, short ? 3.1 : 3.56, { bold: true, align: 'right', max: width * 0.37 })
  }
  pg.rect(portrait ? 7 : legend, top, portrait ? rw * 3 : rw, bottom - top, { stroke: ink, width: 0.44 })
  if (portrait) for (const col of [7 + rw, 7 + 2 * rw]) pg.line(col, top, col, bottom, light, 0.35)
  pg.rect(legend, top, rw, short ? 11 : 14, { fill: standard?.header || '#073e38' })
  pg.label(x, top + (short ? 7.17 : 9.4), 'Map key', short ? 4.1 : 4.84, { bold: true, colour: white })
  pg.label(end, top + (short ? 7 : 9.1), id, 3.56, {
    bold: true,
    align: 'right',
    colour: standard ? white : '#c3f3d4',
  })
  const order = [
    'site',
    'parcels',
    'roads',
    'works',
    'lots',
    'streets',
    'open_space',
    'trees',
    'quadrats',
    'earthworks',
    'envelope',
    'retention',
    'drainage',
    'wetlands',
    'survey_extent',
    'unmapped',
    'vegetation',
    'overlap',
  ]
  items.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
  const ruler = bottom - (short ? 24 : 29)
  const reserve =
    id === 'F05'
      ? 32 + 6 * Object.keys(r.areas.classes || {}).length
      : id === 'F01'
        ? 43
        : id === 'F02' && wb
          ? 43
          : 34
  const step = Math.min(
    short ? 7.42 : 9.45,
    (portrait ? bottom - top - 17 : ruler - top - 20 - reserve) / Math.max(items.length, 1),
  )
  let v = top + (short ? 16.6 : 21.5)
  for (const { key: k, cls, label: name } of items) {
    const line = isLine(k) || ['survey_extent', 'parcels', 'envelope', 'earthworks'].includes(k)
    const iconW = rw < 60 ? 9 : 11.5,
      iconH = Math.min(5.19, step * 0.58)
    const path: Paths = line
      ? [
          [
            [x, v],
            [x + iconW, v],
          ],
        ]
      : box(x, v - iconH * 0.5, iconW, iconH)
    symbol(pg, k, path, cls, true, aerial, standard, id === 'F03' || (id === 'F05' && wb), wb)
    const captionMax = width - iconW - 3.05
    if (short && name === 'Completely degraded (non-native)') {
      pg.label(x + iconW + 3.05, v - 0.91, 'Completely degraded', 2.95, { max: captionMax })
      pg.label(x + iconW + 3.05, v + 2.94, '(non-native)', 2.81, { max: captionMax })
    } else pg.label(x + iconW + 3.05, v + 1.1, name, short ? 3.11 : 3.44, { max: captionMax })
    v += step
  }
  if (portrait) {
    x = 7 + rw + 4.5
    end = x + width
    v = top + 9
  } else {
    v += short ? 0.8 : 1.8
    rule(v)
    v += short ? 7 : 9
  }
  const areas = r.areas
  if (id === 'F01') {
    label(v, 'Site reference')
    if (plate && !r.plan.site) {
      note(v + 7, plate.address, true, ink)
      note(v + 13, (wb ? 'West of ' : 'Corner of ') + plate.streets[1])
      note(v + 19, plate.plan + (short ? '  ·  Fictional' : '  ·  Fictional address'))
    } else note(v + 7, p.code + '  /  ' + p.caseId, true, ink)
    v += aerial && !r.plan.site ? 28 : 15
    if (areas.siteM2 != null) measure(v, 'Site area', hectares(areas.siteM2))
    if (wb && !r.plan.site && (!short || portrait)) {
      rule(v + 6)
      label(v + 14, 'Parcels  /  DP 64092')
      v += 15
      for (const parcel of p.layers.parcels) {
        v += 6.4
        const ring = parcel.geometry.coordinates[0] as Point[]
        const [u0, v0] = ring[0]
        const area = Math.abs(
          ring
            .slice(1)
            .reduce(
              (sum, [u, v], i) =>
                sum + ((ring[i][0] - u0) * (v - v0) - (ring[i][1] - v0) * (u - u0)) / 2,
              0,
            ),
        )
        measure(v, parcel.properties.label, hectares(area))
      }
      note(v + 8, 'Rounded individually to 0.01 ha.')
      v += 8
    }
  }
  if (id === 'F02') {
    label(v, 'Design ' + r.plan.revision)
    if (areas.siteM2 != null) measure(v + 8, 'Site area', hectares(areas.siteM2))
    if (areas.worksM2 != null) measure(v + 15, 'Works area', hectares(areas.worksM2))
    v += 15
    if (areas.envelopeM2 != null && areas.envelopeM2 > 0) {
      v += 7
      measure(v, 'Envelope', hectares(areas.envelopeM2))
    }
    if (items.some((s) => s.key === 'lots')) {
      note(
        v + 9,
        wb
          ? visible(p, r.plan).lots.length +
              ' proposed lots  /  ' +
              visible(p, r.plan).open_space.length +
              (r.plan.revision === 'A' ? ' park' : ' parks')
          : 'Lot lines are illustrative.',
      )
      note(v + 15, 'The works boundary defines the area.')
      v += 15
    }
  }
  if (id === 'F03') {
    label(v, r.plan.waterWorks ? 'Water features  /  Design ' + r.plan.revision : 'Water features')
    if (r.plan.provider === 'complete_empty') {
      note(v + 7, 'Complete test coverage')
      note(v + 13, 'No mapped wetlands returned.')
    } else {
      note(
        v + 7,
        items.some((s) => s.key === 'wetlands')
          ? 'Mapped wetland categories and'
          : 'Mapped drainage from the',
      )
      note(
        v + 13,
        items.some((s) => s.key === 'wetlands')
          ? 'drainage from the supplied layers.'
          : 'supplied drainage layer.',
      )
    }
    note(v + 20, 'No statutory buffer has been applied.')
    v += 20
  }
  if (id === 'F04') {
    label(v, 'Survey ' + surveyName(r.plan))
    if (outside) {
      note(v + 7, 'Hatching marks the part of the site')
      note(v + 13, 'outside the supplied field coverage.')
      note(v + 20, 'Condition there is unknown.', true, ink)
    } else {
      note(v + 7, 'Condition classes are drawn from')
      note(v + 13, 'the supplied field inventory.')
    }
    v += 20
  }
  if (id === 'F05') {
    label(v, r.status === 'verified_zero' ? 'Verified zero overlap' : 'Potential native overlap')
    pg.label(x, v + (short ? 9.4 : 12.8), hectares(areas.overlapM2), short ? 7.65 : 9.3, {
      bold: true,
      colour: ink,
      max: width,
    })
    v += short ? 17 : 23
    measure(v, 'Evaluated area', hectares(areas.evaluatedM2))
    for (const [name, value] of Object.entries(areas.classes || {})) {
      v += short ? 5.76 : 7
      measure(
        v,
        titleCase(name),
        wb && value >= 50 ? (value / 10000).toFixed(3) + ' ha' : hectares(value),
      )
    }
    if (v + 18 < (portrait ? bottom : ruler)) {
      note(v + 9, 'Overlap is a screening result.')
      note(v + 15, 'Confirm clearing with an ecologist.')
      v += 15
    }
  }
  if (portrait) {
    x = indexColumn + 4.5
    end = x + width
    centre = x + width / 2
    v = top
  }
  if (aerial && (portrait || v + (width * 2) / 3 + 27 < ruler)) {
    const h = (width * 2) / 3,
      b = portrait ? top + 14 : ruler - h - 13
    if (!portrait) rule(b - 14)
    label(b - 5, 'Site context')
    // A vector street index for orientation. The illustration is schematic.
    // The outlined site still comes from the selected project geometry.
    pg.rect(x, b, width, h, { fill: '#e4e9e7' })
    const u = (a: number) => x + ((a - plate.west) * width) / plate.width
    const t = (a: number) => b + ((a - plate.top) * h) / plate.height
    if (wb) {
      // The inset covers a wider area than the main map and uses the very
      // same georeferenced lines. No additional cadastral context is implied.
      const inset: XY = ([east, north]) => [
        centre + ((east - plate.e) * width) / 1370,
        b + h / 2 + ((plate.n - north) * width) / 1370,
      ]
      const index = visible(p, r.plan)
      pg.crop(x, b, width, h, () => {
        for (const f of index.roads) {
          pg.path(rows(f.geometry, inset), false, { stroke: white, width: 1.35 })
          pg.path(rows(f.geometry, inset), false, { stroke: muted, width: 0.33 })
        }
        for (const f of index.site) {
          pg.path(rows(f.geometry, inset), true, { fill: '#c8dfcb', stroke: white, width: 1.18 })
          pg.path(rows(f.geometry, inset), true, {
            stroke: standard?.boundary || '#be2838',
            width: 0.58,
          })
        }
      })
      pg.label(centre - 2, b + h * 0.882, plate.streets[0], 2.68, {
        bold: true,
        align: 'centre',
        halo: 1.25,
      })
      pg.label(x + width * 0.9, b + h * 0.49, plate.streets[1], 2.68, {
        bold: true,
        align: 'centre',
        halo: 1.25,
        angle: -90,
      })
      pg.rect(x, b, width, h, { stroke: muted, width: 0.23 })
    } else {
      pg.rect(u(-323), t(-122), u(194) - u(-323), t(119) - t(-122), { fill: '#c8dfcb' })
      pg.crop(x, b, width, h, () => {
        for (const east of [-324, -184, -64, 68, 194, 312, 421]) {
          if (east === -324 || east >= 194) pg.line(u(east), b, u(east), b + h, white, 1.26)
          else {
            pg.line(u(east), b, u(east), t(-122), white, 1.07)
            pg.line(u(east), t(119), u(east), b + h, white, 1.07)
          }
        }
        for (const north of [-279, -198, -122, 119, 201, 284])
          pg.line(x, t(north), north < 0 ? u(194) : end, t(north), white, 1.19)
        pg.line(x, t(119), end, t(119), muted, 0.37)
        pg.line(u(194), b, u(194), b + h, muted, 0.37)
      })
      pg.rect(x, b, width, h, { stroke: muted, width: 0.23 })
      const extent = (pt: Point): Point => [
        x + ((pt[0] - plate.e - plate.west) * width) / plate.width,
        b + ((plate.n - pt[1] - plate.top) * h) / plate.height,
      ]
      for (const f of visible(p, r.plan).site || []) {
        pg.path(rows(f.geometry, extent), true, { stroke: white, width: 1.2 })
        pg.path(rows(f.geometry, extent), true, { stroke: standard?.boundary || '#be2838', width: 0.59 })
      }
      pg.label(u(-18), t(189), plate.streets[0], 2.68, { bold: true, align: 'centre', halo: 1.25 })
      pg.label(u(261), t(0), plate.streets[1], 2.68, {
        bold: true,
        align: 'centre',
        halo: 1.25,
        angle: -90,
      })
    }
    pg.label(centre, b + h + 6, 'Street index  /  Not to scale', 2.91, {
      colour: muted,
      align: 'centre',
      max: width,
    })
  }
  if (portrait && !aerial) {
    note(top + 10, 'Grid coordinates')
    note(top + 18, crs(p), true, ink)
    note(top + 25, 'Easting and northing in metres')
  }
  pg.rect(indexColumn + 0.3, ruler, rw - 0.6, bottom - ruler - 0.3, { fill: paper })
  pg.line(indexColumn, ruler, indexColumn + rw, ruler, light, 0.3)
  const bar =
    [2000, 1500, 1000, 750, 500, 400, 300, 200, 150, 100, 90, 80, 75, 60, 50, 40, 30, 25, 20, 10].find(
      (n) => (n * 1000) / scale <= width - 19,
    ) || 10
  const len = (bar * 1000) / scale,
    u = x + 1,
    b = ruler + (short ? 10.3 : 12),
    arrow = end - 5
  const parts = len < 30 ? 2 : bar % 3 === 0 ? 3 : bar % 4 === 0 ? 4 : 2
  for (let i = 0; i < parts; i++)
    pg.rect(u + (i * len) / parts, b, len / parts, 1.72, {
      fill: i % 2 === 0 ? ink : white,
      stroke: ink,
      width: 0.28,
    })
  for (let i = 0; i <= parts; i++)
    pg.label(u + (i * len) / parts, b - 2, (i * bar) / parts + (i === parts ? ' m' : ''), 2.72, {
      bold: true,
      align: 'centre',
    })
  pg.label(u, b + 8.75, '1:' + pretty(scale) + ' at ' + (frm.style.paper || 'A3'), 3.17, {
    bold: true,
    max: width - 17,
  })
  pg.label(arrow, ruler + 6.4, 'N', 3.52, { bold: true, align: 'centre' })
  const base = ruler + (short ? 20 : 23)
  pg.path(
    [
      [
        [arrow, ruler + 8],
        [arrow - 4.14, base],
        [arrow, base - 2.6],
        [arrow + 4.14, base],
      ],
    ],
    true,
    { fill: white, stroke: ink, width: 0.39 },
  )
  pg.path(
    [
      [
        [arrow, ruler + 8],
        [arrow - 4.14, base],
        [arrow, base - 2.6],
      ],
    ],
    true,
    { fill: ink },
  )
}
export async function draw(p: Project, r: Run, id: Figure, credits: string[]) {
  const frm = frame(p, r.plan, id)
  const { x, y, w, h, width, height, scale, west, east, north, south } = frm
  check(scale, 'Invalid scale')
  const m = scale / 1000,
    e = (west + east - width * m) / 2,
    n = (north + south + height * m) / 2
  const xy: XY = ([u, v]) => [x + (u - e) / m, y + (n - v) / m]
  const title = titleFor(p, r.plan, id),
    pg = new PrintPage(w, h, mapIllustration(p))
  const data = visible(p, r.plan, r)
  const plate = mapIllustration(p)
  const aerial = !!plate
  const wb = p.caseId === 'WB07'
  const standard = r.plan.standard
  if (standard) pg.identity(standard)
  const items = new Map<string, Entry>()
  const record = (k: string, cls = '', nonNative = false) => {
    const prefix =
      aerial && k === 'wetlands'
        ? (
            { conservation: 'C · ', resource_enhancement: 'RE · ', multiple_use: 'MU · ' } as Record<
              string,
              string
            >
          )[cls] || ''
        : ''
    const label = cls
      ? prefix + (codeLabel[cls] || titleCase(cls)) + (nonNative ? ' (non-native)' : '')
      : wb && k === 'lots'
        ? 'Proposed lot boundary'
        : special[k] || palette[k][0]
    items.set(k + label, { key: k, cls, label })
  }
  const layers = keysFor(p, r.plan, id)
  if (aerial && !layers.includes('roads')) layers.unshift('roads')
  if (aerial && !wb && !layers.includes('parcels')) layers.unshift('parcels')
  const sketch = id !== 'F03' && layers.includes('works') ? lotSketch(p, r.plan) : []
  const survey = layers.includes('survey_extent')
  const outside = !!(
    aerial &&
    survey &&
    p.caseId !== 'EX04' &&
    !r.plan.site &&
    surveyName(r.plan) === 'S1' &&
    data.survey_extent?.length === 1
  )
  pg.crop(x, y, width, height, () => {
    pg.rect(x, y, width, height, { fill: paper })
    if (aerial) {
      const [u, v] = xy([plate.e + plate.west, plate.n - plate.top])
      pg.image(u, v, plate.width / m, plate.height / m, 'Aerial', id === 'F01' ? 0.72 : 0.55)
    }
    // White beneath the edge and a dashed survey on top distinguish coincidences.
    if (outside) {
      const limits = rows(data.survey_extent[0].geometry, xy)
      for (const f of data.site) {
        const polygon = rows(f.geometry, xy)
        pg.clip(polygon, () =>
          pg.clip([...box(x, y, width, height), ...limits], () =>
            symbol(pg, 'unmapped', polygon, '', false, aerial),
          ),
        )
      }
      record('unmapped')
    }
    // On the clearing sheet the class swatches must remain the same colour
    // as the vegetation sheet, even beneath the overlap hatch.
    if (id === 'F05' && !wb)
      for (const f of data.works || [])
        pg.path(rows(f.geometry, xy), true, { fill: '#ffdb5c', alpha: 0.46 })
    const annotate: Array<() => void> = []
    for (const k of [
      ...layers.filter((k) => k !== 'survey_extent'),
      ...(survey ? ['survey_extent'] : []),
    ]) {
      for (const f of data[k] || []) {
        const shape = f.geometry
        if (wb && shape.type === 'Point' && (k === 'trees' || k === 'quadrats')) {
          const [cx, cy] = xy(shape.coordinates)
          if (cx < x + 2 || cy < y + 2 || cx > x + width - 2 || cy > y + height - 2) continue
          record(k)
          annotate.push(() => {
            const left = ['T03', 'Q03', 'Q06', 'T07', 'T08'].includes(f.properties.label)
            const raise = ['T01', 'T05', 'T04', 'Q01', 'Q04', 'Q05'].includes(f.properties.label)
            pointSymbol(pg, k, cx, cy, m > 3 ? 1.33 : 1.67)
            if (m <= 5)
              pg.label(cx + (left ? -2.5 : 2.5), cy + (raise ? -1.2 : 2.9), f.properties.label, 3.01, {
                bold: true,
                colour: k === 'trees' ? '#452b50' : '#293e82',
                align: left ? 'right' : undefined,
                halo: 1.25,
              })
          })
          continue
        }
        const path = rows(shape, xy)
        if (!path.length) continue
        const [a, b, c, d] = bounds([shape])
        if (c < e || a > e + width * m || b > n || d < n - height * m) continue
        const cls = f.properties.class_code || ''
        if (k === 'works' && id === 'F05') {
          pg.path(path, true, { stroke: white, width: 1.48 })
          pg.path(path, true, {
            stroke: standard?.works || '#a64b04',
            width: 0.85,
            dash: standard?.symbol === 'dashed' || (wb && !standard) ? '4 1.45' : undefined,
          })
        } else symbol(pg, k, path, cls, false, aerial, standard, id === 'F03', wb)
        record(k, cls, k === 'vegetation' && f.properties.is_native === 0)
        if (wb) {
          const [u, v] = xy([(a + c) / 2, (b + d) / 2])
          const text = f.properties.label
          if (k === 'lots' && m <= 2.15 && (c - a) / m > 6)
            annotate.push(() =>
              pg.label(u, v + 0.8, text, 2.69, {
                bold: true,
                align: 'centre',
                max: Math.min(((c - a) * 0.78) / m, 5.84),
                halo: 0.84,
                colour: '#433320',
              }),
            )
          if (k === 'open_space' || (k === 'parcels' && id === 'F01')) {
            annotate.push(() =>
              pg.label(u, v + 1.4, text, k === 'parcels' ? 4.7 : 3.74, {
                bold: true,
                align: 'centre',
                colour: k === 'parcels' ? ink : '#164d35',
                halo: 1.45,
                max: ((c - a) * 0.68) / m,
              }),
            )
          }
          if (k === 'wetlands') {
            const kind = (
              { conservation: 'C', resource_enhancement: 'RE', multiple_use: 'MU' } as Record<
                string,
                string
              >
            )[cls]
            if (kind && text)
              annotate.push(() =>
                pg.label(
                  Math.max(x + 13.5, Math.min(u, x + width - 13.5)),
                  v + (kind === 'C' ? -2.6 : kind === 'RE' ? -6 : 0),
                  kind + '  /  ' + text,
                  3.65,
                  {
                    bold: true,
                    colour: '#103554',
                    align: 'centre',
                    halo: 1.55,
                    max: Math.min(24, Math.max(18, ((c - a) * 0.87) / m)),
                  },
                ),
              )
          }
          continue
        }
        if (['roads', 'parcels'].includes(k) && f.properties.label) {
          const vertical = d - b > 2 * (c - a)
          const centre: Point = [
            (Math.max(a, e) + Math.min(c, e + width * m)) / 2,
            (Math.max(b, n - height * m) + Math.min(d, n)) / 2,
          ]
          const [u, v] = xy(centre)
          const name = mapName(p.caseId, f.properties.label)
          if (k === 'roads' && u > x + 3 && u < x + width - 3 && v > y + 3 && v < y + height - 3) {
            const size = Math.min(4.25, Math.max(2.92, 7.2 / m))
            annotate.push(() =>
              pg.label(u + (vertical ? size * 0.36 : 0), v + (vertical ? 0 : size * 0.36), name, size, {
                bold: true,
                align: 'centre',
                angle: vertical ? -90 : 0,
                halo: 1.23,
                colour: '#273336',
                max: vertical ? height * 0.55 : width * 0.56,
              }),
            )
          }
          if (id === 'F01' && k === 'parcels') {
            const size =
              aerial && (f.properties.fid === 1 || p.caseId === 'EX04') ? Math.min(5.16, 16 / m) : 3.25
            annotate.push(() =>
              pg.label(u, v, name, size, {
                bold: true,
                align: 'centre',
                angle: vertical ? -90 : 0,
                halo: 1.5,
                max: Math.max(6, Math.min(width * 0.5, ((vertical ? d - b : c - a) * 0.79) / m)),
              }),
            )
          }
        }
        if (aerial && cls && (k === 'wetlands' || k === 'vegetation') && !r.plan.site) {
          const [u, v] = xy([cls === 'conservation' ? a + (c - a) * 0.27 : (a + c) / 2, (b + d) / 2])
          const tag =
            k === 'wetlands'
              ? (
                  { conservation: 'C', resource_enhancement: 'RE', multiple_use: 'MU' } as Record<
                    string,
                    string
                  >
                )[cls]
              : titleCase(cls)
          const lines = cls === 'completely_degraded' ? ['Completely', 'degraded'] : [tag]
          const minWidth = k === 'vegetation' ? 1.98 * Math.max(...lines.map((line) => line.length)) : 6
          if (tag && (c - a) / m > minWidth && (d - b) / m > 5 * lines.length && id !== 'F05')
            annotate.push(() => {
              lines.forEach((line, i) =>
                pg.label(u, v + 1.29 + (i - (lines.length - 1) / 2) * 4.92, line, 3.71, {
                  bold: true,
                  align: 'centre',
                  halo: 1.21,
                  colour: ink,
                  max: ((c - a) * 0.85) / m,
                }),
              )
            })
        }
      }
      if (k === 'works' && sketch.length) {
        symbol(
          pg,
          'lots',
          sketch.map((line) => line.map(xy)),
          '',
          false,
          aerial,
        )
        record('lots')
      }
    }
    if (wb && id === 'F02')
      for (const f of data.works || []) {
        const path = rows(f.geometry, xy)
        pg.path(path, true, { stroke: white, width: 1.35 })
        pg.path(path, true, {
          stroke: standard?.works || '#a64b04',
          width: 0.74,
          dash: standard?.symbol === 'dashed' ? '4 1.45' : undefined,
        })
      }
    // Never invent design or survey labels for the other exercise areas.
    if (!wb && aerial && !r.plan.site && !r.plan.disturbance && !r.plan.concept) {
      const call = (dx: number, dy: number, name: string, colour: string = ink, angle = 0, max = 75) => {
        const [u, v] = xy([plate.e + dx, plate.n - dy])
        if (u > x && u < x + width && v > y && v < y + height)
          pg.label(u, v, name, 3.88, {
            bold: true,
            colour,
            align: 'centre',
            halo: 1.64,
            angle,
            max: Math.min(max, width * 0.55),
          })
      }
      if (id === 'F01' && p.caseId !== 'EX04' && m <= 7.5)
        call(0, Math.max(18, 6.2 * m), '10 Redwood Road', ink, 0, 133 / m)
      if (id === 'F02' && (sketch.length || p.caseId === 'EX04') && m <= 7.5)
        call(
          0,
          -49,
          'Design ' + r.plan.revision + '   /   ' + hectares(r.areas.worksM2),
          ink,
          0,
          165 / m,
        )
      if (outside && m <= (p.caseId === 'WG02' ? 3 : 6))
        call(p.caseId === 'WG02' ? 165 : 157, 13, 'Outside survey', '#4b3b72', -90, 158 / m)
      if (id === 'F05' && sketch.length && r.status === 'calculated') {
        const target = r.shapes.overlap
        if (target && target.type === 'Polygon') {
          const [a, , c, d] = bounds([target])
          const [cx, cy] = xy([(a + c) / 2, d])
          const [u, v] = xy([plate.e + 20, plate.n + 57])
          if (outside && m <= 3)
            for (const f of data.vegetation || []) {
              const code = f.properties.class_code,
                area = r.areas.classes?.[code]
              const [l, b, rt, top] = bounds([f.geometry])
              const left = Math.max(a, l),
                right = Math.min(c, rt)
              if (area && (right - left) / m > 16) {
                const [tx, ty] = xy([(left + right) / 2, (top + b) / 2])
                const max = (right - left) / m - 4
                pg.label(tx, ty - 0.62, titleCase(code), 3.71, {
                  align: 'centre',
                  bold: true,
                  halo: 1.68,
                  max,
                })
                pg.label(tx, ty + 4.3, hectares(area), 3.45, {
                  align: 'centre',
                  bold: true,
                  halo: 1.68,
                  max,
                })
              }
            }
          if (cy - v > 7) {
            const label = 'Native overlap   ' + hectares(r.areas.overlapM2)
            const w = Math.min(62, 172 / m),
              h = Math.min(10, 34 / m)
            pg.path(
              [
                [
                  [u, v + h * 0.5],
                  [u, v + h * 0.5 + 3],
                  [cx, cy - 1.5],
                ],
              ],
              false,
              { stroke: ink, width: 0.4 },
            )
            pg.rect(u - w * 0.5, v - h * 0.5, w, h, { fill: white, stroke: ink, width: 0.36 })
            pg.label(u, v + Math.min(1.38, h * 0.165), label, 3.93, {
              bold: true,
              colour: ink,
              align: 'centre',
              max: w - 4,
            })
          }
        }
      }
    }
    if (wb && plate) {
      // Positions are label anchors in the fictional survey grid. Only the
      // registered source layers supply names, outlines and measurements.
      const note = (
        px: number,
        py: number,
        s: string,
        size = 3.86,
        angle = 0,
        colour = ink,
        max = 61,
      ) => {
        const [u, v] = xy([plate.e + 0.65 * (px - 768), plate.n - 0.65 * (py - 512)])
        const vertical = Math.abs(angle) > 45
        if (
          u < x + (vertical ? 3.4 : 7) ||
          u > x + width - (vertical ? 3.4 : 7) ||
          v < y + 3.35 ||
          v > y + height - 3.35 ||
          m > 6
        )
          return
        pg.label(u, v + 1.02, s, size, {
          bold: true,
          align: 'centre',
          colour,
          angle,
          halo: 1.52,
          max: Math.min(max, vertical ? height * 0.39 : width * 0.45),
        })
      }
      note(807, m === 3.5 ? 861 : m > 3.5 ? 877 : 866, plate.streets[0], 4.23)
      note(1357, 333, plate.streets[1], 4.02, 73.8)
      if (!r.plan.site && !r.plan.disturbance && !r.plan.concept) {
        if (id === 'F01') note(627, 711, '28 Sheoak Rise', 4.18, 0, ink, 121 / m)
        if (id === 'F03') {
          note(490, 143, data.drainage[0].properties.label, 3.8, -8, '#004f86')
          note(146, 612, data.drainage[1].properties.label, 3.6, -86, '#004f86')
          note(1010, 453, data.drainage[2].properties.label, 3.42, 0, '#004f86', 106 / m)
        }
        if (id === 'F04') {
          note(637, 246, 'Very good', 3.62, 0, ink, 104 / m)
          note(m > 3 ? 770 : 750, m > 3 ? 567 : 557, 'Completely degraded', 3.72, 0, ink, 124 / m)
          note(933, 581, 'Good', 3.4, 0, ink, 42 / m)
          note(678, 697, 'Degraded', 3.45, 0, ink, 64 / m)
        }
        if ((id === 'F04' || id === 'F05') && outside && m <= 3)
          note(1181, 538, 'Outside survey', 3.5, -87, '#4b3b72', 107 / m)
        if (id === 'F05' && r.status === 'calculated') {
          note(702, 316, 'Native overlap   ' + hectares(r.areas.overlapM2), 4.3, 0, '#073d31', 168 / m)
          if (m <= 3.5)
            for (const f of data.open_space) {
              const [a, b, c, d] = bounds([f.geometry])
              const [u, v] = xy([(a + c) / 2, (b + d) / 2])
              pg.label(u, v + 1, f.properties.label, 3.27, {
                bold: true,
                align: 'centre',
                halo: 1.34,
                max: ((c - a) * 0.72) / m,
              })
            }
        }
      }
    }
    annotate.forEach((fn) => fn())
  })
  border(pg, x, y, width, height, e, n, m)
  keyPanel(pg, p, r, id, frm, scale, [...items.values()], outside)
  footer(pg, p, r, id, title, scale, credits, aerial)
  return {
    ...(await pg.finish(p.code + ' / ' + id + ' / ' + title + ' / Internal draft', r.date)),
    scale,
  }
}
