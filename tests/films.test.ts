import test from 'node:test'
import assert from 'node:assert/strict'
import { closeSync, openSync, readFileSync, readSync, statSync } from 'node:fs'
import { markSvg } from '../packages/brand/mark'
import { libraryMarkup } from '../apps/site/library'
import vercel from '../vercel.json'
import films from '../apps/site/films.json'
import groups from '../docs/research/coterra-mapping/use-cases.json'
import catalogue from '../docs/research/coterra-mapping/catalogue.json'

const source = (p: string) => readFileSync(p, 'utf8').replaceAll('\r\n', '\n')
const pub = (p: string) => source('apps/site/public/' + p)

test('The tour and all seven downloadable films have the advertised sound and caption format', () => {
  const html = pub('films.html')
  assert.equal(html.includes('English narration and captions'), films.spoken)
  assert.equal(html.includes('Silent with on-screen captions'), !films.spoken)
  assert.equal(html.includes('<track kind="captions"'), !films.openCaptions)
  assert.doesNotMatch(html, /<video[^>]*\b(?:muted|autoplay)\b/i)
  for (const name of [films.stem, ...films.chapters.map((c) => c.file)]) {
    const fd = openSync('apps/site/public/tour/' + name + '.mp4', 'r')
    try {
      // Inspect the fast-start movie header only. The private release check decodes every frame.
      const buf = Buffer.alloc(1024 * 1024)
      const head = buf.subarray(0, readSync(fd, buf, 0, buf.length, 0))
      const at = head.indexOf('moov') - 4
      assert.ok(at >= 0 && at < head.indexOf('mdat'), name)
      const end = at + head.readUInt32BE(at)
      assert.ok(end <= head.length, name)
      const moov = head.subarray(at, end)
      assert.ok(moov.includes('vide') && moov.includes('avc1'), name)
      assert.equal(moov.includes('soun'), films.spoken, name)
      assert.equal(moov.includes('mp4a'), films.spoken, name)
    } finally {
      closeSync(fd)
    }
  }
})

test('One MapNow symbol supplies both app surfaces, dark screens and exported sheets', () => {
  assert.equal(pub('mark.svg'), markSvg())
  assert.equal(source('apps/web/public/mark.svg'), markSvg())
  assert.equal(source('apps/web/public/mark-reversed.svg'), markSvg(true))
  assert.match(source('apps/worker/print-page.ts'), /new Resvg\(markSvg\(\)/)
  assert.match(source('apps/worker/sheet.ts'), /pg\.image\(.*'Mark'\)/)
  assert.match(source('apps/web/SignIn.tsx'), /src="\/mark.svg"/)
  assert.match(source('apps/site/index.html'), /src="\/mark.svg"/)
  assert.match(source('docs/training/guide.css'), /mark-reversed\.svg/)
})

test('One relevant chapter per public map, including decisions and specialist examples', () => {
  const html = libraryMarkup()
  assert.deepEqual(
    films.chapters.map((c) => c.slug),
    ['overview', ...groups.map((g) => g.slug)],
  )
  assert.equal(groups.length, 6)
  assert.equal((html.match(/href="\/films#/g) || []).length, catalogue.sheets.length)
  for (const s of catalogue.sheets) {
    const selected = groups.filter((g) => g.topics.includes(s.topic))
    assert.equal(selected.length, 1)
    const [chapter] = selected
    assert.ok(chapter.review && chapter.proof && chapter.ask)
    const start = html.indexOf('data-id="' + s.source + '-' + s.page + '"')
    assert.ok(start !== -1)
    const card = html.slice(start, html.indexOf('</article>', start))
    assert.ok(card.includes('href="/films#' + chapter.slug + '"'))
    assert.equal(films.chapters[chapter.chapter].label, chapter.name)
  }
})

test('Tour has contiguous chapters, independent MP4s, matching caption text and a private-source boundary', () => {
  const html = pub('films.html')
  const video = pub('tour/' + films.stem + '.vtt')
  const transcript = pub('tour/MapNow-Transcript.txt')
  let frame = 0
  for (const c of films.chapters) {
    assert.equal(c.from, frame)
    assert.equal(c.start, c.from / films.fps)
    assert.ok(c.to > frame && c.frames >= c.to - c.from)
    frame = c.to
    assert.ok(html.includes('data-slug="' + c.slug + '"'))
    assert.ok(html.includes('data-seconds="' + c.start + '"'))
    assert.ok(html.includes('href="./tour/' + c.file + '.mp4"'))
    assert.ok(statSync('apps/site/public/tour/' + c.file + '.mp4').size > 300000)
    assert.ok(statSync('apps/site/public/tour/' + c.slug + '.webp').size > 15000)
    for (const sentence of c.script) assert.ok(transcript.includes(sentence))
  }
  assert.equal(frame, films.frames)
  assert.ok(films.spoken || films.openCaptions)
  const captionText = video
    .trim()
    .split('\n\n')
    .slice(1)
    .flatMap((c) => c.split('\n').slice(1))
    .join(' ')
  assert.equal(captionText, films.chapters.flatMap((c) => c.script).join(' '))
  assert.match(html, /name="robots" content="noindex, nofollow/)
  assert.doesNotMatch(
    html + pub('films.js') + transcript + video,
    /coterra|map-library|elevenlabs|docs\/sales|supabase\.co|\.gpkg\b(?!\s+is)/i,
  )
  assert.doesNotMatch(
    source('apps/site/index.html') + pub('robots.txt') + pub('sitemap.xml'),
    /\/films\b|\/tour\//,
  )
  assert.ok(vercel.rewrites.some((r) => r.source === '/films' && r.destination === '/films.html'))
  for (const route of ['/films', '/tour/']) {
    const headers = vercel.headers.find((h) => h.source.startsWith(route))!.headers
    assert.match(headers.find((h) => h.key === 'X-Robots-Tag')!.value, /noindex, nofollow/)
  }
})
