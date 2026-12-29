// Generate the static, first-party film player. No production build needs private production source.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { readFile, writeFile, copyFile, stat, mkdir } from 'node:fs/promises'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  ArrowUpRight,
  Captions,
  ChevronDown,
  Download,
  FileText,
  Film,
  Link2,
  List,
  Play,
} from 'lucide-react'

const site = 'apps/site/public'
const offline = 'output/films'
const read = (file) => readFile(file, 'utf8')
const check = process.argv.includes('--check')
if (process.argv.includes('--sync')) {
  assert(!check)
  await copyFile('tmp/films/qa/release.json', 'apps/site/films.json')
}
const facts = JSON.parse(await read('apps/site/films.json'))
const { chapters, fps, stem } = facts
const groups = JSON.parse(await read('docs/research/coterra-mapping/use-cases.json'))
assert.deepEqual(
  chapters.map((s) => s.slug),
  ['overview', ...groups.map((g) => g.slug)],
)
assert.equal(chapters.length, 7)
assert.equal(chapters[0].start, 0)
assert.equal(fps, 25)
assert(facts.spoken || facts.openCaptions)
for (const [i, c] of chapters.entries()) {
  assert.equal(c.start, c.from / fps)
  assert.equal(c.to, chapters[i + 1]?.from ?? facts.frames)
  assert.match(c.file, /^MapNow-0[0-6]-[a-z]+$/)
  assert(!/coterra|supabase|elevenlabs|\.env|[A-Z]:\\/i.test(JSON.stringify(c)))
}
const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const icon = (name) =>
  renderToStaticMarkup(createElement(name, { size: 20, strokeWidth: 1.85, 'aria-hidden': true }))
const dynamic = {
  up: ArrowUpRight,
  cc: Captions,
  save: Download,
  file: FileText,
  link: Link2,
  clip: Film,
  play: Play,
  lines: List,
  chevron: ChevronDown,
}
const icons = Object.fromEntries(Object.entries(dynamic).map(([name, item]) => [name, icon(item)]))
// A folder on disk already contains the files. A browser may ignore download on file URLs.
const newTab = 'target="_blank" rel="noopener"'
const list = (local) =>
  chapters
    .map(
      (c, i) =>
        '<li><a class="jump" data-slug="' +
        c.slug +
        '" data-file="' +
        c.file +
        '" data-seconds="' +
        c.start +
        '" data-label="' +
        esc(c.label) +
        '" data-description="' +
        esc(c.description) +
        '" href="./tour/' +
        stem +
        '.mp4#t=' +
        c.start +
        '"' +
        (!i ? ' aria-current="true"' : '') +
        '>' +
        '<span class="number" aria-hidden="true">' +
        (!i ? icons.play : '0' + i) +
        '</span><span class="topic">' +
        esc(c.topic) +
        '</span><span class="time">' +
        clock(c.start) +
        '</span></a>' +
        '<a class="single" ' +
        (local ? newTab : 'download') +
        ' href="./tour/' +
        c.file +
        '.mp4" aria-label="' +
        (local ? 'Open ' : 'Download ') +
        esc(c.topic) +
        ' as a separate video" title="' +
        (local ? 'Open ' : 'Save ') +
        esc(c.topic) +
        '">' +
        (local ? icons.up : icons.save) +
        '</a></li>',
    )
    .join('\n')
const words = chapters
  .map(
    (c) =>
      '<section><h3><a data-cue="' +
      c.slug +
      '" href="./tour/' +
      stem +
      '.mp4#t=' +
      c.start +
      '">' +
      '<span>' +
      clock(c.start) +
      '</span> ' +
      esc(c.label) +
      '</a></h3><p>' +
      c.script.map(esc).join(' ') +
      '</p></section>',
  )
  .join('\n')
