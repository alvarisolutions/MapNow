// Render the in-repository index without downloading or redistributing any reports.
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const local = (file) => new URL(file, import.meta.url)
const { documents, sheets, startingPoints } = JSON.parse(await readFile(local('catalogue.json'), 'utf8'))
const output = local('sheets.md')
const library = 'https://mapnow-five.vercel.app/map-library#'
const lines = [
  '# Map sheet register',
  '',
  '[Research and method](README.md) · [Filter and compare](https://mapnow-five.vercel.app/map-library) · [Source metadata and fingerprints](catalogue.json)',
  '',
  'The figure links open public source PDFs. Page numbers count from the front cover. If the publisher or viewer opens the first page, enter the page number shown. Each review link opens MapNow’s own notes. A star identifies one of the five starting points.',
  '',
  'The draft, specialist and record labels are our recommendations for internal review. They do not describe who produced the original. Dates refer to the identified document or sheet. Check its title block before relying on the scale.',
]
const sections = {
  Project: 'Coterra Environment',
  Peer: 'Independent peer reports',
  Record: 'Decisions and reused sheets',
}
for (const [group, heading] of Object.entries(sections)) {
  const subset = sheets.filter((s) => (s.series || documents[s.source].series) === group)
  lines.push('', '## ' + heading + ' · ' + subset.length)
  const sources = [...new Set(subset.map((s) => s.source))].sort(
    (a, b) =>
      documents[a].project.localeCompare(documents[b].project, 'en-AU') ||
      documents[a].date.localeCompare(documents[b].date),
  )
  for (const key of sources) {
    const d = documents[key]
    const rows = subset.filter((s) => s.source === key).sort((a, b) => a.page - b.page)
    const short = rows[0].credit || d.author + (d.mark ? ' · Map margin credit ' + d.mark : '')
    const name = key === 'moseley' && group === 'Record' ? 'CPS 7538/1 within CPS 9901/1' : d.ref
    lines.push(
      '',
      '### ' + d.project + ' · ' + name,
      '',
      short +
        '. [' +
        d.report +
        '](' +
        d.url +
        '). ' +
        d.date +
        ' · Hosted by ' +
        d.publisher +
        ' · ' +
        d.pages +
        ' PDF ' +
        (d.pages === 1 ? 'page' : 'pages') +
        '.',
      '',
      '| Original | What to inspect | Theme | Scale or context | Review |',
      '| --- | --- | --- | --- | --- |',
    )
    for (const s of rows) {
      const id = key + '-' + s.page
      const info = [s.scale, s.grid].filter(Boolean).join(' · ')
      const label = '[Fig. ' + s.figure + ' · p. ' + s.page + '](' + d.url + '#page=' + s.page + ')'
      const note = s.note ? ' (' + s.note + ')' : ''
      lines.push(
        '| ' +
          label +
          ' | ' +
          (startingPoints.includes(id) ? '★ ' : '') +
          s.title +
          note +
          ' | ' +
          s.topic +
          ' | ' +
          info +
          ' | [' +
          s.role +
          '](' +
          library +
          id +
          ') |',
      )
    }
  }
}
const markdown = lines.join('\n') + '\n'
if (process.argv.includes('--check'))
  assert.equal(
    (await readFile(output, 'utf8')).replaceAll('\r\n', '\n'),
    markdown,
    'Regenerate sheets.md',
  )
else await writeFile(output, markdown, 'utf8')
console.log(
  'Indexed',
  sheets.length,
  'map pages across',
  Object.keys(documents).length,
  'source documents.',
)
