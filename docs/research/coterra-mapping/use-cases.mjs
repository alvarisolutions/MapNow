// Keep all external pages in the evidence register. The films contain first-party fixtures only.
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'

const here = (file) => new URL(file, import.meta.url)
const json = async (file) => JSON.parse(await fs.readFile(here(file), 'utf8'))
const { documents, sheets, reviewed } = await json('catalogue.json')
const groups = await json('use-cases.json')
const all = groups.flatMap((g) => g.topics)
assert.equal(all.length, new Set(all).size, 'Each topic needs a single primary chapter')
assert.deepEqual(new Set(all), new Set(sheets.map((s) => s.topic)))
assert.deepEqual(
  groups.map((g) => g.chapter),
  [1, 2, 3, 4, 5, 6],
)
assert.equal(sheets.length, 77, 'Review coverage before publishing another edition')
const origin = 'https://mapnow-five.vercel.app'
const film = (slug) => origin + '/films#' + slug
const story = await json('../../../apps/site/story.json')
const example = (slug) => {
  assert(
    story.chapters.some((chapter) => chapter.id === slug),
    'Missing Redwood Road chapter ' + slug,
  )
  return origin + '/watch#' + slug
}
const page = (s) => documents[s.source].url + '#page=' + s.page
const key = (s) => s.source + '-' + s.page
const card = (s) => origin + '/map-library#' + key(s)
const role = { Draft: 'Routine draft', Specialist: 'Specialist review', Record: 'Record check' }
const q = (v) => {
  const s = String(v)
  assert(!/^[=+@-]/.test(s), 'Avoid formula cells')
  return '"' + s.replaceAll('"', '""') + '"'
}
const csv = [
  [
    'Chapter',
    'Film',
    'Question',
    'Topic',
    'Review path',
    'Group',
    'Project',
    'Report',
    'Reference',
    'Revision',
    'Report author',
    'Figure',
    'PDF page',
    'Sheet',
    'Observation',
    'Lesson',
    'Demonstration',
    'Specialist or author',
    'Proof',
    'Original',
    'Library',
    'Film link',
    'Redwood Road chapter',
  ],
]
const lines = [
  '# From public reports to a MapNow demonstration',
  '',
  'Start with [the cost of waiting](' +
    example('why') +
    '). Follow Maya through [one fictional brief](' +
    example('brief') +
    '), [five draft maps](' +
    example('generate') +
    ') and a [design comparison](' +
    example('compare') +
    '). Use the six follow-ups below for specific questions. Each group reflects the main question on a source page. A specialist example can illustrate a referral even when the full deliverable is outside the pilot. The source review covers ' +
    sheets.length +
    ' [map pages](sheets.md) across ' +
    new Set(sheets.map((s) => s.source)).size +
    ' PDF files. Source review date ' +
    reviewed +
    '.',
  '',
  'A page can illustrate several needs. Count it once here. The register includes reused sheets and decisions, so these totals measure examples, not clients or independent commissions. The films use fictional sites. No third-party sheet is a MapNow output. The authors and publishers have not endorsed the product.',
  '',
  'Read the review path separately from the topic. A routine draft still needs checking. A specialist example is a prompt for a handover. A record check calls for the relevant version or approval. The scripts make no claim about unmeasured time savings.',
  '',
  '[CSV with all lessons and links](use-cases.csv) · [Full analysis](README.md) · [Source catalogue](catalogue.json)',
  '',
  '| Film | Primary topic | Pages | Routine | Specialist | Record |',
  '|---|---|---:|---:|---:|---:|',
]
const seen = new Set()
const rows = groups.map((g) => ({ g, items: sheets.filter((s) => g.topics.includes(s.topic)) }))
for (const { g, items } of rows) {
  const counts = Object.keys(role).map((r) => items.filter((s) => s.role === r).length)
  assert(items.length > 0 && items.length === counts.reduce((a, b) => a + b))
  lines.push(
    '| [' +
      g.chapter +
      ' · ' +
      g.name +
      '](' +
      film(g.slug) +
      ') | ' +
      g.topics.join(', ') +
      ' | ' +
      items.length +
      ' | ' +
      counts.join(' | ') +
      ' |',
  )
}
for (const { g, items } of rows) {
  lines.push(
    '',
    '## ' + g.chapter + ' · ' + g.question,
    '',
    g.demonstration,
    '',
    '**Check the result** — ' + g.proof,
    '',
    '**Where judgement enters** — ' + g.review,
    '',
    '**Ask the team** — ' + g.ask,
    '',
    '[See the Redwood Road chapter](' +
      example(g.slug) +
      ') · [Play the separate follow-up](' +
      film(g.slug) +
      ')',
    '',
    '| Project and original page | Figure | Example and detail | Review path |',
    '|---|---|---|---|',
  )
  for (const s of items) {
    const d = documents[s.source]
    assert(d && s.page > 0 && s.page <= d.pages && !seen.has(key(s)))
    seen.add(key(s))
    const ref =
      s.source === 'moseley' && (s.series || d.series) === 'Record'
        ? 'CPS 7538/1 within CPS 9901/1'
        : d.ref
    csv.push([
      g.chapter,
      g.name,
      g.question,
      s.topic,
      role[s.role],
      s.series || d.series,
      d.project,
      d.report,
      ref,
      d.date,
      d.author,
      'Fig. ' + s.figure,
      s.page,
      s.title,
      s.observed,
      s.lesson,
      g.demonstration,
      g.review,
      g.proof,
      page(s),
      card(s),
      film(g.slug),
      example(g.slug),
    ])
    lines.push(
      '| [' +
        d.project +
        ' · p. ' +
        s.page +
        '](' +
        page(s) +
        ') | ' +
        s.figure +
        ' | [' +
        s.title +
        '](' +
        card(s) +
        ') | ' +
        role[s.role] +
        ' |',
    )
  }
}
assert.equal(seen.size, sheets.length)
assert(csv.every((x) => x.length === csv[0].length && x.every((y) => y != null)))
for (const [file, body] of [
  ['use-cases.md', lines.join('\n') + '\n'],
  ['use-cases.csv', '\ufeff' + csv.map((row) => row.map(q).join(',')).join('\r\n') + '\r\n'],
]) {
  if (process.argv.includes('--check'))
    assert.equal(
      (await fs.readFile(here(file), 'utf8')).replaceAll('\r\n', '\n'),
      body.replaceAll('\r\n', '\n'),
      file + ' needs regeneration',
    )
  else await fs.writeFile(here(file), body)
}
console.log(
  'Verified six films and ' +
    seen.size +
    ' distinct PDF pages across ' +
    new Set(sheets.map((s) => s.source)).size +
    ' documents.',
)
