// Only these generated site assets may be published. Restrict the training
// shell to its own built chunks. Local guide, account and workspace files fail closed.
import { readdir, readFile } from 'node:fs/promises'
import { relative, resolve } from 'node:path'
import assert from 'node:assert/strict'
import stream from '../apps/site/stream.json' with { type: 'json' }

import overview from '../apps/site/overview-stream.json' with { type: 'json' }
import wattlebend from '../apps/site/wattlebend-stream.json' with { type: 'json' }
assert.match(overview.name, /^In-Minutes-[a-f0-9]{10}\.mp4$/)
assert.match(wattlebend.name, /^Wattlebend-[a-f0-9]{10}\.mp4$/)
assert.match(stream.name, /^Redwood-Road-[a-f0-9]{10}\.mp4$/)

const films = ['overview', 'site', 'water', 'survey', 'clearing', 'report', 'review']
const allowed = [
  'index.html',
  'overview.html',
  'story/MapNow-In-Minutes.mp4',
  'story/MapNow-In-Minutes.vtt',
  'story/MapNow-In-Minutes.txt',
  'story/' + overview.name,
  'watch.html',
  'wattlebend.html',
  'story/MapNow-Wattlebend.mp4',
  'story/MapNow-Wattlebend.vtt',
  'story/MapNow-Wattlebend.txt',
  'story/wattlebend.webp',
  'story/' + wattlebend.name,
  'practice.html',
  'story/MapNow-Redwood-Road.mp4',
  'story/' + stream.name,
  'story/MapNow-Redwood-Road.vtt',
  'story/MapNow-Redwood-Road.txt',
  'story/aerial.webp',
  'story/fieldwork.webp',
  'story/workspace.webp',
  'story/poster.webp',
  'films.html',
  'films.css',
  'films.js',
  'tour/MapNow-Environmental-Mapping.mp4',
  'tour/MapNow-Environmental-Mapping.vtt',
  'tour/MapNow-Transcript.txt',
  'tour/MapNow-Video-Guide.pdf',
  ...films.map((slug, i) => 'tour/MapNow-0' + i + '-' + slug + '.mp4'),
  ...films.map((slug) => 'tour/' + slug + '.webp'),
  'map-library.html',
  'map-library.css',
  'map-library.js',
  '404.html',
  'unavailable.css',
  'inter-latin.woff2',
  'Inter-LICENSE.txt',
  'mark.svg',
  'robots.txt',
  'sitemap.xml',
  'field.webp',
  'social.png',
  'MapNow-Overview.pdf',
  'transcript.txt',
  'walkthrough.mp4',
  'walkthrough.webp',
  'walkthrough.vtt',
  'example/Redwood-Road-B.pdf',
  'example/Wattlebend-B.pdf',
  'example/Wattlebend-B.webp',
  ...[1, 2, 3, 4, 5].map((i) => 'example/F0' + i + '.webp'),
]

// The viewer has four allowlisted fictional plates. The training service
// admits only MN00 and WB07 and validates the approved design sources.
const pilotPlates = ['redwood', 'coast', 'reserve', 'wattlebend']
const pilotFonts = [
  'latin',
  'latin-ext',
  'cyrillic',
  'cyrillic-ext',
  'greek',
  'greek-ext',
  'vietnamese',
  'extra',
]
export function validateNames(names, connected = false) {
  const expected = [...allowed]
  const chunks = [
    ...['site', 'index', 'watch'].map((name) => 'assets/' + name + '-*.css'),
    ...['site', 'index', 'navigation', 'playback', 'watch', 'practice'].map(
      (name) => 'assets/' + name + '-*.js',
    ),
  ]
  if (connected) {
    expected.push('pilot.html')
    for (const feature of ['index', 'Geographic', 'SignIn', 'Enquiries']) {
      chunks.push('pilot-assets/' + feature + '-*.js', 'pilot-assets/' + feature + '-*.css')
    }
    for (const plate of pilotPlates) chunks.push('pilot-assets/' + plate + '-*.jpg')
    for (const family of pilotFonts) chunks.push('pilot-assets/inter-' + family + '-wght-normal-*.woff2')
  }
  const waiting = new Set(names)
  assert.equal(waiting.size, names.length, 'Duplicate release file')
  for (const name of expected) assert.ok(waiting.delete(name), 'Missing public release asset ' + name)
  for (const pattern of chunks) {
    const [start, end] = pattern.split('*')
    const matches = [...waiting].filter(
      (name) =>
        name.startsWith(start) &&
        name.endsWith(end) &&
        /^[A-Za-z0-9_-]{8}$/.test(name.slice(start.length, -end.length)),
    )
    assert.equal(matches.length, 1, 'Expected one generated ' + pattern)
    waiting.delete(matches[0])
  }
  // Do not print a filename that could contain a personal or project name.
  assert.equal(waiting.size, 0, 'Unexpected public files. Inspect the staged directory privately.')
}
export async function inspectPublic(directory, connected = false) {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true })
  assert.ok(
    entries.every((d) => d.isFile() || d.isDirectory()),
    'Release assets must be ordinary files',
  )
  const names = entries
    .filter((d) => d.isFile())
    .map((d) => relative(resolve(directory), resolve(d.parentPath, d.name)).replaceAll('\\', '/'))
  validateNames(names, connected)
  if (connected) {
    for (const plate of pilotPlates) {
      const name = names.find((file) => file.startsWith('pilot-assets/' + plate + '-'))
      const original = new URL('../packages/brand/print/' + plate + '.jpg', import.meta.url)
      const image = await readFile(resolve(directory, name))
      assert.ok(image.equals(await readFile(original)), 'Unexpected exercise illustration')
    }
  }
  return names
}
