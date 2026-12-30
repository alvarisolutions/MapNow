// Business cases are calculated entirely on the visitor's device. Treat
// costs as incremental, avoidable amounts in the same AUD/GST basis.
export const fields = [
  'reports',
  'maps',
  'share',
  'fee',
  'minutes',
  'hourly',
  'software',
  'setup',
] as const
export type Field = (typeof fields)[number]
export const example: Record<Field, number | null> = {
  reports: 12,
  maps: 5,
  share: 60,
  fee: 150,
  minutes: null,
  hourly: null,
  software: null,
  setup: null,
}
export const limits: Record<Field, number> = {
  reports: 10000,
  maps: 500,
  share: 100,
  fee: 100000,
  minutes: 6000,
  hourly: 10000,
  software: 1000000,
  setup: 10000000,
}
export type Estimate = {
  invalid: Field[]
  total?: number
  routine?: number
  gross?: number
  details?: {
    hours: number
    labour: number
    fixed: number
    net: number
    breakEven: number | null
    contribution: number
  }
}
export function estimate(input: Record<Field, number | null>): Estimate {
  const { reports, maps, share, fee, minutes, hourly, software, setup } = input
  const invalid = fields.filter((k) => {
    const n = input[k]
    if (n == null) return example[k] !== null
    if (!Number.isFinite(n) || n < 0 || n > limits[k]) return true
    return ['reports', 'maps'].includes(k)
      ? !Number.isInteger(n)
      : Math.abs(n * 100 - Math.round(n * 100)) > 1e-6
  })
  if (invalid.length || reports == null || maps == null || fee == null || share == null)
    return { invalid }
  const total = reports * maps * 12
  const routine = Math.round((total * share) / 100)
  const gross = (routine * Math.round(fee * 100)) / 100
  const base = { invalid, routine, gross, total }
  if (minutes == null || hourly == null || software == null || setup == null) return base
  const hours = (routine * minutes) / 60
  const labour = hours * hourly
  const fixed = software * 12 + setup
  const contribution =
    (Math.round(fee * 100) * 6000 - Math.round(minutes * 100) * Math.round(hourly * 100)) / 600000
  const net = Math.round((gross - labour - fixed) * 100) / 100
  const breakEven = contribution > 0 ? Math.ceil(Math.max(0, fixed / contribution - 1e-9)) : null
  return { ...base, details: { hours, labour, fixed, net, breakEven, contribution } }
}
