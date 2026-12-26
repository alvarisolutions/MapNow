import { createClient } from '@supabase/supabase-js'
import { createMapNowAdapter } from './test-kit/platform-adapter.mjs'
const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, MAPNOW_TEST_JWT } = process.env
if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY || !MAPNOW_TEST_JWT)
  throw Error(
    'Authenticated synthetic Supabase session required. For local embedded mode run npm run test:local.',
  )
const client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  accessToken: async () => MAPNOW_TEST_JWT,
})
export default createMapNowAdapter(client)
