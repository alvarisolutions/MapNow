// Private launch hub. Only material in the explicit Share list is shareable.
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { PDFDocument } from 'pdf-lib'
import { zipSync, unzipSync } from 'fflate'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
const prefix = 'output/launch'
const folder = prefix + '/MapNow'
const share = {
  'MapNow-Overview.pdf': 'apps/site/public/MapNow-Overview.pdf',
  'MapNow-Video-Guide.pdf': 'output/pdf/MapNow-Video-Guide.pdf',
  'MapNow-Demo.pdf': 'output/internal/MapNow-Demo.pdf',
  'MapNow-Redwood-Comparison.pdf': 'output/internal/MapNow-Redwood-Comparison.pdf',
  'MapNow-Wattlebend-Comparison.pdf': 'output/internal/MapNow-Wattlebend-Comparison.pdf',
  'Redwood-Road-B.pdf': 'apps/site/public/example/Redwood-Road-B.pdf',
  'Wattlebend-B.pdf': 'apps/site/public/example/Wattlebend-B.pdf',
  'MapNow-Training.mp4': 'apps/site/public/walkthrough.mp4',
  'MapNow-Training.srt': 'output/video/MapNow-Training.srt',
  'MapNow-Training.vtt': 'apps/site/public/walkthrough.vtt',
  'Transcript.txt': 'apps/site/public/transcript.txt',
}
const files = {
  'Start here.html': 'docs/launch/kit.html',
  'Assets/mark.svg': 'apps/site/public/mark.svg',
  'Assets/inter-latin.woff2': 'apps/site/public/inter-latin.woff2',
  'Assets/Inter-LICENSE.txt': 'apps/site/public/Inter-LICENSE.txt',
  'Assets/field.webp': 'apps/site/public/field.webp',
  ...Object.fromEntries(Object.entries(share).map(([k, v]) => ['01 Share/' + k, v])),
  '02 Sales/MapNow-Demo.pptx': 'output/internal/MapNow-Demo.pptx',
  '02 Sales/MapNow-Sales-Guide.pdf': 'output/internal/MapNow-Sales-Guide.pdf',
  '02 Sales/MapNow-Demo-Planner.pdf': 'output/internal/MapNow-Demo-Planner.pdf',
  '02 Sales/MapNow-Source-Index.csv': 'docs/research/coterra-mapping/use-cases.csv',
  '03 Training/MapNow-Invited-Start.pdf': 'output/internal/MapNow-Invited-Start.pdf',
  '03 Training/MapNow-Training-Guide.pdf': 'output/pdf/MapNow-Training-Guide.pdf',
  '03 Training/Windows instructions.txt': 'docs/launch/windows.txt',
  '03 Training/MN00_S2.gpkg': 'docs/training/inputs/MN00_S2.gpkg',
  '03 Training/MapNow-Redwood-Road-GIS.zip': 'output/internal/MapNow-Redwood-Road-GIS.zip',
  '03 Training/Survey exercise.txt': 'docs/training/inputs/README.md',
  '03 Training/Wattlebend exercise.txt': 'docs/training/wattlebend.md',
  '03 Training/WB07_works_D.dxf': 'packages/training/wattlebend/WB07_works_D.dxf',
  '03 Training/Wattlebend-B-A4.pdf': 'output/internal/MapNow-Wattlebend-B-A4.pdf',
  '04 Participant/MapNow-Consultant-Exercise.zip': 'output/internal/MapNow-Redwood-Participant.zip',
  '05 Facilitator/MapNow-Print-Review.pdf': 'output/internal/MapNow-Print-Review.pdf',
  '05 Facilitator/Trial procedure.txt': 'docs/consultant-trial/README.md',
  '05 Facilitator/Facilitator_Key.pdf': 'docs/consultant-trial/Facilitator/Facilitator_Key.pdf',
  '05 Facilitator/Observation_log.csv': 'docs/consultant-trial/Facilitator/Observation_log.csv',
  '05 Facilitator/Pilot results.html': 'docs/launch/trial.html',
  '05 Facilitator/MapNow-Pilot-Costs.xlsx':
    'output/internal/outputs/mapnow-launch-20261227/MapNow-Pilot-Costs.xlsx',
  '05 Facilitator/scorecard.js': 'docs/launch/scorecard.js',
  '06 Operations/Operator instructions.txt': 'docs/launch/operators.txt',
  '06 Operations/Readiness.html': 'docs/launch/readiness.html',
  '06 Operations/MapNow-Public-Water-Check.pdf': 'output/internal/MapNow-Public-Water-Check.pdf',
  '06 Operations/Fictional rehearsal.txt': 'docs/consultant-trial/fictional-rehearsal.md',
  '06 Operations/map-quality.json': 'docs/evidence/map-quality.json',
}
const hash = (buffer) => createHash('sha256').update(buffer).digest('hex')
const kit = {}
const publicFiles = {}
const records = new Set([
  '05 Facilitator/Observation_log.csv',
  '05 Facilitator/MapNow-Pilot-Costs.xlsx',
  '05 Facilitator/MapNow-Print-Review.pdf',
])
for (const [relative, source] of Object.entries(files)) {
  let bytes = await readFile(source)
  if (relative.endsWith('.txt') && source.endsWith('.md')) {
    const plain = bytes
      .toString('utf8')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, caption, target) =>
        target.startsWith('http') ? caption + ' (' + target + ')' : caption,
      )
      .replaceAll('**', '')
      .replace(/^#+ /gm, '')
      .replaceAll(String.fromCharCode(96), '')
      .replace(/\r?\n/g, '\r\n')
    bytes = Buffer.from(plain, 'utf8')
  }
  if (relative.endsWith('MapNow-Redwood-Comparison.pdf')) {
    // The comparison must be the reviewed fictional packet with two original F05 sheets.
    assert.equal(hash(bytes), '62c33325b14e1ba88bff09df83d84364059c8b4273aff4f051c6c493d7cddbfb')
  }
  if (relative.endsWith('MapNow-Wattlebend-Comparison.pdf')) {
    // The two plans and two overlap pages must be the reviewed A4 originals.
    assert.equal(hash(bytes), '38238a909354ccd8a98fbf166b33a9935033133bc133e8c18ce263747e550290')
  }
  if (relative.endsWith('MapNow-Print-Review.pdf')) {
    const doc = await PDFDocument.load(bytes)
    const form = doc.getForm()
    assert.equal(form.getFields().length, 24)
    for (const field of form.getFields()) {
      const id = field.getName()
      if (id.endsWith('_result'))
        assert.deepEqual(form.getDropdown(id).getSelected(), ['Unchecked'], 'Keep reviews private')
      else assert.ok(!form.getTextField(id).getText(), 'Keep completed reviews out of the kit')
    }
  }
  if (relative.endsWith('MapNow-Pilot-Costs.xlsx')) {
    // A facilitator might have edited the local workbook. Accept the reviewed blank file only.
    assert.equal(
      hash(bytes),
      '48be47b1240e5afdcd7ae36f669f71c9d1661f12905cb7b36ab37a7527cb2706',
      'Keep completed or unreviewed pilot cost records out of the kit.',
    )
  }
  if (relative.endsWith('Observation_log.csv')) {
    // SHA-256 of the blank form at 00100ce. A private restore has no Git history.
    assert.equal(
      hash(bytes),
      '0c70b71377b6957f51b060144aa4a55de0857739e638a9459abc251143a06f29',
      'Do not package a completed observation log.',
    )
  }
  if (records.has(relative)) {
    // Protect a working copy even when the source template is still blank.
    const previous = await readFile(resolve(folder, relative)).catch((err) => {
      if (err.code !== 'ENOENT') throw err
    })
    if (previous) assert.equal(hash(previous), hash(bytes), 'Preserve the edited copy of ' + relative)
  }
  assert.ok(bytes.length > 100, relative)
  const content = [
    bytes,
    {
      mtime: new Date(2026, 11, 30),
      level: /\.(pdf|pptx|xlsx|mp4|zip|webp|woff2)$/.test(relative) ? 0 : 6,
    },
  ]
  kit['MapNow/' + relative] = content
  if (relative.startsWith('01 Share/'))
    publicFiles['MapNow/' + relative.slice('01 Share/'.length)] = content
}
assert.deepEqual(
  Object.keys(publicFiles).sort(),
  Object.keys(share)
    .map((k) => 'MapNow/' + k)
    .sort(),
)
// Validate the full inventory before touching any files. Never write through
// a record already on disk, including one edited since the check above.
for (const relative of Object.keys(files)) {
  const location = resolve(folder, relative)
  const bytes = kit['MapNow/' + relative][0]
  await mkdir(dirname(location), { recursive: true })
  if (!records.has(relative)) await writeFile(location, bytes)
  else {
    try {
      await writeFile(location, bytes, { flag: 'wx' })
    } catch (err) {
      if (err.code !== 'EEXIST') throw err
      assert.equal(
        hash(await readFile(location)),
        hash(bytes),
        'Preserve the edited copy of ' + relative,
      )
    }
  }
}
for (const [name, items] of [
  ['MapNow-Launch-Kit', kit],
  ['MapNow-Share', publicFiles],
]) {
  const packed = zipSync(items)
  const check = unzipSync(packed)
  assert.equal(Object.keys(check).length, Object.keys(items).length)
  for (const [key, entry] of Object.entries(items)) assert.equal(hash(check[key]), hash(entry[0]), key)
  await writeFile(prefix + '/' + name + '.zip', packed)
  console.log(name, Object.keys(items).length, 'files,', packed.length, 'bytes, SHA-256', hash(packed))
}
const assets = await readdir(folder, { withFileTypes: true, recursive: true })
assert.equal(
  assets.filter((p) => p.isFile()).length,
  Object.keys(files).length,
  'Unexpected extra launch file',
)
const evidence = 'tmp/kit-review'
await mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ timeout: 180000 })
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  page.setDefaultTimeout(120000)
  const reports = []
  page.on('pageerror', () => reports.push('Page error'))
  page.on('requestfailed', () => reports.push('Resource error'))
  for (const [path, name] of [
    ['Start here.html', 'launch'],
    ['06 Operations/Readiness.html', 'decisions'],
  ]) {
    await page.goto(pathToFileURL(resolve(folder, path)).href)
    await page.evaluate(() => document.fonts.ready)
    for (const link of await page.locator('a').evaluateAll((items) => items.map((a) => a.href))) {
      const url = new URL(link)
      if (url.protocol === 'https:') {
        assert.equal(url.host, 'mapnow-five.vercel.app')
        continue
      }
      assert.equal(url.protocol, 'file:')
      const file = fileURLToPath(url)
      assert.ok((await readFile(file)).length > 100)
      if (url.hash && file.endsWith('.pdf')) {
        assert.match(url.hash, /^#page=[1-9]\d*$/)
        const doc = await PDFDocument.load(await readFile(file))
        assert.ok(Number(url.hash.slice(6)) <= doc.getPageCount())
      } else if (url.hash) assert.equal(await page.locator(url.hash).count(), 1)
    }
    for (const width of [375, 1350]) {
      await page.setViewportSize({ width, height: 850 })
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        'Overflow in ' + name,
      )
      await page.screenshot({ path: evidence + '/' + name + width + '.png', fullPage: true })
    }
    if (name === 'decisions')
      await page.pdf({
        path: evidence + '/readiness-proof.pdf',
        preferCSSPageSize: true,
        printBackground: true,
      })
  }
  assert.deepEqual(reports, [])
  console.log('All local links opened as files. Desktop and phone sizes checked.')
} finally {
  await browser.close()
}
