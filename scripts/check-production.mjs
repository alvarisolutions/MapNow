// Read-only public release checks. Never sends customer contact information.
import { inspectPublic } from './public-inventory.mjs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import stream from '../apps/site/stream.json' with { type: 'json' }
import overviewStream from '../apps/site/overview-stream.json' with { type: 'json' }
import wattlebendStream from '../apps/site/wattlebend-stream.json' with { type: 'json' }
const origin = 'https://mapnow-five.vercel.app'
const connected = process.argv.includes('--connected')
const stage = process.env.MAPNOW_STAGE || (connected ? '.release/connected' : '.release/mapnow')
const directory = join(stage, 'public')
const sum = (data) => createHash('sha256').update(data).digest('hex')
const request = (path, options = {}) =>
  fetch(origin + path, { redirect: 'manual', signal: AbortSignal.timeout(90000), ...options })

// A whole-film checksum can take longer than a page or a playback range.
// Keep the 90 s first-byte and idle limits, even on a slow full download.
async function verifyAsset(name, local) {
  const url = name === 'index.html' ? '/' : '/' + name
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 90000)
  const start = Date.now()
  const hash = createHash('sha256')
  let bytes = 0
  if (name.endsWith('.mp4')) console.log('Downloading', name, local.length, 'bytes')
  try {
    const response = await request(url, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(300000)]),
    })
    assert.equal(response.status, 200, name)
    for await (const chunk of response.body) {
      timer.refresh()
      bytes += chunk.length
      assert.ok(bytes <= local.length, 'Response larger than the reviewed asset')
      hash.update(chunk)
    }
    assert.equal(bytes, local.length)
    assert.equal(hash.digest('hex'), sum(local))
    if (name.endsWith('.mp4')) console.log('Matched', name, Date.now() - start, 'ms')
    return response
  } catch (cause) {
    throw new Error('Failed to verify ' + url + ' after ' + bytes + ' of ' + local.length + ' bytes', {
      cause,
    })
  } finally {
    clearTimeout(timer)
  }
}

