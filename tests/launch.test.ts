import test from 'node:test'
import assert from 'node:assert/strict'
import { submit } from '../api/enquiries.mjs'
import { launchContent } from '../apps/site/launch'
import { storyContent } from '../apps/site/story-markup'
import film from '../apps/site/story.json'
import stream from '../apps/site/stream.json'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
const env = {
  MAPNOW_ENQUIRIES: 'enabled',
  MAPNOW_ENQUIRY_KEY: 'a'.repeat(64),
  SUPABASE_URL: 'https://' + 'x'.repeat(20) + '.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock',
}
test('On-demand sections match every chapter and only request the same-origin film', () => {
  const data = readFileSync('apps/site/public/story/' + stream.name)
  const id = createHash('sha256').update(data).digest('hex').slice(0, 10)
  assert.equal(stream.name, 'Redwood-Road-' + id + '.mp4')
  assert.equal(data.length, stream.bytes)
  const parts = stream.segments
  assert.equal(parts[0][0], 0)
  assert.ok(data.subarray(0, parts[0][1]).equals(Buffer.from(stream.head, 'base64')))
  assert.equal(parts.at(-1)![0], film.seconds)
  for (let i = 0; i < parts.length - 1; i++) {
    const [time, start] = parts[i]
    const [endTime, end] = parts[i + 1]
    assert.ok(endTime > time && endTime - time <= 2.001)
    assert.ok(end > start && end - start < 750000)
    assert.equal(data.toString('ascii', start + 4, start + 8), 'moof')
    const next = start + data.readUInt32BE(start)
    assert.equal(data.toString('ascii', next + 4, next + 8), 'mdat')
    assert.equal(next + data.readUInt32BE(next), end)
  }
  for (const chapter of film.chapters) assert.ok(parts.some(([time]) => time === chapter.start))
  const config = JSON.parse(readFileSync('vercel.json', 'utf8'))
  const policy = config.headers.find((rule: { source: string }) => rule.source.startsWith('/watch('))
    .headers[0].value
  assert.match(policy, /connect-src 'self';/)
  assert.match(policy, /media-src 'self' blob:;/)
  assert.doesNotMatch(policy, /unsafe-inline|https?:|\*/)
})
const headers = {
  'content-type': 'application/json',
  'x-vercel-forwarded-for': '192.0.2.1',
  origin: 'https://mapnow-five.vercel.app',
}
const req = {
  headers,
  method: 'POST',
  body: {
    email: 'person@example.invalid',
    organisation: 'Example',
    name: 'Sample',
    topic: 'report',
    website: '',
  },
}
test('Public actions match the installed launch profile', () => {
  const source = readFileSync('apps/site/index.html', 'utf8')
  const site = launchContent(source, false, false)
  assert.doesNotMatch(site, /id="enquiry"|\/sign-in|Supabase register/)
  assert.match(site, /https:\/\/catalise.com.au\/contact/)
  assert.match(site, /id="contact-options"/)
  const connected = launchContent(source, true, true)
  assert.match(connected, /id="enquiry"/)
  assert.match(connected, /href="\/sign-in"/)
  assert.doesNotMatch(connected, /id="contact-options"/)
})
test('Both landing pages explain routine work, specialist decisions and the limits of the pilot', () => {
  const source = readFileSync('apps/site/index.html', 'utf8')
  for (const connected of [false, true]) {
    const html = launchContent(source, connected, connected)
    const intro = html.slice(html.indexOf('<main'), html.indexOf('<figure'))
    const problems = html.slice(html.indexOf('id="workflow"'), html.indexOf('id="specialists"'))
    const roles = html.slice(html.indexOf('id="specialists"'), html.indexOf('id="questions"'))
    assert.match(intro, /environmental consultants/i)
    assert.match(intro, /<h1>Generate maps.*in minutes.*<\/h1>/i)
    assert.match(intro, /in-house/i)
    assert.match(intro, /lead times/i)
    assert.match(intro, /save on repeat drafting/i)
    assert.equal((intro.match(/href="\/watch" data-film/g) || []).length, 1)
    assert.doesNotMatch(
      html,
      /<video|data-rev=|data-play=|class="chooser"|walkthrough\.mp4|Example Road|Smith Street|Sample Avenue|Maya’s project/,
    )
    assert.match(html, /18\.25 seconds/)
    assert.match(html, /professional review take additional time/)
    assert.match(html, /haven’t measured customer turnaround or savings/)
    assert.match(intro, /draft maps/i)
    assert.match(intro, /fictional/i)
    assert.match(intro, /automates routine cartography/i)
    assert.match(problems, /keep mapping off the critical path/i)
    assert.match(problems, /sets the scale, draws the layers and adds labels and a legend/i)
    assert.match(problems, /affected sheets/i)
    assert.match(problems, /report extract/i)
    assert.match(roles, /cartographer.*complex maps/i)
    assert.match(roles, /ecologist.*survey/i)
    assert.match(roles, /withholds the affected total/i)
    assert.doesNotMatch(html, /\d+% (faster|less|lower|reduction)|guaranteed turnaround/i)
  }
})
test('The standalone story starts with business value, follows one site and preserves the practice tools', () => {
  const watch = storyContent(readFileSync('apps/site/watch.html', 'utf8'))
  const practice = readFileSync('apps/site/practice.html', 'utf8')
  const media = (ext: string) =>
    readFileSync('apps/site/public/story/MapNow-Redwood-Road.' + ext, 'utf8')
  assert.equal(film.seconds, 261.56)
  assert.deepEqual(
    film.chapters.map((c) => c.id),
    [
      'why',
      'brief',
      'generate',
      'site',
      'water',
      'survey',
      'clearing',
      'compare',
      'report',
      'review',
      'meeting',
    ],
  )
  assert.match(film.chapters[0].lines.join(' '), /in minutes.*lead times.*save money/i)
  assert.match(film.chapters[0].lines.join(' '), /automates the drafting.*off the critical path/i)
  assert.doesNotMatch(JSON.stringify(film), /Example Road|Sample Avenue|overdue|due on Friday/i)
  assert.match(JSON.stringify(film), /Redwood Road and Smith Street/)
  assert.match(film.chapters[1].lines.join(' '), /fictional subdivision on Redwood Road/)
  assert.match(watch, /AI-generated imagery/)
  assert.match(watch, /4:22/)
  assert.doesNotMatch(watch, /\/films\b|map-library|\/tour\/|coterra|supabase\.co/i)
  const transcript = media('txt')
  const cues = media('vtt')
    .trim()
    .split(/\r?\n\r?\n/)
    .slice(1)
  assert.equal(cues.length, 74)
  assert.equal(
    cues.map((c) => c.split(/\r?\n/).slice(1).join(' ')).join(' '),
    film.chapters.flatMap((c) => c.lines).join(' '),
  )
  for (const [i, c] of film.chapters.entries()) {
    assert.ok(c.start < film.seconds && (i ? c.start > film.chapters[i - 1].start : c.start === 0))
    assert.ok(watch.includes('data-section="' + c.id + '" data-seconds="' + c.start + '"'))
    for (const line of c.lines) assert.ok(transcript.includes(line))
  }
  for (const id of ['maps', 'training', 'example', 'survey-gap'])
    assert.ok(practice.includes('id="' + id + '"'))
  assert.match(practice, /walkthrough\.mp4/)
})
test('Only valid same-origin enquiries can reach the private demo register', async () => {
  const fail = async () => {
    throw Error('Not expected')
  }
  for (const [request, code] of [
    [{ ...req, method: 'GET' }, 405],
    [{ ...req, headers: { ...headers, origin: 'https://example.invalid' } }, 403],
    [{ ...req, headers: { ...headers, 'content-type': 'text/plain' } }, 415],
    [{ ...req, headers: { ...headers, 'content-length': '5000' } }, 413],
    [{ ...req, body: { ...req.body, name: '  ' } }, 400],
    [{ ...req, body: { ...req.body, email: 'wrong' } }, 400],
    [{ ...req, body: { ...req.body, website: 'example.invalid' } }, 400],
    [{ ...req, body: { ...req.body, source: 'upload' } }, 400],
    [{ ...req, headers: { ...headers, 'x-vercel-forwarded-for': '' } }, 503],
  ] as const)
    assert.deepEqual(await submit(request, env, fail), [code, { received: false }])
  assert.deepEqual(await submit(req, {}, fail), [503, { received: false }])
  assert.deepEqual(await submit(req, env, fail), [503, { received: false }])
  for (const [result, code] of [
    ['received', 201],
    ['limited', 429],
    ['unknown', 503],
  ] as const) {
    let sent = ''
    const answer = await submit(req, env, async (url, init) => {
      assert.equal(url, env.SUPABASE_URL + '/rest/v1/rpc/mapnow_request_demo')
      sent = String(init?.body)
      return Response.json(result)
    })
    assert.deepEqual(answer, [code, { received: code === 201 }])
    assert.ok(!sent.includes('192.0.2.1') && !sent.includes(env.MAPNOW_ENQUIRY_KEY))
    assert.match(JSON.parse(sent).payload.origin_hash, /^[a-f0-9]{64}$/)
  }
})
