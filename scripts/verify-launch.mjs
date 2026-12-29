// Exercise only extracted, temporary copies. Never read a facilitator's saved results.
import { chromium } from 'playwright'
import { unzipSync } from 'fflate'
import { PDFDocument } from 'pdf-lib'
import { createHash } from 'node:crypto'
import { resolve, dirname, relative, isAbsolute } from 'node:path'
import { mkdir, readFile, writeFile, mkdtemp, readdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const out = 'output/launch'
const scratch = await mkdtemp('tmp/kit-qa-')
const name = 'MapNow/05 Facilitator/Pilot results.html'
const data = unzipSync(await readFile(out + '/MapNow-Launch-Kit.zip'))
const participant = unzipSync(data['MapNow/04 Participant/MapNow-Consultant-Exercise.zip'])
const baseline = unzipSync(await readFile('output/MapNow-Consultant-Exercise.zip'))
assert.deepEqual(Object.keys(participant).sort(), Object.keys(baseline).sort())
for (const [name, file] of Object.entries(baseline)) {
  if (name === 'Consultant/Consultant_Brief.pdf') {
    const brief = await PDFDocument.load(participant[name])
    assert.equal(brief.getPageCount(), 1)
    assert.equal(brief.getTitle(), 'MapNow | Redwood Road consultant exercise')
  } else assert.deepEqual(participant[name], file)
}
const proof = await PDFDocument.load(data['MapNow/05 Facilitator/MapNow-Print-Review.pdf'])
assert.equal(proof.getPageCount(), 6)
for (const page of proof.getPages()) {
  assert.ok(Math.abs(page.getWidth() * 25.4 / 72 - 420) < 0.02)
  assert.ok(Math.abs(page.getHeight() * 25.4 / 72 - 297) < 0.02)
}
assert.equal(proof.getForm().getFields().length, 24)
const costs = unzipSync(data['MapNow/05 Facilitator/MapNow-Pilot-Costs.xlsx'])
const sheetNames = Object.keys(costs).filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/.test(p))
assert.equal(sheetNames.length, 2)
assert.ok(!Object.keys(costs).some((p) => /vbaProject|externalLinks|connections\.xml/i.test(p)))
for (const sheet of sheetNames) {
  const xml = Buffer.from(costs[sheet]).toString('utf8')
  assert.equal(/\bt="e"/.test(xml), false)
  assert.match(xml, /dataValidations/)
  assert.match(xml, /conditionalFormatting/)
}
const gis = unzipSync(data['MapNow/03 Training/MapNow-Redwood-Road-GIS.zip'])
assert.deepEqual(Object.keys(gis).sort(), [
  'README.txt',
  'Redwood-Road-B-DRAFT.qgs',
  'Redwood-Road-B.gpkg',
  'SHA256SUMS.txt',
  'source.json',
])
const source = JSON.parse(Buffer.from(gis['source.json']).toString('utf8'))
assert.equal(source.approvedForLive, false)
assert.equal(
  source.mapsPdfSHA256,
  createHash('sha256').update(data['MapNow/01 Share/Redwood-Road-B.pdf']).digest('hex'),
)
assert.deepEqual(Object.keys(source.layers).sort(), ['overlap_b', 'study_site', 'works_a', 'works_b'])
for (const row of Buffer.from(gis['SHA256SUMS.txt']).toString('utf8').trim().split(/\r?\n/)) {
  const [hash, name] = row.split('  ')
  assert.equal(hash, createHash('sha256').update(gis[name]).digest('hex'))
}
const presentation = unzipSync(data['MapNow/02 Sales/MapNow-Demo.pptx'])
assert.equal(
  Object.keys(presentation).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).length,
  6,
)
for (let i = 1; i <= 6; i++) {
  const notes = Buffer.from(presentation['ppt/notesSlides/notesSlide' + i + '.xml']).toString('utf8')
  assert.ok(
    notes.includes('Notes') && notes.includes('Sources') && notes.includes('mapnow-five.vercel.app'),
  )
}
const demo = await PDFDocument.load(data['MapNow/01 Share/MapNow-Demo.pdf'])
assert.equal(demo.getPageCount(), 6)
assert.ok(demo.getPages().every((p) => Math.abs(p.getWidth() / p.getHeight() - 16 / 9) < 0.001))
const share = unzipSync(await readFile(out + '/MapNow-Share.zip'))
const videoGuide = await PDFDocument.load(share['MapNow/MapNow-Video-Guide.pdf'])
assert.equal(videoGuide.getPageCount(), 1)
const planner = await PDFDocument.load(data['MapNow/02 Sales/MapNow-Demo-Planner.pdf'])
assert.equal(planner.getPageCount(), 2)
const sheetIndex = Buffer.from(data['MapNow/02 Sales/MapNow-Source-Index.csv']).toString('utf8')
assert.equal(sheetIndex.trim().split(/\r?\n/).length, 78)
const storyLinks = [...sheetIndex.matchAll(/https:\/\/mapnow-five\.vercel\.app\/watch#([a-z]+)/g)].map(
  (match) => match[1],
)
assert.equal(storyLinks.length, 77)
assert.deepEqual(
  new Set(storyLinks),
  new Set(['site', 'water', 'survey', 'clearing', 'report', 'review']),
)
const allowed = [
  'Redwood-Road-B.pdf',
  'MapNow-Demo.pdf',
  'MapNow-Overview.pdf',
  'MapNow-Training.mp4',
  'MapNow-Training.srt',
  'MapNow-Training.vtt',
  'MapNow-Video-Guide.pdf',
  'Transcript.txt',
]
assert.deepEqual(
  Object.keys(share).sort(),
  allowed.map((n) => 'MapNow/' + n).sort(),
)
for (const file of allowed) assert.deepEqual(share['MapNow/' + file], data['MapNow/01 Share/' + file])
for (const [key, bytes] of Object.entries(data)) {
  const full = resolve(scratch, key)
  const rel = relative(resolve(scratch, 'MapNow'), full)
  assert.ok(!isAbsolute(rel) && !rel.startsWith('..') && rel.length > 0)
  await mkdir(dirname(full), { recursive: true })
  await writeFile(full, bytes)
}
const path = 'tmp/kit-review/'
await mkdir(path, { recursive: true })
const browser = await chromium.launch({ timeout: 180000 })
try {
  const page = await browser.newPage({
    acceptDownloads: true,
    viewport: { width: 1300, height: 1000 },
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(120000)
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('requestfailed', (r) => errors.push(r.resourceType()))
  page.on('request', (r) => {
    if (/^https?:/i.test(r.url())) errors.push('Unexpected external request')
  })
  await page.goto(pathToFileURL(resolve(scratch, name)).href)
  await page.locator('.result').first().waitFor()
  await page.evaluate(() => document.fonts.ready)
  const text = () => page.locator('.result').allTextContents()
  const states = () => page.locator('.result').evaluateAll((nodes) => nodes.map((n) => n.dataset.state))
  const fill = async (fields) =>
    page.evaluate((values) => {
      for (const [name, value] of Object.entries(values)) {
        const input = document.getElementById(name)
        if (typeof value === 'boolean') input.checked = value
        else input.value = value
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }
    }, fields)
  assert.deepEqual(await states(), Array(5).fill('pending'))
  await page.screenshot({ path: path + 'scorecard.png', fullPage: true })
  const main = {
    review: true,
    planted: 4,
    caught: 4,
    accepted: 0,
    routineP01: 'solo',
    routineP02: 'solo',
    referP01: 'solo',
    referP02: 'solo',
  }
  // The paired median must come from the two distributions, never the mean of the five ratios.
  for (let i = 1; i <= 5; i++) {
    const id = '0' + i
    main['old' + id] = [10, 20, 50, 400, 500][i - 1]
    main['new' + id] = [32, 40, 25, 18, 12][i - 1]
    main['initial' + id] = i === 3 ? 'timeout' : 'ready'
    main['revision' + id] = i === 1 ? 'incomplete' : 'ready'
    if (i !== 3) main['initialTime' + id] = i === 1 ? 600 : 590.25
    if (i !== 1) main['revisionTime' + id] = 120
  }
  await fill(main)
  assert.deepEqual(await states(), Array(5).fill('pending'))
  await page.locator('#confirmed').check()
  assert.deepEqual(await states(), Array(5).fill('met'))
  const summary = await text()
  assert.match(summary[0], /50% lower/)
  assert.match(summary[1], /4 \/ 5 on time/)
  // Mark the proof, including the fictional values used below, as a test.
  await page
    .locator('header small')
    .evaluate((el) => (el.textContent = 'Layout test · fictional scores'))
  await page
    .locator('#scope')
    .evaluate((el) => (el.textContent = 'Synthetic regression inputs only. No pilot has been scored.'))
  const printable = await page.pdf({
    path: path + 'pilot-proof.pdf',
    preferCSSPageSize: true,
    printBackground: true,
  })
  const pdf = await PDFDocument.load(printable)
  assert.equal(pdf.getPageCount(), 1)
  const size = pdf.getPage(0).getSize()
  assert.ok(Math.abs(size.width - 595.28) < 2 && Math.abs(size.height - 841.89) < 2)
  for (const width of [1300, 1024, 850, 650, 390, 320]) {
    await page.setViewportSize({ width, height: 850 })
    assert.ok(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll('input:not([type=file]),select')].every(
            (e) => e.getBoundingClientRect().right <= innerWidth,
          ),
      ),
      'Overflow at ' + width,
    )
    if ([1300, 390].includes(width))
      await page.screenshot({ path: path + 'trial-' + width + '.png', fullPage: true })
  }
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()])
  const saved = await readFile(await download.path())
  assert.equal(JSON.parse(saved).payload.initial03, 'timeout')
  await fill({ new01: '', revisionTime02: 120.01, initialTime01: 600.01, caught: 3, routineP01: 'help' })
  assert.deepEqual(await states(), ['pending', 'miss', 'miss', 'miss', 'miss'])
  const file = (buffer) =>
    page.locator('#upload').setInputFiles({ name: 'qa.json', mimeType: 'application/json', buffer })
  await file(Buffer.from('{"version":"MapNow-paired-v1","payload":{"missing":true}}'))
  await page.getByText(/current entries are unchanged/).waitFor()
  assert.deepEqual(await states(), ['pending', 'miss', 'miss', 'miss', 'miss'])
  page.once('dialog', (dialog) => dialog.accept())
  await file(saved)
  await page.getByText(/Private results opened/).waitFor()
  assert.deepEqual(await text(), summary)
  await fill({ planted: 3, caught: 5 })
  assert.ok(await page.locator('#save').isDisabled())
  await fill({ planted: 0, caught: 0, initial01: 'failed', revision02: '' })
  assert.deepEqual(await states(), ['met', 'miss', 'pending', 'pending', 'met'])
  await fill({ accepted: 1, new03: 25.01 })
  assert.equal((await states())[3], 'miss')
  assert.equal((await states())[0], 'miss')
  await fill({ new03: 60, new01: 60, new02: 60 })
  assert.match((await text())[0], /20% higher/)
  page.once('dialog', (d) => d.accept())
  await page.locator('#reset').click()
  assert.deepEqual(await states(), Array(5).fill('pending'))
  assert.ok((await page.locator('#confirmed').isChecked()) === false)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
const lines = []
for (const file of (await readdir(out)).filter((s) => /^MapNow-[A-Za-z-]+\.zip$/.test(s)).sort()) {
  const checksum = createHash('sha256')
    .update(await readFile(out + '/' + file))
    .digest('hex')
  lines.push(checksum + '  ' + file)
}
await writeFile(out + '/SHA256SUMS.txt', lines.join('\n') + '\n')
console.log(
  'Verified extracted private kit, share-only inventory, offline trial results, print, save/reopen and archive digests.',
)
