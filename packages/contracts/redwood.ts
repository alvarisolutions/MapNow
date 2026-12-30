import { type Plan, type Project, type Point, bounds } from './index'

// Presentation names for the immutable exercise catalogue. Never rewrite a
// supplied project address, source attribute, GPKG, source hash or previous run.
const names: Record<string, string> = {
  'Example Road': 'Redwood Road',
  'Sample Avenue': 'Smith Street',
  'Example Drive': 'Banksia Drive',
  'Example Circuit': 'Jarrah Circuit',
  'Test Park': 'Marri Park',
  'Test Hills': 'Wandoo Hills',
  'Test Coast': 'Banksia Beach',
  'Test Bay': 'Larkin Bay',
  'Test Grove': 'Jarrah Grove',
}
export const trainingName = (text: string) =>
  text.replace(
    /(?:Example (?:Road|Drive|Circuit)|Sample Avenue|Test (?:Park|Hills|Coast|Bay|Grove))\b/g,
    (match) => names[match],
  )

export function mapName(caseId: string, label: string) {
  if (caseId === 'CUSTOM') return label
  const plate = Object.hasOwn(plates, caseId) ? plates[caseId] : undefined
  if (plate && label === 'Example Road') return plate.streets[0]
  if (plate && label === 'Sample Avenue') return plate.streets[1]
  if (caseId === 'EX04' && /^TEST [1-4]$/.test(label)) return 'Lot ' + label.slice(-1) + '  /  T400'
  if (caseId === 'WG02' && label === 'TEST WG02') return 'Lot 1  /  T200'
  if (caseId === 'TV05' && label === 'Example Road') return 'Jarrah Circuit'
  if (caseId === 'TV05' && label === 'TEST TV05') return 'Lot 5  /  T500'
  if (caseId === 'KB03' && label === 'TEST KB03') return 'Lot 3  /  T300'
  if (label === 'TEST ADJACENT') return 'Adjoining parcel'
  if (label === 'TEST MN00') return 'Lot 1  /  T100'
  return trainingName(label)
}

// Coordinates anchor fictional artwork only. Measurements use the project CRS.
export const redwood = {
  e: 390150,
  n: 6460080,
  west: -432,
  top: -288,
  width: 864,
  height: 576,
  srid: 7850,
  asset: 'redwood',
  address: '10 Redwood Road, Marri Park',
  plan: 'Lot 1 on T100',
  streets: ['Redwood Road', 'Smith Street'],
  sha256: '5385f999acdb64f45453abb33c5e09d4865445cd188d63ea55c5cd0bcebf10e5',
}
const plates: Record<string, typeof redwood> = {
  MN00: redwood,
  WB07: {
    e: 401500,
    n: 6458600,
    west: -499.2,
    top: -332.8,
    width: 998.4,
    height: 665.6,
    srid: 7850,
    asset: 'wattlebend',
    address: '28 Sheoak Rise, Marri Park',
    plan: 'Lots 182–185 on DP 64092',
    streets: ['Sheoak Rise', 'Tuart Way'],
    sha256: '73642648954b848bd4b7a95f29ee17557c2fbf836811722cfb309ffe61c31fb1',
  },
  WG02: {
    ...redwood,
    e: 405150,
    n: 6463080,
    asset: 'reserve',
    address: '10 Redwood Road, Wandoo Hills',
    plan: 'Lot 1 on T200',
    streets: ['Redwood Road', 'Karri Street'],
    sha256: '9b2b20e111b01035658c425949832e63478190e9e8eb1fd28dad50c85012538c',
  },
  EX04: {
    ...redwood,
    e: 763150,
    n: 7566080,
    srid: 28349,
    asset: 'coast',
    address: '1–4 Banksia Drive, Banksia Beach',
    plan: 'Lots 1–4 on T400',
    streets: ['Banksia Drive', 'Jarrah Street'],
    sha256: '0ef17642b99fb08006678fd644d6c328aa1020e0f52ecef29356b1ad4c8c8bef',
  },
}
export function mapIllustration(p: Project) {
  const plate = Object.hasOwn(plates, p.caseId) ? plates[p.caseId] : undefined
  if (
    plate &&
    p.srid === plate.srid &&
    p.layers.roads?.length === 2 &&
    p.layers.roads.every(
      (f) => f.properties.case_id === p.caseId && f.properties.data_kind === 'synthetic',
    )
  )
    return plate
}

