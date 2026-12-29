// Exercise the unlisted reader using a real browser. External publisher requests
// are replaced with a local response. A separate manual check verifies PDF viewers.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, readFile } from 'node:fs/promises'
import express from 'express'
import { chromium, firefox, webkit } from 'playwright'

const catalogue = JSON.parse(await readFile('docs/research/coterra-mapping/catalogue.json', 'utf8'))
const { documents, sheets } = catalogue
const policy = JSON.parse(await readFile('vercel.json', 'utf8')).headers.find((h) =>
  h.source.includes('map-library'),
)
const app = express()
app.use((req, res, next) => {
  if (['/map-library', '/map-library.html'].includes(req.path))
    // Loopback uses HTTP. WebKit also upgrades local assets if this is left on.
    for (const h of policy.headers)
      res.setHeader(h.key, h.value.replace('; upgrade-insecure-requests', ''))
  next()
})
app.use(express.static(process.env.MAPNOW_PUBLIC_DIR || 'dist-site', { extensions: ['html'] }))
const target = process.env.MAPNOW_PUBLIC_ORIGIN
const server = target ? null : app.listen(0, '127.0.0.1')
if (server) await once(server, 'listening')
const origin = target || 'http://127.0.0.1:' + server.address().port
const url = origin + '/map-library'
const engine = process.env.MAPNOW_ENGINE || 'chromium'
const dir = (process.env.MAPNOW_REVIEW_DIR || 'tmp/library-review') + '/' + engine
await mkdir(dir, { recursive: true })
const browser = await { chromium, firefox, webkit }[engine].launch({
  executablePath: process.env.MAPNOW_BROWSER || undefined,
  timeout: 180000,
})
const errors = []
const requests = []
async function checkPage(scripting) {
  const context = await browser.newContext({ javaScriptEnabled: scripting, acceptDownloads: true })
  await context.route('**/*', (route) => {
    const u = new URL(route.request().url())
    if (u.origin === origin) return route.continue()
    requests.push(u.href)
    return route.fulfill({
      contentType: 'text/html',
      body: '<title>Publisher request intercepted</title>',
    })
  })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(20000)
  await page.goto(url)
  return page
}
try {
  const page = await checkPage(true)
  const at = (id) => page.locator('[data-id="' + id + '"]')
  const visible = () => page.locator('article:visible').count()
  const expected = (id) => sheets.filter((s) => s.topic === id).length
  const press = (s) => page.locator(s).click()
  const shot = (n) => page.screenshot({ path: dir + '/' + n + '.png' })
  const fits = async () =>
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Horizontal overflow',
    )
  assert.equal(await visible(), sheets.length)
  assert.equal(await page.locator('#reset').isVisible(), false)
  assert.deepEqual(requests, [])
  await press('#five')
  assert.equal(new URL(page.url()).hash, '#five-drafts')
  await page.reload()
  assert.deepEqual(
    (
      await page.locator('article:visible').evaluateAll((nodes) => nodes.map((c) => c.dataset.topic))
    ).sort(),
    ['F01', 'F02', 'F03', 'F04', 'F05'],
  )
  await page.goto(url + '#project-reports')
  await page.waitForFunction(() => document.querySelector('#series').value === 'Project')
  assert.equal(
    await visible(),
    sheets.filter((s) => (s.series ?? documents[s.source].series) === 'Project').length,
  )
  await press('#reset')
  assert.equal(new URL(page.url()).hash, '')
  await page.evaluate(() => scrollTo(0, 0))
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex, nofollow/)
  const links = await page.locator('.open').evaluateAll((nodes) => nodes.map((a) => a.href))
  assert.deepEqual(
    links,
    sheets.map((s) => documents[s.source].url + '#page=' + s.page),
  )
  for (const width of [320, 360, 390, 595, 720, 768, 990, 1001, 1024, 1231, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await fits()
    assert.equal(await page.locator('aside').isVisible(), width > 1000)
    assert.equal(await page.locator('.mobile-topics').isVisible(), width <= 1000)
    if ([320, 390, 1024, 1440].includes(width)) await shot('library-' + width)
  }
  await press('aside button[data-topic="F03"]')
  assert.equal(await visible(), expected('F03'))
  await page.selectOption('#series', 'Peer')
  assert.equal(
    await visible(),
    sheets.filter((s) => s.topic === 'F03' && documents[s.source].series === 'Peer').length,
  )
  await page.fill('#query', 'no possible match here')
  assert.equal(await visible(), 0)
  assert.ok(await page.locator('#empty').isVisible())
  await press('#all')
  await press('#journey')
  assert.equal(
    await visible(),
    sheets.filter((s) => documents[s.source].project === 'Kennedy Bay jetty').length,
  )
  await at('kennedy-28').locator('.save').click()
  assert.equal(await page.locator('#save-count').textContent(), '1')
  await page.reload()
  await press('#saved')
  assert.equal(await visible(), 1)
  const waiting = page.waitForEvent('download')
  await press('#download')
  const download = await waiting
  const csv = await readFile(await download.path(), 'utf8')
  assert.equal(csv.trim().split(/\r?\n/).length, 2)
  assert.ok(csv.includes(documents.kennedy.url + '#page=28'))
  assert.ok(csv.includes('#kennedy-28'))
  await press('#saved')
  await at('kennedy-28').locator('.open').focus()
  await page.keyboard.press('Enter')
  await page.waitForSelector('dialog[open]')
  assert.equal(new URL(page.url()).hash, '#kennedy-28')
  async function loadWhenRequested() {
    if (await page.locator('#load').isVisible()) {
      assert.ok(!(await page.locator('#expand').isVisible()))
      await press('#load')
    }
  }
  await loadWhenRequested()
  const frame = page.locator('#reader iframe')
  assert.equal(await frame.getAttribute('src'), documents.kennedy.url + '#page=28&view=Fit')
  assert.equal(await page.locator('#reader .references a').count(), 3)
  assert.equal(await page.locator('#reader .film-ref a').getAttribute('href'), '/films#site')
  assert.equal(await page.locator('#reader .film-ref a').getAttribute('target'), '_blank')
  await page.waitForFunction(() => !!document.querySelector('#reader iframe')?.contentWindow)
  assert.equal(await page.locator('#panel').isVisible(), false)
  assert.equal(await page.locator('#reader').getAttribute('aria-labelledby'), 'map-title')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'map-title')
  const kennedy = sheets.find((s) => s.source === 'kennedy' && s.page === 28)
  assert.equal(await page.locator('#map-lesson span').textContent(), kennedy.lesson)
  assert.equal(
    await page.locator('#map-title').textContent(),
    documents.kennedy.project + ' · ' + kennedy.title,
  )
  assert.ok((await frame.boundingBox()).width >= 1438)
  await shot('full-map')
  await press('#expand')
  assert.ok(await page.locator('#panel').isVisible())
  assert.equal(await page.locator('#reader').getAttribute('aria-labelledby'), 'reader-title')
  assert.ok(!(await page.locator('#map-lesson').isVisible()))
  assert.equal(await frame.getAttribute('src'), documents.kennedy.url + '#page=28&view=Fit')
  await press('#next')
  assert.equal(await page.locator('#reader-place').textContent(), 'Piara Waters')
  await loadWhenRequested()
  assert.ok(await page.locator('#panel').isVisible())
  await press('#expand')
  assert.ok(await page.locator('#map-lesson').isVisible())
  await press('#prev')
  await loadWhenRequested()
  assert.ok(await page.locator('#map-title').isVisible())
  await page.setViewportSize({ width: 768, height: 780 })
  assert.ok(await page.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth))
  await page.setViewportSize({ width: 390, height: 740 })
  await page.locator('#panel').waitFor({ state: 'visible' })
  assert.ok(!(await page.locator('#expand').isVisible()))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.keyboard.press('Escape')
  await page.waitForSelector('dialog', { state: 'hidden' })
  // The dialog's close event is queued after it stops being visible.
  await frame.waitFor({ state: 'detached' })
  assert.equal(await page.locator('iframe').count(), 0)
  assert.equal(
    await page.evaluate(() => document.activeElement.closest('article')?.dataset.id),
    'kennedy-28',
  )

  await page.goto(url + '#wattle-plan-55')
  await page.waitForSelector('dialog[open]')
  assert.equal(await frame.count(), 0)
  assert.ok(!(await page.locator('#load').isVisible()))
  assert.ok(!(await page.locator('#expand').isVisible()))
  assert.equal(
    await page.locator('#direct').getAttribute('href'),
    documents['wattle-plan'].url + '#page=55',
  )
  await press('#close')
  await page.setViewportSize({ width: 320, height: 710 })
  await page.selectOption('#mobile-topic', 'F04')
  assert.equal(await visible(), expected('F04'))
  await page.fill('#query', 'CPS 11200/1')
  assert.equal(await visible(), 1)
  await at('kennedy-32').locator('.open').click()
  assert.ok(await page.locator('#load').isVisible())
  assert.equal(await frame.count(), 0)
  assert.ok(await page.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth))
  await shot('reader-mobile')
  await press('#save-open')
  await press('#close')
  await page.waitForSelector('dialog', { state: 'hidden' })
  await press('#saved')
  assert.equal(await visible(), 2)
  assert.ok(requests.length > 0)
  assert.ok(
    requests.every((r) => [documents.kennedy.url, documents.piara.url].includes(r.split('#')[0])),
  )
  const before = requests.length
  const plain = await checkPage(false)
  assert.equal(await plain.locator('article').count(), sheets.length)
  assert.equal(await plain.locator('.interactive:visible').count(), 0)
  await plain.locator('summary').first().click()
  assert.ok(await plain.locator('details[open] .references a').first().isVisible())
  assert.ok(await plain.locator('details[open] .film-ref a').first().isVisible())
  assert.equal(requests.length, before)
  assert.deepEqual(errors, [])
  console.log(
    browser.version(),
    sheets.length,
    'page links, 11 widths, filters, saved maps, CSV, reader, keyboard, direct and no-script access passed.',
  )
} finally {
  await browser.close()
  server?.close()
}
