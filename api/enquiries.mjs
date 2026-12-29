import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'

const topics = new Set(['workflow', 'brief', 'revision', 'report', 'coverage'])
const valid = (s, n) =>
  typeof s === 'string' && s.length <= n && !!s.trim() && !/[\x00-\x1f\x7f]/.test(s)
const received = { received: true }
const rejected = { received: false }

export async function submit({ headers, method, body }, env = process.env, send = fetch) {
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, MAPNOW_ENQUIRY_KEY } = env
  if (method !== 'POST') return [405, rejected]
  if (
    headers.origin !== 'https://mapnow-five.vercel.app' ||
    (headers['sec-fetch-site'] && headers['sec-fetch-site'] !== 'same-origin')
  )
    return [403, rejected]
  if (!/^application\/json(?:;|$)/i.test(headers['content-type'] || '')) return [415, rejected]
  if (Number(headers['content-length']) > 3072) return [413, rejected]
  if (
    env.MAPNOW_ENQUIRIES !== 'enabled' ||
    !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(SUPABASE_URL || '') ||
    !SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_') ||
    !/^[a-f0-9]{64}$/.test(MAPNOW_ENQUIRY_KEY || '')
  )
    return [503, rejected]
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).some((k) => !['email', 'name', 'organisation', 'topic', 'website'].includes(k)) ||
    Buffer.byteLength(JSON.stringify(body), 'utf8') > 3072
  )
    return [400, rejected]
  const { name, email, organisation, topic, website } = body
  if (
    website ||
    !valid(name, 60) ||
    !valid(organisation, 110) ||
    !valid(email, 254) ||
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/u.test(email.trim()) ||
    !topics.has(topic)
  )
    return [400, rejected]
  const address = String(headers['x-vercel-forwarded-for'] || headers['x-real-ip'] || '')
    .split(',')[0]
    .trim()
  if (!isIP(address)) return [503, rejected]
  // Quota checks use an opaque, day-specific token. Do not store the request address.
  const origin_hash = createHmac('sha256', MAPNOW_ENQUIRY_KEY)
    .update(new Date().toISOString().slice(0, 10) + '|' + address)
    .digest('hex')
  try {
    const response = await send(SUPABASE_URL + '/rest/v1/rpc/mapnow_request_demo', {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(9000),
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        'x-mapnow-gate': MAPNOW_ENQUIRY_KEY,
        'Content-Profile': 'api',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        payload: {
          name: name.trim(),
          email: email.trim(),
          organisation: organisation.trim(),
          topic,
          origin_hash,
        },
      }),
    })
    if (!response.ok) return [503, rejected]
    const result = await response.json()
    if (result === 'limited') return [429, rejected]
    if (result === 'received') return [201, received]
  } catch {
    // Never log personal data, request headers or provider errors.
  }
  return [503, rejected]
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Allow', 'POST')
  const [code, outcome] = await submit(req)
  if (code === 429) res.setHeader('Retry-After', '600')
  return res.status(code).json(outcome)
}
