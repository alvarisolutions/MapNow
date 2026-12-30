// Rehearse and photograph the real training flow. Never open a user's workspace.
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { unzipSync } from 'fflate'
import { PDFDocument } from 'pdf-lib'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const timedClip = process.argv.includes('--film-clock')
const timing = timedClip || process.argv.includes('--time-example')
const studio = process.argv.includes('--studio')
const wattlebend = process.argv.includes('--wattlebend')
const sales = wattlebend || studio || timing || process.argv.includes('--films')
if (timing) await mkdir('tmp/films', { recursive: true })
// The released desktop and timer stills remain paired to the original take.
const frames = timing
  ? await mkdtemp('tmp/films/timing-')
  : wattlebend
    ? 'tmp/films/v3/wattlebend'
    : sales
      ? 'tmp/films/v3/redwood'
      : 'tmp/frames'
const scale = sales ? 2 : 1.5
await mkdir(frames, { recursive: true })
const home = await mkdtemp('tmp/video-project-')
const url = 'http://127.0.0.1:5277'
const child = spawn(process.execPath, ['--import', 'tsx', 'apps/worker/server.ts', '--production'], {
  env: { ...process.env, PORT: '5277', MAPNOW_HOME: home, MAPNOW_DATABASE_URL: '' },
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser
try {
  await new Promise((ok, fail) => {
    const timer = setTimeout(() => fail(Error('Training server did not start')), 1800000)
    child.on('exit', () => {
      clearTimeout(timer)
      fail(Error('Training server unavailable'))
    })
    child.stdout.on('data', (d) => {
      console.log(String(d))
      if (String(d).includes(url)) {
        clearTimeout(timer)
        ok()
      }
    })
  })
  browser = await chromium.launch({
    timeout: 180000,
    executablePath: process.env.MAPNOW_BROWSER || undefined,
  })
  const page = await browser.newPage({
    baseURL: url,
    ...(timedClip ? { recordVideo: { dir: frames, size: { width: 1440, height: 930 } } } : {}),
    viewport: { width: 1440, height: 930 },
    deviceScaleFactor: scale,
    reducedMotion: 'reduce',
  })
  const opened = performance.now()
  page.setDefaultTimeout(240000)
  page.on('pageerror', (e) => console.log('Page error', e.message))
  const button = (name) => page.getByRole('button', { name, exact: true })
  const text = (s) => page.getByText(s, { exact: true }).first()
  const nav = (name) => page.getByRole('navigation').getByText(name, { exact: true }).click()
  const choose = (rev) => page.getByLabel('Design', { exact: true }).selectOption(rev)
  const points = {}
  const snap = async (name, keys = {}) => {
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].filter((i) => i.src).map((i) => i.decode()))
    })
    await wait(350)
    if (sales) {
      const elements = {
        top: page.locator('header'),
        layers: page.locator('aside.layers'),
        inspector: page.locator('aside.inspector'),
        command: page.locator('.command'),
        paper: page.locator('.paper'),
        preview: page.locator('.paper img'),
        sheets: page.locator('aside.scroll'),
        figures: page.locator('.inspector h3').first(),
        summary: page.locator('.stats'),
        input: page.locator('.command input'),
        primary: page.locator('button.primary:visible'),
        modal: page.getByRole('dialog'),
      }
      for (const [id, e] of Object.entries(elements)) {
        if ((await e.first().isVisible()) && !(id in keys)) keys[id] = e.first()
      }
    }
    points[name] = {}
    for (const [key, target] of Object.entries(keys)) {
      const rect = await target.first().boundingBox()
      if (rect) points[name][key] = Object.values(rect).map((n) => Math.round(n * scale))
    }
    await page.mouse.move(40, 50)
    await page.screenshot({ path: frames + '/' + name + '.png', animations: 'disabled' })
    await writeFile(frames + '/points.json', JSON.stringify(points, null, 2))
    console.log('Checked frame', name)
  }
  const generate = async (held = false) => {
    const name = held ? 'Generate 4 ready drafts' : 'Generate 5 drafts'
    await button(name).click()
    if (held) {
      const dialog = page.getByRole('dialog')
      await dialog.getByLabel('I understand the omissions').check()
      await snap('omit', { box: dialog, accept: dialog.getByRole('button', { name }) })
      await dialog.getByRole('button', { name }).click()
    }
    await text(held ? '4 ready · 1 held' : '5 ready · 0 held').waitFor({ timeout: 720000 })
    await page.locator('.paper img').first().waitFor()
  }
  const f05 = page.getByRole('button', { name: /F05 · Potential clearing/ })
  const download = text('Download bundle')
  // A distinct clock for one fictional local demonstration. Start on a loaded
  // confirmed plan. Include the browser, worker, packaging, download and checks.
  // Never mix this result with paired pilot outcomes or human review time.
  async function measureExample() {
    if (timedClip) {
      await button('Generate 5 drafts').hover()
      await wait(1320)
    }
    const began = new Date().toISOString()
    const start = performance.now()
    await generate()
    const readyMs = performance.now() - start
    const [bundle] = await Promise.all([page.waitForEvent('download'), download.click()])
    assert.match(bundle.suggestedFilename(), /MN00_A_001_.*DRAFT.zip/)
    const bytes = await readFile(await bundle.path())
    const downloadedMs = performance.now() - start
    const files = unzipSync(bytes)
    const hash = (b) => createHash('sha256').update(b).digest('hex')
    const m = JSON.parse(Buffer.from(files['manifest.json']).toString())
    assert.ok(m.synthetic && m.mark.includes('INTERNAL DRAFT'))
    assert.deepEqual(
      [m.projectCode, m.design, m.setVersion, m.overlapM2, m.gapM2],
      ['MN00', 'A', '001', 10500, 0],
    )
    assert.deepEqual(m.ready, ['F01', 'F02', 'F03', 'F04', 'F05'])
    assert.equal(Object.keys(m.omissions).length, 0)
    assert.equal(Object.keys(m.files).length, Object.keys(files).length - 1)
    for (const [name, digest] of Object.entries(m.files)) assert.equal(hash(files[name]), digest)
    for (const sheet of m.ready) {
      for (const ext of ['pdf', 'png'])
        assert.equal(
          Object.keys(m.files).filter(
            (name) => name.includes('_' + sheet + '_') && name.endsWith('_DRAFT.' + ext),
          ).length,
          1,
        )
    }
    for (const file of ['areas.csv', 'changes.csv', 'change-log.txt', 'review-summary.txt', 'index.txt'])
      assert.ok(files[file]?.byteLength)
    assert.equal((await PDFDocument.load(files['maps.pdf'])).getPageCount(), 5)
    const checkedMs = performance.now() - start
    const result = {
      began,
      ...(timedClip ? { startOffsetMs: start - opened } : {}),
      browser: browser.version(),
      runtime: process.version,
      readyMs,
      downloadedMs,
      checkedMs,
      size: bytes.length,
      hash: hash(bytes),
      files: Object.keys(files).length,
      figures: m.ready,
    }
    await writeFile(frames + '/timing.json', JSON.stringify(result, null, 2) + '\n')
    await writeFile(frames + '/Example-A.zip', bytes)
    console.log('Local ready-input demonstration', frames, result)
    if (timedClip) {
      await wait(1400)
      const clip = page.video()
      await page.close()
      await clip.saveAs(frames + '/generate.webm')
    } else {
      for (const i of [1, 2, 3, 4, 5]) await printShot(i, 'A')
    }
  }
  async function printShot(number, rev) {
    const sheet = page.locator('button.sheet').filter({ hasText: 'F0' + number + ' ·' })
    await sheet.click()
    await page.locator('.paper img').waitFor()
    await page
      .locator('main.scroll')
      .first()
      .evaluate((el) => (el.scrollTop = 0))
    await snap('F0' + number + rev, { sheet, title: page.locator('.outputs h2') })
  }
  const design = page.getByLabel('Design', { exact: true })
  if (wattlebend) await captureWattlebend()
  else if (!studio) {
    await page.goto('/projects')
    await button('Open sample').waitFor()
    await snap('projects', { open: button('Open sample') })
    if (sales) {
      await page.goto('/projects/new')
      const finder = page.getByPlaceholder('10 Redwood Road or Lot 1 T100')
      await finder.fill('10 Redwood Road')
      await button('Search').click()
      const choices = page.getByRole('checkbox')
      await choices.nth(1).waitFor()
      assert.equal(await choices.count(), 2)
      assert.equal(await choices.first().isChecked(), false)
      await snap('search', { first: choices.first(), second: choices.last(), query: finder })
      await page.goto('/projects')
    }
    await button('Open sample').click()
    await page.getByLabel('Project name').fill('Redwood Road')
    const sample = page.getByRole('button', { name: /MN00/ })
    await snap('sample', { entry: sample })
    await sample.click()
    await text('1.05 ha').waitFor()
    await snap('A', { design, generate: button('Generate 5 drafts'), overlap: text('1.05 ha') })
    if (timing) await measureExample()
    else await captureTraining()
  }
  if (studio || (sales && !timing && !wattlebend)) {
    await page.goto('/test-studio')
    await page.getByTestId('scenario-S03').click()
    await button('Run automatically').click()
    await page
      .getByTestId('scenario-status')
      .filter({ hasText: /^Passed$/ })
      .waitFor({ timeout: 720000 })
    assert.equal(await page.getByTestId('survey-gap').textContent(), '0.19 ha')
    assert.equal(await page.getByTestId('overlap-total').textContent(), 'Withheld')
    await page.evaluate(async () => {
      await document.fonts.ready
      document.querySelector('main.scroll').scrollTop = 0
      await Promise.all([...document.images].filter((i) => i.src).map((i) => i.decode()))
    })
    const top = await page.locator('main.scroll > div').first().boundingBox()
    const end = await page.locator('main .evidence').boundingBox()
    const clip = { ...top, height: end.y + end.height - top.y }
    assert.ok(clip.height + clip.y <= page.viewportSize().height)
    await page.screenshot({ path: frames + '/S03.png', clip })
    console.log('Checked Studio S03, survey hold and redrawn map')
  }

  async function captureWattlebend() {
    await page.goto('/projects/new?sample')
    await page.getByLabel('Project name').fill('Wattlebend')
    await page.getByRole('button', { name: /WB07 · Wattlebend/ }).click()
    await text('2.08 ha').waitFor()
    await button('Consultancy standard').click()
    await snap('standard')
    await button('Apply standard').click()
    await button('Wattlebend Ecology').first().waitFor()
    await snap('A')
    await generate()
    for (const n of [1, 2, 3, 4, 5]) await printShot(n, 'A')
    await nav('Map')
    await choose('B')
    await text('1.41 ha').waitFor()
    assert.equal(await page.locator('[data-layer=lots]').count(), 104)
    await snap('B')
    await page.setViewportSize({ width: 1800, height: 904 })
    await snap('hero')
    await page.getByLabel('View layers for a figure').selectOption('F02')
    await page.getByLabel('View layers for a figure').blur()
    await snap('heroPlan')
    await page.setViewportSize({ width: 1440, height: 930 })
    for (const id of ['F02', 'F03', 'F04', 'F05']) {
      await page.getByLabel('View layers for a figure').selectOption(id)
      await page.getByLabel('View layers for a figure').blur()
      await snap('view' + id)
    }
    await nav('Sources')
    await snap('sources')
    await nav('Map')
    await text('1.41 ha').waitFor()
    await generate()
    for (const n of [1, 2, 3, 4, 5]) await printShot(n, 'B')
    await nav('Compare')
    await text('Footprints and condition classes').waitFor()
    await snap('compare')
    await button('Overlay changes').click()
    await snap('overlay')
    await button('Check extract').click()
    await page.locator('mark').nth(1).waitFor()
    await page
      .locator('mark')
      .first()
      .evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await snap('extract')
    await nav('Map')
    await choose('C')
    await text('0.16 ha').waitFor({ timeout: 30000 })
    await text('Withheld').waitFor({ timeout: 30000 })
    await snap('C')
    await generate(true)
    await snap('held')
    console.log('Verified Wattlebend A, B, C and survey hold', home)
  }

  async function captureTraining() {
    if (sales) {
      await button('Edit request').click()
      await snap('request')
      await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
      await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 6000 })
      await button('Figures').click()
      await snap('layouts')
      await page.getByTitle('Edit F03', { exact: true }).first().click()
      await snap('layoutWater')
      await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
      await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 6000 })
      await button('Layers').click()
      const works = page.locator('button.layerName').filter({ hasText: /^Works/ })
      await works.click()
      await snap('waterLayers')
      await works.click()
      await nav('Sources')
      await snap('sources')
      await nav('Map')
      await text('1.05 ha').waitFor()
    }
    await generate()
    if (sales) {
      for (const i of [1, 2, 3, 4, 5]) await printShot(i, 'A')
    }
    await f05.click()
    await page.getByAltText('Potential clearing print preview').waitFor()
    await snap('draftA', { sheet: f05, map: page.locator('.paper') })
    await download.scrollIntoViewIfNeeded()
    await snap('bundleA', { download })
    const [bundle] = await Promise.all([page.waitForEvent('download'), download.click()])
    assert.match(bundle.suggestedFilename(), /MN00_A_001_.*DRAFT.zip/)
    await nav('Map')
    await choose('B')
    await text('1.29 ha').waitFor()
    await snap('B', { design, generate: button('Generate 5 drafts'), overlap: text('1.29 ha') })
    await generate()
    await snap('draftB', { compare: page.getByRole('navigation').getByText('Compare') })
    if (sales) {
      for (const i of [2, 3, 4, 5]) await printShot(i, 'B')
      await download.scrollIntoViewIfNeeded()
      await snap('bundleB', { download })
    }
    await nav('Compare')
    const breakdown = text('Footprints and condition classes')
    await breakdown.waitFor()
    await snap('compare', {
      breakdown,
      stats: page.locator('.stats'),
      overlay: page.locator('.compareMap'),
    })
    if (sales) {
      await button('Overlay changes').click()
      await snap('overlay', { map: page.locator('.compareMap'), figures: page.locator('.stats') })
      await button('Side by side').click()
    }
    await breakdown.click()
    const degraded = page.getByRole('row').filter({ hasText: 'Degraded' }).first()
    await degraded.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await snap('class', { degraded, stats: page.locator('.stats') })
    const check = button('Check extract')
    await check.evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await snap('extract', { check })
    await check.click()
    await page.locator('mark').nth(1).waitFor()
    await page
      .locator('mark')
      .last()
      .evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await snap('hits', {
      old: page.locator('mark').first(),
      history: page.locator('mark').last(),
      context: button('Show context'),
    })
    await button('Show context').first().click()
    const decisions = page.getByLabel('Match decision')
    if (sales) {
      await decisions.last().evaluate((e) => e.scrollIntoView({ block: 'center' }))
      await snap('context', { first: decisions.first(), second: decisions.last() })
    }
    await decisions.first().selectOption({ label: 'Update needed' })
    if (sales) await snap('current', { first: decisions.first(), second: decisions.last() })
    await decisions.nth(1).selectOption({ label: 'Historical' })
    await decisions.last().evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await wait(550)
    await snap('choices', { first: decisions.first(), second: decisions.last() })
    if (sales) {
      const report = page.getByLabel('Report extract')
      const before = await report.inputValue()
      assert.ok(before.includes('1.05 ha') && before.includes('10,500 m²'))
      await report.fill(before.replace('1.05 ha', '1.29 ha'))
      await check.click()
      await page.locator('mark').first().waitFor()
      assert.equal(await page.locator('mark').count(), 1)
      await snap('recheck', { revised: report, historical: page.locator('mark') })
    }
    await nav('Map')
    await choose('C')
    await text('0.19 ha').waitFor()
    await snap('C', { design, gap: text('0.19 ha'), generate: button('Generate 4 ready drafts') })
    await generate(true)
    await f05.click()
    const review = button('Request review')
    await review.scrollIntoViewIfNeeded()
    await snap('held', { f05, review })
    await review.click()
    await page
      .getByLabel('Review question')
      .fill(
        'Does survey S1 cover the eastern edge of revision C? Please check the 0.19 ha gap and identify any additional survey evidence needed.',
      )
    await snap('refer', { box: page.getByRole('dialog'), save: button('Create review task') })
    await button('Create review task').click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page.getByTitle('Reviews').click()
    await button('Respond').first().click()
    await page
      .getByLabel('Review response')
      .fill(
        'Retain the hold on S1. Attach the corrected training survey and recheck the same design before using any total.',
      )
    await button('Return for rerun').click()
    await button('Prepare rerun').waitFor()
    await snap('task', {
      evidence: button('View evidence'),
      attach: button('Attach source'),
      run: button('Prepare rerun'),
    })
    if (sales) {
      await button('Attach source').click()
      const [upload] = await Promise.all([
        page.waitForResponse((r) => r.url().includes('/upload?')),
        page.locator('input[type=file]').setInputFiles('docs/training/inputs/MN00_S2.gpkg'),
      ])
      assert.ok(upload.ok())
      await button('Use survey S2').waitFor()
      await snap('correct', { confirm: button('Use survey S2') })
      await button('Use survey S2').click()
      await text('1.53 ha').waitFor()
      await snap('S2', { total: text('1.53 ha') })
      await generate()
      await printShot(4, 'C')
      await printShot(5, 'C')
      await download.scrollIntoViewIfNeeded()
      await snap('bundleC', { download })
      await nav('Compare')
      const warning = page.getByText(/The survey basis changed/).first()
      await warning.waitFor()
      await snap('newBasis', { warning })
      await page.getByTitle('Reviews').click()
      await text('Rechecked').waitFor()
      await snap('closed', { evidence: button('View evidence') })
    }
    await button('View evidence').click()
    await text('Withheld').waitFor()
    if (sales) {
      await snap('original')
      await nav('Map')
      await page.locator('aside.inspector').waitFor()
      await snap('mapReturn')

      // Use the fictional multi-parcel and wetland kits to show distinct briefs.
      for (const [id, name, numbers] of [
        ['WG02', 'Wetland reserve', [3, 4]],
        ['EX04', 'Coastal lots', [1, 2, 3]],
      ]) {
        await page.goto('/projects')
        await button('Open sample').click()
        await page.getByLabel('Project name').fill(name)
        await page.getByRole('button', { name: new RegExp(id) }).click()
        await page.locator('aside.inspector').waitFor()
        await snap(id)
        if (id === 'WG02' || id === 'EX04') {
          const toggles = page.locator('button.layerName').filter({
            hasText:
              id === 'WG02'
                ? /^(Works|Vegetation condition|Survey extent)/
                : /^(Works|Vegetation condition|Drainage)/,
          })
          const count = await toggles.count()
          assert.equal(count, 3)
          for (let i = 0; i < count; i++) await toggles.nth(i).click()
          await snap(id + 'Context')
          for (let i = 0; i < count; i++) await toggles.nth(i).click()
        }
        const ready = page.getByRole('button', { name: /^Generate [0-9] drafts/ })
        if (!(await ready.first().isVisible()) || (await ready.first().isDisabled())) continue
        await ready.first().click()
        await page.locator('.paper img').first().waitFor({ timeout: 720000 })
        for (const no of numbers) {
          if (
            await page
              .locator('button.sheet')
              .filter({ hasText: 'F0' + no + ' ·' })
              .count()
          ) {
            await printShot(no, id)
            if (no === 4) {
              await button('Request review').click()
              await page
                .getByLabel('Review question')
                .fill(
                  'Please check the survey limits before we use these condition grades. The client also needs a separate habitat assessment. Which field records do you need?',
                )
              await snap('specialist')
              await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
            }
          }
        }
      }
    }
    console.log('Reviewed original hold', home)
  }
} catch (error) {
  const page = browser?.contexts()[0]?.pages()[0]
  if (wattlebend && page && !page.isClosed()) await page.screenshot({ path: frames + '/failure.png' })
  throw error
} finally {
  await browser?.close()
  child.kill()
}
