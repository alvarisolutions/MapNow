// Local static rehearsal. The optional production pass never submits a form.
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { once } from 'node:events'
import express from 'express'
import { chromium } from 'playwright'
import { PDFDocument } from 'pdf-lib'
const target = process.env.MAPNOW_PUBLIC_ORIGIN
const folder = process.env.MAPNOW_REVIEW_DIR || 'tmp/estimate'
await mkdir(folder, { recursive: true })
const app = express()
app.use(express.static(process.env.MAPNOW_PUBLIC_DIR || 'dist-site', { extensions: ['html'] }))
const server = target ? null : app.listen(0, '127.0.0.1')
if (server) await once(server, 'listening')
const origin = target || 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({ executablePath: process.env.MAPNOW_BROWSER, timeout: 120000 })
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (req) => {
    if (req.method() !== 'GET' || req.url().includes('/api/') || req.url().includes('34800'))
      errors.push('Unexpected calculator request')
  })
  await page.goto(origin, { waitUntil: 'domcontentloaded' })
  await page.evaluate(async () => {
    await document.fonts.ready
    await document.querySelector('.product-view img').decode()
  })
  const text = (key) => page.locator('[data-value="' + key + '"]').textContent()
  const fill = (key, v) => page.locator('#cost-' + key).fill(String(v))
  const cost = page.locator('#savings')
  assert.equal(await text('gross'), '$64,800')
  assert.equal(await page.locator('[data-value=costs]').isVisible(), false)
  assert.match(await text('routine'), /432 of 720/)
  for (const width of [1440, 1024, 971, 900, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 920 })
    await page.evaluate(() => scrollTo(0, 0))
    await page.screenshot({ path: folder + '/hero-' + width + '.png' })
    const headings = await page
      .locator('h1')
      .evaluate((node) =>
        Math.round(node.getBoundingClientRect().height / parseFloat(getComputedStyle(node).lineHeight)),
      )
    console.log(width, headings)
    assert.ok(headings <= 4)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  }
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.locator('.process img').evaluate((e) => e.decode())
  await page.locator('.process').screenshot({ path: folder + '/workflow.png' })
  await cost.screenshot({ path: folder + '/example.png' })
  await page.locator('#calculator summary').press('Enter')
  for (const [k, v] of Object.entries({ minutes: 30, hourly: 100, software: 500, setup: 2400 }))
    await fill(k, v)
  assert.equal(await text('net'), '$34,800')
  assert.match(await text('breakeven'), /84 routine maps/)
  await cost.screenshot({ path: folder + '/costs.png' })
  await page.evaluate(() => {
    window.print = () => {
      window.__estimate = document.body.classList.contains('printing-costs')
    }
  })
  await page.locator('[data-print]').click()
  assert.equal(
    await page.evaluate(() => window.__estimate && !document.body.classList.contains('printing-costs')),
    true,
  )
  await page.evaluate(() => document.body.classList.add('printing-costs'))
  const report = await page.pdf({ path: folder + '/costs.pdf', format: 'A4' })
  assert.equal((await PDFDocument.load(report)).getPageCount(), 1)
  await page.evaluate(() => document.body.classList.remove('printing-costs'))
  await fill('fee', '0')
  assert.equal(await text('netLabel'), 'Additional first-year cost')
  assert.equal(await text('net'), '$30,000')
  await fill('minutes', '')
  assert.equal(await page.locator('[data-value=costs]').isVisible(), false)
  await fill('share', '101')
  assert.equal(await text('gross'), '—')
  assert.ok(await page.locator('[data-print]').isDisabled())
  await page.locator('[data-reset]').click()
  assert.equal(await text('gross'), '$64,800')
  assert.equal(await page.locator('#cost-reports').evaluate((el) => el === document.activeElement), true)
  await page.setViewportSize({ width: 360, height: 780 })
  await cost.screenshot({ path: folder + '/mobile.png' })
  assert.equal(
    await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)].length),
    0,
  )
  const url = await page.locator('.inspect').getAttribute('href')
  assert.equal(url, '/example/Wattlebend-B.pdf#page=2')
  const res = await page.request.get(origin + url)
  assert.ok(res.ok())
  const bytes = await res.body()
  assert.ok(bytes.equals(await readFile('apps/site/public/example/Wattlebend-B.pdf')))
  assert.equal((await PDFDocument.load(bytes)).getPageCount(), 5)
  assert.deepEqual(errors, [])
  console.log('Savings, cost increase, reset, no capture, one-page print and five-page sample passed.')
} finally {
  await browser.close()
  server?.close()
}