const access = facts.spoken ? 'English narration and captions' : 'Silent with on-screen captions'
const shared = {
  ...icons,
  master: stem,
  firstTitle: esc(chapters[0].label),
  firstDesc: esc(chapters[0].description),
  length: clock(Math.round(facts.frames / fps)),
  words,
  access,
  captions: facts.openCaptions
    ? ''
    : '<track kind="captions" srclang="en-AU" label="English" src="./tour/' + stem + '.vtt">',
}
const template = await read('apps/site/film-page.html')
const stream = JSON.parse(await read('apps/site/tour-stream.json'))
assert.equal(stream.name, stem + '.mp4')
const mp4 = await readFile(site + '/tour/' + stream.name)
assert.equal(mp4.length, stream.bytes)
assert.equal(createHash('sha256').update(mp4).digest('hex'), stream.sha256)
assert.equal(stream.headers.length, stream.segments.length - 1)
assert.equal(stream.runs.length, stream.headers.length)
assert.deepEqual(stream.segments.at(-1), [facts.frames / fps, mp4.length])
for (const chapter of chapters) assert(stream.segments.some(([t]) => t === chapter.start))

// Generate classic scripts for direct file use. Only the web player includes
// the bounded reader. Offline links need no server and make no HTTP requests.
async function controls(local, label) {
  const result = await build({
    stdin: {
      resolveDir: resolve('apps/site'),
      contents: [
        "import { setupTour } from './film-controls.js'",
        local ? '' : "import { openTour } from './tour-media.ts'",
        'setupTour(' + JSON.stringify(label) + (local ? ')' : ', openTour)'),
      ].join('\n'),
    },
    format: 'iife',
    platform: 'browser',
    bundle: true,
    target: 'es2022',
    charset: 'utf8',
    minifyWhitespace: !local,
    write: false,
  })
  assert.equal(result.outputFiles.length, 1)
  const code = result.outputFiles[0].text
  assert.equal(code.includes('MediaSource'), !local)
  return code
}
async function emit(filename, data) {
  if (check) assert.equal((await read(filename)).replaceAll('\r\n', '\n'), data.replaceAll('\r\n', '\n'))
  else await writeFile(filename, data)
}
async function generate(root, file) {
  const size = (await stat(root + '/tour/' + stem + '.mp4')).size
  const local = root === offline
  const data = {
    ...shared,
    list: list(local),
    preload: local ? 'metadata' : 'none',
    mb: Math.ceil(size / 1e6),
    fileAction: local ? newTab : 'download',
    external: local ? ' ' + newTab : '',
    clipLabel: local ? 'Open this clip' : 'Save this clip',
    fileLabel: local ? 'Open' : 'Save',
    downloadLabel: local ? 'Open' : 'Download',
    save: local ? icons.up : icons.save,
  }
  const result = template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    assert.ok(Object.hasOwn(data, key), 'Unknown film player field ' + key)
    return data[key]
  })
  assert.doesNotMatch(result, /\{\{|\}\}|coterra|sb_secret_|sk_[a-f0-9]+/i)
  await emit(root + '/films.js', await controls(local, data.clipLabel))
  await emit(root + '/' + file, result)
}
if (process.argv.includes('--sync'))
  await copyFile('output/pdf/MapNow-Video-Guide.pdf', site + '/tour/MapNow-Video-Guide.pdf')
assert.ok((await stat(site + '/tour/MapNow-Video-Guide.pdf')).size > 10000)
await generate(site, 'films.html')
if (process.argv.includes('--offline')) {
  assert(!check)
  await mkdir(offline + '/tour', { recursive: true })
  await copyFile(site + '/tour/MapNow-Video-Guide.pdf', offline + '/tour/MapNow-Video-Guide.pdf')
  for (const file of ['mark.svg', 'films.css', 'inter-latin.woff2', 'Inter-LICENSE.txt'])
    await copyFile(site + '/' + file, offline + '/' + file)
  for (const chapter of chapters)
    await copyFile(
      offline + '/posters/' + chapter.slug + '.webp',
      offline + '/tour/' + chapter.slug + '.webp',
    )
  await generate(offline, 'index.html')
}
console.log(
  'Checked ' +
    chapters.length +
    ' chapters and six report groups for ' +
    clock(Math.round(facts.frames / fps)) +
    ' of footage.',
)