const files = await inspectPublic(directory, connected)
// Old bookmarks, downloaded guides and forwarded links must still land on this set.
const config = JSON.parse(await readFile(join(directory, '..', 'vercel.json'), 'utf8'))
const legacy = config.redirects.filter(({ source }) => source.includes('Example-Road'))
assert.equal(legacy.length, 5)
for (const { source, destination } of legacy) {
  assert.ok(destination.includes('Redwood-Road') && files.includes(destination.slice(1)))
  const redirect = await request(source)
  await redirect.body?.cancel()
  assert.equal(redirect.status, 308, source)
  assert.equal(new URL(redirect.headers.get('location'), origin).href, origin + destination)
  // Follow only the known local destination. Do not re-download entire films.
  const movie = destination.endsWith('.mp4')
  const next = await request(destination, movie ? { headers: { Range: 'bytes=0-255' } } : {})
  const local = await readFile(join(directory, destination.slice(1)))
  assert.equal(next.status, movie ? 206 : 200)
  assert.deepEqual(Buffer.from(await next.arrayBuffer()), movie ? local.subarray(0, 256) : local)
}
for (const name of files) {
  const local = await readFile(join(directory, name))
  const response = await verifyAsset(name, local)
  if (name === 'index.html') {
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(response.headers.get('x-frame-options'), 'DENY')
    assert.match(response.headers.get('content-security-policy') || '', /frame-ancestors 'none'/)
    assert.match(local.toString(), /href="\/overview" data-film="overview"/)
    assert.equal(local.toString().includes('action="/api/enquiries"'), connected)
    assert.equal(local.toString().includes('href="/sign-in"'), connected)
    assert.doesNotMatch(local.toString(), /<a\b[^>]*href="(?:https?:)?\/\//i)
    assert.doesNotMatch(local.toString(), /map-library/)
  }
  if (name === 'sitemap.xml' || name === 'robots.txt')
    assert.doesNotMatch(local.toString(), /map-library|\/films|\/tour\//)
  if (name === 'index.html') {
    assert.match(local.toString(), /href="\/watch" data-film/)
    assert.doesNotMatch(local.toString(), /<video|data-rev=|data-play=/)
  }
  if (['overview.html', 'watch.html', 'wattlebend.html', 'practice.html'].includes(name)) {
    const clean = await request('/' + name.slice(0, -5))
    assert.equal(clean.status, 200)
    assert.equal(sum(Buffer.from(await clean.arrayBuffer())), sum(local))
    for (const res of [clean, response]) {
      const policy = res.headers.get('content-security-policy') || ''
      assert.match(policy, /media-src 'self'/)
      if (name !== 'practice.html') {
        assert.match(policy, /media-src 'self' blob:;/)
        assert.match(policy, /connect-src 'self';/)
      } else assert.match(policy, /connect-src 'none'/)
      assert.doesNotMatch(policy, /unsafe-inline|\.supabase\.co/)
    }
  }
  if (
    [
      'story/MapNow-In-Minutes.mp4',
      'story/' + overviewStream.name,
      'story/MapNow-Redwood-Road.mp4',
      'story/MapNow-Wattlebend.mp4',
      'story/' + stream.name,
      'story/' + wattlebendStream.name,
    ].includes(name)
  ) {
    assert.match(response.headers.get('content-type') || '', /video\/mp4/)
    for (const at of [0, Math.floor(local.length / 2), local.length - 1024]) {
      const range = await request('/' + name, { headers: { Range: 'bytes=' + at + '-' + (at + 1023) } })
      assert.equal(range.status, 206)
      assert.deepEqual(Buffer.from(await range.arrayBuffer()), local.subarray(at, at + 1024))
    }
  }
  if (name.startsWith('tour/')) {
    assert.match(response.headers.get('x-robots-tag') || '', /noindex, nofollow/)
    if (name.endsWith('.mp4')) {
      assert.match(response.headers.get('content-type') || '', /video\/mp4/)
      const range = await request('/' + name, { headers: { Range: 'bytes=1024-2047' } })
      assert.equal(range.status, 206)
      assert.deepEqual(Buffer.from(await range.arrayBuffer()), local.subarray(1024, 2048))
    }
  }
  if (name === 'films.html') {
    const clean = await request('/films')
    assert.equal(clean.status, 200)
    assert.equal(sum(Buffer.from(await clean.arrayBuffer())), sum(local))
    for (const res of [clean, response]) {
      assert.match(res.headers.get('x-robots-tag') || '', /noindex, nofollow/)
      const policy = res.headers.get('content-security-policy') || ''
      assert.match(policy, /media-src 'self' blob:;/)
      assert.match(policy, /frame-src 'none'/)
      assert.match(policy, /connect-src 'self';/)
      assert.doesNotMatch(policy, /unsafe-inline|\.supabase\.co/)
    }
  }
  if (name === 'map-library.html') {
    const clean = await request('/map-library')
    assert.equal(clean.status, 200)
    assert.equal(sum(Buffer.from(await clean.arrayBuffer())), sum(local))
    for (const res of [clean, response]) {
      assert.match(res.headers.get('x-robots-tag') || '', /noindex, nofollow/)
      assert.equal(res.headers.get('referrer-policy'), 'no-referrer')
      const policy = res.headers.get('content-security-policy') || ''
      assert.match(policy, /frame-src [^;]*https:\/\/files\.dwer\.wa\.gov\.au/)
      assert.match(policy, /connect-src 'none'/)
      assert.doesNotMatch(policy, /unsafe-inline|\.supabase\.co/)
    }
  }
}
const movie = await request('/walkthrough.mp4', { headers: { Range: 'bytes=100000-100512' } })
assert.equal(movie.status, 206)
assert.equal((await movie.arrayBuffer()).byteLength, 513)
if (connected) {
  const shell = sum(await readFile(join(directory, 'pilot.html')))
  const workspace = config.headers.find((rule) => rule.source.includes('sign-in')) || config.headers[0]
  const csp = workspace.headers.find((h) => h.key === 'Content-Security-Policy').value
  const endpoint = csp.match(/connect-src 'self' (https:\/\/[a-z0-9]{20}\.supabase\.co)/)?.[1]
  assert.ok(endpoint, 'A protected workspace requires its own approved Auth origin.')
  for (const path of [
    '/sign-in',
    '/projects',
    '/projects/new',
    '/p/verification',
    '/settings',
    '/training',
    '/enquiries',
    '/reviews',
  ]) {
    const response = await request(path)
    assert.equal(response.status, 200, path)
    assert.equal(sum(Buffer.from(await response.arrayBuffer())), shell, path)
    const applied = response.headers.get('content-security-policy') || ''
    const policy = applied.split(';').map((rule) => rule.trim())
    assert.ok(
      policy.includes("connect-src 'self' " + endpoint),
      'Missing or unexpected Auth origin for ' + path,
    )
    assert.ok(policy.includes("worker-src 'self' blob:"), 'Map worker not permitted on ' + path)
    assert.ok(policy.includes("script-src 'self'"), 'Unexpected script policy on ' + path)
  }
  for (const route of ['/projects', '/enquiries', '/enquiries/pending', '/session']) {
    const response = await request('/api/workspace?route=' + encodeURIComponent(route))
    assert.equal(response.status, 401, route)
    assert.match(response.headers.get('cache-control') || '', /no-store/)
    assert.deepEqual(Object.keys(await response.json()), ['message'])
  }
  const method = await request('/api/enquiries')
  assert.equal(method.status, 405)
  assert.equal((await method.json()).received, false)
}
for (const path of [
  '/api/projects',
  '/dist-function/api/workspace.mjs',
  '/dist-function/fonts/R.ttf',
  '/apps/worker/pilot-http.ts',
  '/docs/research/coterra-mapping/use-cases.json',
  ...(!connected ? ['/projects', '/sign-in'] : []),
  '/test-studio',
  '/MapNow-Sales-Guide.pdf',
  '/MapNow-Overview-Release.zip',
  '/docs/sales/films/backup-overview.py',
  '/story/MapNow-In-Minutes-mix.wav',
  '/MapNow-Wattlebend-Release.zip',
  '/MapNow-Wattlebend-B.zip',
  '/MapNow-Wattlebend-B-A4.pdf',
  '/docs/consultant-trial/fictional-rehearsal.md',
  '/MapNow-Public-Water-Check.pdf',
  '/docs/sales/films/wattlebend_movie.py',
  '/packages/training/wattlebend/WB07.gpkg',
  '/packages/training/wattlebend/WB07_works_D.dxf',
  '/MapNow-Demo.pptx',
  '/docs/sales/films/series.json',
  '/docs/sales/films/story.json',
  '/story/photography/studio.png',
  '/story/speech.wav',
  '/docs/research/coterra-mapping/use-cases.csv',
  '/MapNow-Demo-Planner.pdf',
  '/MapNow-Pilot-Costs.xlsx',
  '/MapNow-Launch-Kit.zip',
  '/MapNow-Invited-Start.pdf',
  '/MapNow-Redwood-Release.zip',
  '/MapNow-Redwood-Road-B.zip',
  '/MapNow-Redwood-Road-B-A4.zip',
  '/MapNow-Redwood-Road-A-A4.zip',
  '/MapNow-Redwood-Comparison.pdf',
  '/MapNow-Wattlebend-Comparison.pdf',
  '/docs/sales/films/wattlebend_handout.py',
  '/docs/sales/films/backup-wattlebend.py',
  '/MapNow-Redwood-Road-B-A4.pdf',
  '/MapNow-Print-Review.pdf',
  '/MapNow-Redwood-Exercise.zip',
  '/MapNow-Redwood-Road-GIS.zip',
  '/MapNow-Windows-Training.zip',
  '/MapNow-Narration.zip',
  '/MapNow-Voiceover.zip',
  '/MapNow-Source-Index.csv',
  '/docs/sales/films/backup-redwood.py',
  '/docs/sales/films/tour-stream.py',
  '/docs/launch/new-member.sql',
  '/docs/research/coterra-mapping/catalogue.json',
  '/docs/research/coterra-mapping/README.md',
  '/docs/launch/enquiry-manager.sql',
  '/docs/training/index.html',
  '/docs/training/inputs/MN00_S2.gpkg',
  '/test-kit/fixtures/MN00/MN00.gpkg',
  '/not-a-page',
]) {
  const response = await request(path)
  await response.body?.cancel()
  assert.equal(response.status, 404, path)
}
console.log(
  'Verified ' +
    files.length +
    ' public assets, response headers, byte ranges and private route separation.',
)