// Supplied training sketch, local metres relative to the NW corner of the
// three pre-drawn alternatives. Thin internal lines explain the subdivision.
// This graphic never joins the analysis layers or establishes new parcels.
export function lotSketch(p: Project, plan: Plan): Point[][] {
  if (
    mapIllustration(p) !== redwood ||
    plan.disturbance ||
    plan.concept ||
    plan.site ||
    !/^works_[abc]$/.test(plan.source) ||
    !p.layers[plan.source]?.length
  )
    return []
  const [x, y, r, t] = bounds(p.layers[plan.source].map((f) => f.geometry))
  if (
    r - x !== 240 ||
    t - y !== 100 ||
    t !== redwood.n + 20 ||
    x !== redwood.e - 150 + 30 * ['works_a', 'works_b', 'works_c'].indexOf(plan.source)
  )
    return []
  // A short access street with a pair of turning heads and splayed corners.
  const lines: Point[][] = [
    [
      [0, 27],
      [29, 27],
      [47, 41],
      [193, 41],
      [211, 27],
      [240, 27],
    ],
    [
      [0, 73],
      [29, 73],
      [47, 59],
      [100, 59],
      [108, 67],
      [108, 100],
    ],
    [
      [128, 100],
      [128, 67],
      [136, 59],
      [193, 59],
      [211, 73],
      [240, 73],
    ],
    [
      [0, 50],
      [7, 50],
    ],
    [
      [233, 50],
      [240, 50],
    ],
  ]
  for (const flip of [false, true]) {
    const point = (u: number, v: number): Point => [flip ? 240 - u : u, v]
    const edge = (size: number, half: number) => {
      const start = Math.asin(half / size)
      return Array.from({ length: 29 }, (_, i) => {
        const a = start + ((2 * Math.PI - 2 * start) * i) / 28
        return point(23 + size * Math.cos(a), 50 - size * Math.sin(a))
      })
    }
    const outer = edge(16, 9),
      kerb = edge(11.5, 4)
    lines.push(
      outer,
      kerb,
      [outer[0], point(47, 41)],
      [outer.at(-1)!, point(47, 59)],
      [point(0, 27), point(12, 38.4)],
      [point(0, 73), point(12, 61.6)],
      [point(29, 27), point(29, 35.2)],
      [point(29, 73), point(29, 64.8)],
      [point(20, 0), point(20, 27)],
      [point(20, 100), point(20, 73)],
      [point(40, 0), point(40, 35.55)],
      [point(40, 100), point(40, 64.45)],
      [point(57, 0), point(57, 41)],
      [point(57, 100), point(57, 59)],
      [point(73, 0), point(73, 41)],
      [point(73, 100), point(73, 59)],
      [point(89, 0), point(89, 41)],
      [point(89, 100), point(89, 59)],
    )
    const corner = flip ? 117 : 113
    lines.push([
      kerb.at(-1)!,
      point(corner - 10, 54),
      point(corner - 6, 54.8),
      point(corner - 3, 57),
      point(corner - 0.8, 60),
      point(corner, 64),
      point(corner, 100),
    ])
  }
  lines.push(
    [
      [33.78, 46],
      [206.22, 46],
    ],
    [
      [105, 0],
      [105, 41],
    ],
    [
      [120, 0],
      [120, 41],
    ],
    [
      [135, 0],
      [135, 41],
    ],
  )
  return lines.map((line) => line.map(([u, v]): Point => [x + u, t - v]))
}
