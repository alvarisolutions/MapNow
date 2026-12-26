import { createMapNowAdapter } from '../../test-kit/platform-adapter.mjs'
export function localAdapter(call) {
  return createMapNowAdapter(
    { schema: () => ({ rpc: async (name, { payload }) => ({ data: await call(name, payload) }) }) },
    { pollMs: 100 },
  )
}
