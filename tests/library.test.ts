import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import catalogue from '../docs/research/coterra-mapping/catalogue.json'
import { libraryMarkup } from '../apps/site/library'
import vercel from '../vercel.json'

const documents = new Map(Object.entries(catalogue.documents))
const page = (id: string, number: number) => {
  const source = documents.get(id)
  assert.ok(source, id)
  assert.ok(Number.isInteger(number) && number > 0 && number <= source.pages, id + ' p.' + number)
  return source
}

test('Reference pages and links identify a specific public document and PDF page', () => {
  const ids = new Set<string>()
  const seen = new Set<string>()
  const all = libraryMarkup()
  for (const [id, d] of documents) {
    const source = new URL(d.url)
    assert.equal(source.protocol, 'https:')
    assert.equal(source.search + source.hash + source.username + source.password, '')
    assert.match(d.sha256, /^[0-9a-f]{64}$/)
    assert.ok(d.bytes > 10000 && d.author && d.publisher, id)
    assert.doesNotMatch(all, new RegExp(d.sha256))
  }
  for (const row of catalogue.sheets) {
    const d = page(row.source, row.page)
    const id = row.source + '-' + row.page
    assert.ok(!ids.has(id), id)
    ids.add(id)
    seen.add(row.source)
    assert.ok(row.title && row.figure && row.observed && row.lesson)
    assert.ok(['Record', 'Specialist', 'Draft'].includes(row.role))
    assert.ok(all.includes('id="key-' + row.topic + '"'), row.topic)
    assert.ok(all.includes('data-id="' + id + '"'))
    assert.ok(all.includes('href="' + d.url + '#page=' + row.page + '"'))
    if (row.series === 'Record' || d.series === 'Record') assert.equal(row.role, 'Record')
    for (const cross of row.crossChecks || []) {
      const source = page(
        'source' in cross && typeof cross.source === 'string' ? cross.source : row.source,
        cross.page,
      )
      assert.ok(all.includes('href="' + source.url + '#page=' + cross.page + '"'), cross.label)
    }
  }
  assert.equal(seen.size, documents.size)
  assert.deepEqual(
    catalogue.startingPoints.map((id) => {
      const item = catalogue.sheets.find((s) => s.source + '-' + s.page === id)
      assert.equal(item?.role, 'Draft')
      return item?.topic
    }),
    ['F01', 'F02', 'F03', 'F04', 'F05'],
  )
  for (const code of ['F01', 'F02', 'F03', 'F04', 'F05']) {
    assert.ok(catalogue.sheets.some((r) => r.topic === code && r.role === 'Draft'))
  }
  assert.match(all, /Sheet 6 · Caption 5/)
  assert.match(all, /CPS 7538\/1/)
})

test('Only the unlisted library can load publisher PDFs and only on request', () => {
  const source = (file: string) => readFileSync('apps/site/' + file, 'utf8')
  const index =
    source('index.html') +
    source('public/sitemap.xml') +
    source('public/robots.txt') +
    source('public/404.html')
  assert.doesNotMatch(index, /map-library|coterra-mapping/i)
  assert.match(source('map-library.html'), /name="robots" content="noindex, nofollow/)
  const markup = libraryMarkup()
  assert.doesNotMatch(
    markup,
    /<iframe|<object|<embed|<script|coterra|alvarisolutions|https?:\/\/[^"]+\.supabase\.co/i,
  )
  const headers = vercel.headers.find((h) => h.source.includes('map-library'))?.headers
  const policy = headers?.find((h) => h.key === 'Content-Security-Policy')?.value || ''
  assert.match(policy, /connect-src 'none'/)
  assert.match(policy, /frame-ancestors 'none'/)
  assert.match(headers?.find((h) => h.key === 'X-Robots-Tag')?.value || '', /noindex, nofollow/)
  assert.doesNotMatch(
    vercel.headers[0].headers.find((h) => h.key === 'Content-Security-Policy')?.value || '',
    /frame-src/,
  )
  const allow = new Set(policy.split('frame-src ')[1].split(';')[0].split(' '))
  const publishers = new Set(
    [...documents].filter(([key]) => key !== 'wattle-plan').map(([, d]) => new URL(d.url).origin),
  )
  assert.deepEqual(allow, publishers)
  assert.ok(
    vercel.rewrites.some((r) => r.source === '/map-library' && r.destination === '/map-library.html'),
  )
})
