import type { IncomingMessage, ServerResponse } from 'node:http'
import { z } from 'zod'
import { pilotRequest, PilotProblem, type Broker } from './pilot'
import { signOutReceipt } from './session'

type WebRequest = IncomingMessage & { body?: unknown }
const origin = 'https://mapnow-five.vercel.app'
const cookie = '__Host-mapnow'
const jwt = /^[a-zA-Z0-9_-]{5,1500}\.[a-zA-Z0-9_-]{5,3100}\.[a-zA-Z0-9_-]{5,1500}$/
function sessionToken(req: WebRequest) {
  const entry = (req.headers.cookie || '')
    .split(';')
    .map((x) => x.trim())
    .find((x) => x.startsWith(cookie + '='))
  return entry?.slice(cookie.length + 1) || ''
}
function writeSession(res: ServerResponse, value: string, seconds: number) {
  res.setHeader(
    'Set-Cookie',
    cookie + '=' + value + '; Max-Age=' + seconds + '; Path=/; Secure; HttpOnly; SameSite=Strict',
  )
}
function failure(status: number, message: string): never {
  throw new PilotProblem(status, message)
}
function connect(token: string, env: NodeJS.ProcessEnv, transport: typeof fetch): Broker {
  const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key, MAPNOW_PILOT_KEY: gate } = env
  if (
    env.MAPNOW_PILOT !== 'enabled' ||
    !url ||
    !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url) ||
    !key?.startsWith('sb_publishable_') ||
    !gate ||
    !/^[a-f0-9]{64}$/.test(gate)
  )
    failure(503, 'Pilot access is unavailable.')
  if (!jwt.test(token) || token.length > 3600) failure(401, 'Sign in to continue.')
  return async (op, payload) => {
    const res = await transport(url + '/rest/v1/rpc/mapnow_pilot', {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(20000),
      headers: {
        apikey: key,
        Authorization: 'Bearer ' + token,
        'Content-Profile': 'api',
        'Content-Type': 'application/json',
        'x-mapnow-gate': gate,
      },
      body: JSON.stringify({ op, payload }),
    }).catch(() => failure(503, 'The exercise could not connect. Try again.'))
    if (res.status === 401) failure(401, 'Sign in to continue.')
    if (res.status === 403) failure(403, 'Pilot access is unavailable for this account or project.')
    if (!res.ok) {
      const fault = await res.json().catch(() => null)
      if (fault?.code === '40001' || fault?.code === '23505')
        failure(409, 'The project changed. Reopen it before continuing.')
      if (fault?.message === 'Pilot project limit')
        failure(409, 'This account has eight training projects. Open an existing sample.')
      if (fault?.code === '23514')
        failure(413, 'This exercise reached its storage limit. Start a fresh sample.')
      if (op === 'analyse' && res.status === 400)
        failure(400, 'Unable to verify the selected geometry. Review its source.')
      failure(503, 'The pilot could not complete the request. Try again.')
    }
    return res.json()
  }
}

export async function workspace(
  req: WebRequest,
  res: ServerResponse,
  env = process.env,
  transport = fetch,
) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  const json = (status: number, value: unknown) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.statusCode = status
    res.end(JSON.stringify(value))
  }
  try {
    const { method, headers } = req
    if (method !== 'GET' && method !== 'POST') failure(405, 'Unsupported method.')
    if (
      headers.host !== new URL(origin).host ||
      (headers['sec-fetch-site'] && headers['sec-fetch-site'] !== 'same-origin')
    )
      failure(403, 'Use the MapNow site.')
    if (method === 'POST') {
      if (headers.origin !== origin || headers['x-mapnow'] !== 'pilot')
        failure(403, 'Use the MapNow site.')
      if (!/^application\/json(?:;|$)/i.test(headers['content-type'] || ''))
        failure(415, 'Only exercise commands are accepted.')
      if (Number(headers['content-length']) > 196608) failure(413, 'Exercise request too large.')
    }
    const query = new URL(req.url || '', origin).searchParams
    const route = query.get('route') || ''
    let body = req.body
    if (method === 'POST' && body === undefined) {
      let text = ''
      req.setEncoding('utf8')
      for await (const part of req) {
        text += part
        if (text.length > 196608) failure(413, 'Exercise request too large.')
      }
      body = JSON.parse(text)
    }
    if (
      method === 'POST' &&
      (!body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Buffer.byteLength(JSON.stringify(body)) > 196608)
    )
      failure(400, 'Check the exercise fields.')
    if (method === 'POST' && route === '/session/sign-out') {
      const token = sessionToken(req)
      writeSession(res, '', 0)
      const ok = await signOutReceipt(env, token, transport)
      json(200, { signedOut: true, revoked: ok })
      return
    }
    if (method === 'POST' && route === '/session') {
      const token = z.object({ accessToken: z.string() }).strict().parse(body).accessToken
      const ready = await connect(token, env, transport)('session', {})
      if (ready?.active !== true) failure(403, 'Invitation unavailable.')
      writeSession(res, token, 3300)
      json(200, { active: true })
      return
    }
    const broker = connect(sessionToken(req), env, transport)
    if (method === 'GET' && route === '/session') {
      const ready = await broker('session', {})
      json(200, { active: ready?.active === true })
      return
    }
    if (method === 'POST' && route === '/projects') await broker('session', {})
    const result = await pilotRequest({ method, route, query, body }, broker)
    if ('file' in result) {
      const f = result.file
      res.statusCode = 200
      res.setHeader('Content-Type', f.type)
      res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; sandbox")
      res.setHeader(
        'Content-Disposition',
        (f.download ? 'attachment' : 'inline') +
          '; filename="' +
          f.name.replace(/[^a-zA-Z0-9._-]/g, '_') +
          '"',
      )
      res.setHeader('Content-Length', f.bytes.length)
      res.end(f.bytes)
    } else json(200, result.json)
  } catch (e) {
    if (e instanceof PilotProblem) {
      if (e.status === 401) writeSession(res, '', 0)
      json(e.status, { message: e.message })
    } else if (e instanceof SyntaxError || e instanceof z.ZodError) {
      json(400, { message: 'Check the training fields and try again.' })
    } else {
      // Do not echo local paths, database errors, credentials or project data.
      json(400, {
        message: 'The exercise could not be completed. Check the selected design, survey and revision.',
      })
    }
  }
}
export default async function handler(req: WebRequest, res: ServerResponse) {
  return workspace(req, res)
}
