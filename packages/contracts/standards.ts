import { z } from 'zod'
import { ids, type Figure, type Plan } from './index'

const colour = z.string().regex(/^#[0-9a-f]{6}$/i)
const readable = colour.refine((v) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16) / 255)
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 1.05 / (0.05 + 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)) >= 4.5
}, 'Use a darker colour for contrast on white.')
export const logoSize = 144
// Raster samples only. A file, external URL or arbitrary vector markup cannot
// reach the print renderer. The browser composites the pixels onto white.
export const standardSchema = z
  .object({
    version: z.literal(1),
    company: z
      .string()
      .trim()
      .min(1)
      .max(32)
      .regex(/^[A-Za-z0-9][A-Za-z0-9 &'().-]*$/),
    mark: z.enum(['estuary', 'canopy', 'custom']),
    pixels: z
      .string()
      .length(logoSize * logoSize * 4)
      .regex(/^[0-9a-zA-Z+/]+$/)
      .optional(),
    header: readable,
    boundary: readable,
    works: readable,
    symbol: z.enum(['solid', 'dashed']),
    series: z
      .string()
      .max(3)
      .regex(/^[A-Za-z0-9.-]*$/),
    first: z.number().int().min(1).max(95),
    paper: z.enum(['A3', 'A4']),
    portrait: z.boolean(),
    legend: z.enum(['right', 'left']),
    waterWorks: z.boolean(),
    datasets: z
      .array(z.enum(['MN00', 'WB07']))
      .min(1)
      .max(2),
    surveys: z
      .array(z.enum(['S1', 'S2']))
      .min(1)
      .max(2),
  })
  .strict()
  .refine((s) => (s.mark === 'custom') === !!s.pixels, 'Choose a valid square logo.')
  .refine(
    (s) => s.boundary.toLowerCase() !== s.works.toLowerCase(),
    'Use distinct boundary and works colours.',
  )
  .refine(
    (s) =>
      new Set(s.datasets).size === s.datasets.length && new Set(s.surveys).size === s.surveys.length,
    'Remove duplicate sources.',
  )
export type Standard = z.infer<typeof standardSchema>
export const examples: Standard[] = [
  {
    version: 1,
    company: 'Wattlebend Ecology',
    mark: 'estuary',
    header: '#103e56',
    boundary: '#b31c46',
    works: '#7e3906',
    symbol: 'dashed',
    series: '2.',
    first: 1,
    paper: 'A3',
    portrait: false,
    legend: 'right',
    waterWorks: true,
    datasets: ['MN00', 'WB07'],
    surveys: ['S1', 'S2'],
  },
  {
    version: 1,
    company: 'Marri Park Planning',
    mark: 'canopy',
    header: '#234b3f',
    boundary: '#983064',
    works: '#6f390e',
    symbol: 'solid',
    series: 'A',
    first: 1,
    paper: 'A4',
    portrait: true,
    legend: 'left',
    waterWorks: false,
    datasets: ['MN00', 'WB07'],
    surveys: ['S1', 'S2'],
  },
]
export function matchingExample(s: Standard) {
  const candidate = standardSchema.safeParse(s)
  if (!candidate.success) return -1
  const canonical = JSON.stringify(candidate.data)
  return examples.findIndex((ex) => JSON.stringify(standardSchema.parse(ex)) === canonical)
}
export const isExample = (s: Standard) => matchingExample(s) !== -1
export const figureNumber = (s: Standard | undefined, id: Figure) =>
  s ? s.series + (s.first + ids.indexOf(id)) : id
export function applyStandard(plan: Plan, standard?: Standard, defaultOverlay = false): Partial<Plan> {
  return {
    standard,
    waterWorks: standard?.waterWorks ?? defaultOverlay,
    layouts: Object.fromEntries(
      ids.map((id) => [
        id,
        {
          ...(plan.layouts[id]?.title ? { title: plan.layouts[id]?.title } : {}),
          ...(standard
            ? { paper: standard.paper, portrait: standard.portrait, legend: standard.legend }
            : {}),
        },
      ]),
    ),
  }
}

// The same two original training marks are used for print and preview.
// All SVG values are literal or validated six-digit hexadecimal colours.
export function standardMark(s: Standard) {
  const icon =
    s.mark === 'canopy'
      ? '<path d="M50 11 17 56h18L22 72h24v17h8V72h24L65 56h18Z" fill="#fff"/><path d="M50 30v40" stroke="#b3dc91" stroke-width="5"/>'
      : '<circle cx="68" cy="30" r="12" fill="#ffd288"/><path d="M12 57 36 24 55 54 34 50Z" fill="#a1deb8"/><path d="M14 66q18-11 36-3t36-3M17 80q15-11 33-3t33-3" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>'
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="' +
    s.header +
    '"/>' +
    icon +
    '</svg>'
  )
}
