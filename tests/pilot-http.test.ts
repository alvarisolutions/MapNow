import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, request, type OutgoingHttpHeaders } from 'node:http'
import { once } from 'node:events'
import { workspace } from '../apps/worker/pilot-http'

const origin = 'https://mapnow-five.vercel.app'
const env = {
  MAPNOW_PILOT: 'enabled',
  SUPABASE_URL: 'https://' + 'x'.repeat(20) + '.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_offline',
  MAPNOW_PILOT_KEY: 'b'.repeat(64),
}
const placeholder = 'local.opaque.value'
const session = '__Host-mapnow=' + placeholder
const securityHeaders = {
  host: new URL(origin).host,
  origin,
  'sec-fetch-site': 'same-origin',
  'content-type': 'application/json',
  'x-mapnow': 'pilot',
}

test('The invited gateway sets a protected cookie only after confirmation and fails closed', async (t) => {
  const calls: { url: string; init?: RequestInit }[] = []
  let config: NodeJS.ProcessEnv = {}
  let respond = async () => Response.json({ active: true })
  const gateway = createServer((req, res) => {
    void workspace(req, res, config, async (url, init) => {
      calls.push({ url: String(url), init })
      return respond()
    })
  })
  gateway.listen(0, '127.0.0.1')
  await once(gateway, 'listening')
  t.after(() => {
    gateway.closeAllConnections()
    gateway.close()
  })
  const address = gateway.address()
  assert.ok(address && typeof address === 'object')
  const { port } = address
  async function invoke(
    route: string,
    body?: unknown,
    extra: OutgoingHttpHeaders = {},
    method = body ? 'POST' : 'GET',
  ) {
    const call = request({
      host: '127.0.0.1',
      port,
      method,
      path: '/api/workspace?route=' + encodeURIComponent(route),
      headers: { ...securityHeaders, ...extra },
    })
    call.end(body ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined)
    const [res] = await once(call, 'response')
    const chunks = []
    for await (const part of res) chunks.push(part)
    const text = Buffer.concat(chunks).toString()
    assert.match(res.headers['cache-control'], /no-store/)
    assert.equal(res.headers['x-content-type-options'], 'nosniff')
    assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow')
    assert.ok(
      !text.includes(placeholder) && !text.includes(env.MAPNOW_PILOT_KEY) && !text.includes('sensitive'),
    )
    return { status: res.statusCode, cookie: res.headers['set-cookie']?.[0], data: JSON.parse(text) }
  }
  const credentials = { accessToken: placeholder }
  assert.equal((await invoke('/session', credentials)).status, 503)
  config = env
  assert.equal((await invoke('/session', undefined, {}, 'DELETE')).status, 405)
  for (const headers of [
    { origin: 'https://other.invalid' },
    { host: 'other.invalid' },
    { 'sec-fetch-site': 'cross-site' },
    { 'x-mapnow': '' },
  ]) {
    assert.equal((await invoke('/session', credentials, headers)).status, 403)
  }
  assert.equal((await invoke('/session', credentials, { 'content-type': 'text/plain' })).status, 415)
  assert.equal((await invoke('/session', '{')).status, 400)
  assert.equal((await invoke('/session', { ...credentials, extra: true })).status, 400)
  assert.equal((await invoke('/session', { accessToken: 'invalid' })).status, 401)
  assert.equal((await invoke('/projects')).status, 401)
  assert.equal(
    (await invoke('/projects', undefined, { cookie: '__Host-mapnow2=' + placeholder })).status,
    401,
  )
  assert.equal(
    (await invoke('/projects', undefined, { cookie: session, 'sec-fetch-site': 'cross-site' })).status,
    403,
  )
  assert.equal((await invoke('/session', { accessToken: 'a'.repeat(197000) })).status, 413)
  assert.equal(calls.length, 0)
  respond = async () => Response.json({ active: false })
  const blocked = await invoke('/session', credentials)
  assert.equal(blocked.status, 403)
  assert.equal(blocked.cookie, undefined)
  respond = async () => Response.json({ active: true })
  const approved = await invoke('/session', credentials)
  assert.deepEqual(approved.data, { active: true })
  assert.equal(approved.cookie, session + '; Max-Age=3300; Path=/; Secure; HttpOnly; SameSite=Strict')
  const exchange = calls.at(-1)!
  assert.equal(exchange.url, env.SUPABASE_URL + '/rest/v1/rpc/mapnow_pilot')
  assert.equal(exchange.init?.redirect, 'error')
  const headers = new Headers(exchange.init?.headers)
  assert.equal(headers.get('authorization'), 'Bearer ' + placeholder)
  assert.equal(headers.get('x-mapnow-gate'), env.MAPNOW_PILOT_KEY)
  assert.equal(headers.get('content-profile'), 'api')
  assert.deepEqual(JSON.parse(String(exchange.init?.body)), { op: 'session', payload: {} })
  const profile = { cookie: 'language=en; ' + session }
  respond = async () => Response.json({ projects: [], inbox: false, pending: null })
  const list = await invoke('/projects', undefined, profile)
  assert.equal(list.status, 200)
  assert.deepEqual(list.data.projects, [])
  assert.ok(!('inbox' in list.data))
  assert.equal((await invoke('/enquiries', { id: 'unrecognised', confirm: true }, profile)).status, 400)
  assert.deepEqual(
    list.data.cases.map((item: any) => item.id),
    ['MN00', 'WB07'],
  )
  respond = async () =>
    Response.json({ pending: 2, latest: 1234, email: 'ignored@example.invalid', rows: [{}] })
  assert.deepEqual((await invoke('/enquiries/pending', undefined, profile)).data, {
    pending: 2,
    latest: 1234,
  })
  assert.deepEqual(JSON.parse(String(calls.at(-1)?.init?.body)), { op: 'pending', payload: {} })
  assert.equal((await invoke('/studio', undefined, profile)).status, 404)
  for (const [status, code, expected] of [
    [403, '42501', 403],
    [409, '40001', 409],
    [400, '23514', 413],
    [500, 'XX000', 503],
    [401, '401', 401],
  ] as const) {
    respond = async () => Response.json({ message: 'sensitive', code }, { status })
    const result = await invoke('/projects', undefined, profile)
    assert.equal(result.status, expected)
    if (status === 401) assert.match(result.cookie, /Max-Age=0/)
  }
  respond = async () => {
    throw Error('sensitive')
  }
  assert.equal((await invoke('/projects', undefined, profile)).status, 503)
  const signout = await invoke('/session/sign-out', {}, profile)
  assert.deepEqual(signout.data, { signedOut: true, revoked: false })
  assert.match(signout.cookie, /Max-Age=0/)
  respond = async () => new Response(null, { status: 204 })
  assert.deepEqual((await invoke('/session/sign-out', {}, profile)).data, {
    signedOut: true,
    revoked: true,
  })
  assert.equal(calls.at(-1)?.url, env.SUPABASE_URL + '/auth/v1/logout?scope=local')
})
