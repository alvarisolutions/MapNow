export async function signOutReceipt(env: NodeJS.ProcessEnv, token: string, transport: typeof fetch) {
  const url = env.SUPABASE_URL,
    key = env.SUPABASE_PUBLISHABLE_KEY
  if (!token || !url || !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url) || !key) return false
  const answer = await transport(url + '/auth/v1/logout?scope=local', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(6000),
    headers: { apikey: key, authorization: 'Bearer ' + token },
  }).catch(() => null)
  return !!answer?.ok
}
