// Provider-neutral read contract. No vendor endpoint, key or permission is inferred.
import { hash, now, check } from './data'
export type Grant = {
  id: string
  version: string
  credit: string
  date: string
  expires: string
  uses: ('view' | 'process' | 'cache' | 'print' | 'vector' | 'review')[]
  coverage: number[]
}
export type Page = {
  version: string
  total: number
  items: { id: string; geometry: unknown }[]
  cursor?: string
}
export type Adapter = {
  describe: () => Promise<Grant>
  fetch: (extent: number[], signal: AbortSignal, cursor?: string) => Promise<Page>
}
export function permitted(grant: Grant, uses: Grant['uses'], extent: number[]) {
  check(
    grant.id &&
      grant.version &&
      grant.credit &&
      Date.parse(grant.date) <= Date.now() &&
      Date.parse(grant.expires) > Date.now() &&
      uses.every((op) => grant.uses.includes(op)),
    'HOLD_RIGHTS',
  )
  const [w, s, e, n] = grant.coverage
  check(
    extent.length === 4 &&
      extent.every(Number.isFinite) &&
      extent[0] >= w &&
      extent[1] >= s &&
      extent[2] <= e &&
      extent[3] <= n &&
      extent[2] > extent[0] &&
      extent[3] > extent[1],
    'OUTSIDE_COVERAGE',
  )
}
export async function snapshot(provider: Adapter | undefined, extent: number[], uses: Grant['uses']) {
  check(provider, 'No approved provider')
  const grant = await provider.describe()
  permitted(grant, uses, extent)
  const items = new Map<string, Page['items'][number]>()
  const visited = new Set<string>()
  let cursor: string | undefined, total: number | undefined
  const signal = AbortSignal.timeout(15000)
  do {
    signal.throwIfAborted()
    const page = await provider.fetch(extent, signal, cursor)
    total ??= page.total
    check(
      total === page.total &&
        Number.isSafeInteger(total) &&
        total >= 0 &&
        total <= 50000 &&
        page.version === grant.version,
      'INCOMPLETE_PROVIDER',
    )
    for (const f of page.items) {
      check(
        f.id &&
          f.geometry &&
          (!items.has(f.id) || JSON.stringify(items.get(f.id)) === JSON.stringify(f)),
        'INCOMPLETE_PROVIDER',
      )
      items.set(f.id, f)
    }
    cursor = page.cursor
    if (cursor) {
      check(!visited.has(cursor) && visited.size < 99, 'INCOMPLETE_PROVIDER')
      visited.add(cursor)
    }
  } while (cursor)
  check(items.size === total, 'INCOMPLETE_PROVIDER')
  const features = [...items.values()]
  const current = await provider.describe()
  permitted(current, uses, extent)
  check(current.id === grant.id && current.version === grant.version, 'INCOMPLETE_PROVIDER')
  return { grant, total, extent, retrieved: now(), checksum: hash(JSON.stringify(features)), features }
}
