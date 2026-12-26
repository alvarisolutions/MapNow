import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { snapshot, type Adapter } from '../apps/worker/providers'
test('pagination, truncation, rights and confirmed zero are distinct', async () => {
  const extent = [0, 0, 1, 1]
  const adapter: Adapter = {
    describe: async () => ({
      id: 'test',
      credit: 'Synthetic',
      date: '2025-01-01',
      expires: '2099-01-01',
      coverage: extent,
      version: 'v1',
      uses: ['view'],
    }),
    fetch: async (_e, _s, c) => ({
      total: 2,
      version: 'v1',
      cursor: c ? undefined : 'next',
      items: [{ id: c ? 'b' : 'a', geometry: {} }],
    }),
  }
  assert.equal((await snapshot(adapter, extent, ['view'])).features.length, 2)
  await assert.rejects(snapshot(adapter, extent, ['print']), /HOLD_RIGHTS/)
  await assert.rejects(snapshot(adapter, [-1, 0, 1, 1], ['view']), /OUTSIDE_COVERAGE/)
  adapter.fetch = async () => ({ total: 2, version: 'v1', items: [] })
  await assert.rejects(snapshot(adapter, extent, ['view']), /INCOMPLETE_PROVIDER/)
  adapter.fetch = async () => ({ total: 0, version: 'v1', items: [] })
  assert.equal((await snapshot(adapter, extent, ['view'])).total, 0)
  await assert.rejects(snapshot(undefined, extent, ['view']), /No approved provider/)
})
