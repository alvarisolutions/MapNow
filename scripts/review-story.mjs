// A visitor needs no credentials or business form to see the product film.
// Check the one-click path, eleven chapter seeks, text alternative and legacy links.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, readFile } from 'node:fs/promises'
import express from 'express'
import { chromium, firefox, webkit } from 'playwright'

const film = JSON.parse(await readFile('apps/site/story.json', 'utf8'))
const stream = JSON.parse(await readFile('apps/site/stream.json', 'utf8'))
const originOverride = process.env.MAPNOW_PUBLIC_ORIGIN
const app = express()
app.use(express.static(process.env.MAPNOW_PUBLIC_DIR || 'dist-site', { extensions: ['html'] }))
const server = originOverride ? null : app.listen(0, '127.0.0.1')
if (server) await once(server, 'listening')
const origin = originOverride || 'http://127.0.0.1:' + server.address().port
const engine = process.env.MAPNOW_ENGINE || 'chromium'
const file = '/story/MapNow-Redwood-Road.mp4'
const folder = (process.env.MAPNOW_REVIEW_DIR || 'tmp/site-review') + '/story-' + engine
await mkdir(folder, { recursive: true })
const browser = await { chromium, firefox, webkit }[engine].launch({
  executablePath: process.env.MAPNOW_BROWSER || undefined,
  timeout: 180000,
})
try {
  console.log(engine, browser.version(), originOverride ? 'hosted' : 'local')
  const context = await browser.newContext({
    viewport: { width: 1440, height: 920 },
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.__copied = text
        },
      },
      configurable: true,
    })
  })
  page.setDefaultTimeout(65000)
  page.setDefaultNavigationTimeout(100000)
  const problems = []
  const calls = []
  const sections = []
  const originalRequests = []
  page.on('pageerror', (e) => problems.push(String(e).slice(0, 150)))
  page.on('request', (req) => {
    calls.push(req.url())
    if (req.url().endsWith(file)) {
      const url = new URL(page.url())
      const info = {
        page: url.pathname + url.hash,
        type: req.resourceType(),
        range: req.headers().range || 'none',
        afterSections: sections.length,
      }
      originalRequests.push(info)
      console.log('Native film request', info)
    }
    if (req.method() !== 'GET' || req.url().includes('/api/'))
      problems.push(req.method() + ' ' + new URL(req.url()).pathname)
  })
  page.on('response', (res) => {
    if (res.url().endsWith('/story/' + stream.name)) {
      const hdr = res.headers()
      sections.push([res.status(), Number(hdr['content-length']), hdr['content-range']])
    }
    if (res.status() >= 400) problems.push([res.status(), new URL(res.url()).pathname])
  })
  const snap = (name) => page.screenshot({ path: folder + '/' + name + '.png' })
  const open = async (path) => {
    await page.goto(origin + path, { waitUntil: 'domcontentloaded' })
    await page.evaluate(() => document.fonts.ready)
  }
  const width = async (w, height = w >= 900 ? 900 : 820) => {
    await page.setViewportSize({ width: w, height })
    const screen = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
    assert.equal(screen[0], screen[1], 'Overflow at ' + w)
  }
  const playing = async (start) => {
    await page.waitForFunction((s) => {
      const v = document.querySelector('video')
      if (!v) return false
      if (v.error) throw Error('Video failed ' + v.error.code + ' ' + v.error.message)
      if (
        !v.paused &&
        !v.seeking &&
        v.readyState >= 2 &&
        v.currentTime > s + 0.32 &&
        v.currentTime < s + 11
      ) {
        v.pause()
        return true
      }
      return false
    }, start)
    const state = await page.locator('video').evaluate((v) => ({
      source: v.currentSrc,
      time: v.currentTime,
      length: v.duration,
      pixels: [v.videoWidth, v.videoHeight],
      sound: Boolean(v.mozHasAudio || v.webkitAudioDecodedByteCount > 0 || v.audioTracks?.length > 0),
      visible: !!v.getClientRects().length,
    }))
    assert.ok(state.visible && Math.abs(state.length - film.seconds) < 0.16)
    if (state.source.startsWith('blob:')) {
      assert.ok(state.source.startsWith('blob:' + origin + '/'))
      assert.ok(sections.length)
    } else {
      assert.equal(state.source, origin + file)
      console.log('Native playback from', start)
    }
    assert.ok(state.pixels.every((n) => n > 0))
    if (engine !== 'webkit') {
      assert.deepEqual(state.pixels, [1920, 1080])
      assert.equal(state.sound, true, 'Missing decoded speech in ' + engine)
    }
    return state
  }
  const watch = page.locator('[data-film]')
  await open('/')
  assert.equal(await page.locator('video,[data-rev],.chooser,.chapters').count(), 0)
  assert.equal(
    calls.some((a) => a.endsWith('.mp4')),
    false,
  )
  assert.equal(await watch.getAttribute('href'), '/watch')
  await watch.press('Enter')
  const first = await playing(0)
  assert.equal(await page.locator('#screening[open]').count(), 1)
  // On Windows, WebKit's native media process can bypass request events.
  // Its playing element must report the same URL and duration above.
  if (engine !== 'webkit') {
    assert.ok(first.source.startsWith('blob:'), 'Expected bounded fragment playback')
    assert.equal(
      calls.some((x) => x.endsWith(file)),
      false,
    )
  }
  await snap('opened')
  console.log('One click', first)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('#screening video'))
  assert.ok(await watch.evaluate((e) => document.activeElement === e))
  await width(390)
  await watch.click()
  await playing(0)
  await snap('mobile-cinema')
  await page.getByRole('button', { name: 'Close video' }).click()
  await page.waitForFunction(() => !document.querySelector('#screening video'))
  await watch.click()
  await playing(0)
  await page.locator('#screening a[href="#demo"]').click()
  await page.waitForURL(origin + '/#demo')
  await page.waitForFunction(() => !document.querySelector('#screening video'))
  console.log('Keyboard and mobile modal, including local CTA')
  await width(1440)
  await open('/watch')
  await page.locator('.start-film:visible').waitFor()
  await page.evaluate(async () => {
    const img = new Image()
    img.src = document.querySelector('video').poster
    await img.decode()
  })
  assert.equal(await page.locator('[data-section]').count(), film.chapters.length)
  for (const size of [1440, 1280, 1120, 1024, 961, 960, 800, 768, 640, 390, 360, 320]) {
    await width(size)
    if ([1440, 1024, 390, 320].includes(size)) await snap('player-' + size)
  }
  await width(1440)
  await page.locator('.start-film').press('Enter')
  await playing(0)
  for (const chapter of film.chapters) {
    const started = performance.now()
    const link = page.locator('[data-section="' + chapter.id + '"]')
    await link.press('Enter')
    const state = await playing(chapter.start)
    await page.locator('[aria-current="true"][data-section="' + chapter.id + '"]').waitFor()
    assert.equal(new URL(page.url()).hash, '#' + chapter.id)
    console.log(
      'Seek',
      chapter.id,
      Math.round(100 * state.time) / 100,
      Math.round(performance.now() - started),
      'ms',
    )
  }
  await page.locator('.copy').click()
  await page.locator('.notice:not(:empty)').waitFor()
  assert.equal(await page.locator('.notice').textContent(), 'Chapter link copied.')
  assert.equal(await page.evaluate(() => window.__copied), origin + '/watch#meeting')
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
  })
  await page.locator('.copy').click()
  assert.equal(await page.locator('.notice').textContent(), origin + '/watch#meeting')
  await page.locator('video').evaluate((v) => {
    v.currentTime = v.duration - 2
    return v.play()
  })
  await page.getByRole('button', { name: 'Replay film' }).waitFor()
  await page.locator('.start-film').click()
  await playing(0)
  await page.locator('.media-links a[href="#transcript"]').click()
  assert.equal(await page.locator('#transcript[open] h3').count(), film.chapters.length)
  assert.match(await page.locator('.transcript-copy').textContent(), /1\.53 ha/)
  await width(390)
  // Same-document changes seek a paused player. A fresh deep link offers Play.
  await open('/watch#review')
  await page.waitForSelector('[data-section="review"][aria-current]')
  assert.equal(await page.locator('video').evaluate((v) => v.paused), true)
  await page.waitForFunction(
    (s) => Math.abs(document.querySelector('video').currentTime - s) < 0.1,
    film.chapters.find((c) => c.id === 'review').start,
  )
  await open('/')
  await open('/watch#review')
  const review = film.chapters.find((c) => c.id === 'review')
  const time = Math.floor(review.start / 60) + ':' + String(Math.floor(review.start % 60)).padStart(2, '0')
  await page.getByRole('button', { name: 'Play from ' + time + ' · ' + review.title }).waitFor()
  await snap('linked')
  await page.locator('.start-film').click()
  await playing(film.chapters.find((c) => c.id === 'review').start)
  await snap('mobile-review')
  await open('/')
  await open('/watch#t=142')
  await page.locator('.start-film').click()
  await playing(142)
  await open('/')
  await open('/watch#transcript')
  await page.locator('#transcript[open]').waitFor()
  if (first.source.startsWith('blob:')) {
    assert.ok(sections.length >= film.chapters.length)
    assert.ok(
      sections.every(
        ([status, n, range]) =>
          status === 206 && n > 0 && n < 1500000 && range.endsWith('/' + stream.bytes),
      ),
    )
    assert.deepEqual(originalRequests, [], 'Unexpected native film request')
    console.log(
      'Verified',
      sections.length,
      'partial responses. Max bytes',
      Math.max(...sections.map((s) => s[1])),
    )
  }
  await page.locator('a[href="/practice"]').click()
  await page.locator('[data-design="B"]').waitFor()
  for (const hash of ['maps', 'training', 'example', 'survey-gap']) {
    // This page immediately replaces itself. Wait for fonts on the destination.
    await page.goto(origin + '/#' + hash, { waitUntil: 'commit' })
    await page.waitForURL(origin + '/practice#' + hash)
    await page.evaluate(() => document.fonts.ready)
    await page.locator('#' + hash).waitFor()
    if (hash === 'survey-gap') await page.locator('[data-design="C"]').waitFor()
  }
  assert.deepEqual(problems, [])
  const plain = await browser.newPage({ javaScriptEnabled: false })
  await plain.goto(origin)
  await plain.locator('[data-film]').click()
  await plain.waitForURL(origin + '/watch')
  assert.equal(await plain.locator('video[controls]').count(), 1)
  await plain.locator('#transcript summary').click()
  assert.equal(await plain.locator('#transcript[open] h3').count(), 11)
  assert.equal(await plain.locator('[data-section]').first().getAttribute('href'), file + '#t=0')
  await plain.close()
  if (!originOverride && engine !== 'webkit') {
    // A navigation in Firefox can abort the next range *before* pagehide.
    // Hold the first prefetch, pause, then require a clean streaming resume.
    const probe = await browser.newPage()
    probe.setDefaultTimeout(65000)
    const native = []
    probe.on('request', (req) => {
      if (req.url().endsWith(file)) native.push(req.url())
    })
    await probe.goto(origin + '/watch')
    await probe.evaluate((asset) => {
      const original = window.fetch
      const reads = (window.__streamCheck = { count: 0, cancelled: false })
      window.fetch = (url, options) => {
        if (!String(url).endsWith(asset) || ++reads.count !== 2) return original(url, options)
        return new Promise((_, reject) => {
          options.signal.addEventListener(
            'abort',
            () => {
              reads.cancelled = true
              reject(new TypeError('Cancelled on navigation'))
            },
            { once: true },
          )
        })
      }
    }, stream.name)
    await probe.locator('.start-film').click()
    await probe.waitForFunction(() => {
      const v = document.querySelector('video')
      if (window.__streamCheck.count !== 2 || v.paused || v.seeking) return false
      v.pause()
      return true
    })
    await probe.waitForFunction(() => window.__streamCheck.cancelled)
    assert.equal(await probe.evaluate(() => window.__streamCheck.count), 2)
    await probe.locator('video').evaluate((v) => v.play())
    await probe.waitForFunction((t) => {
      const v = document.querySelector('video')
      return !v.paused && !v.seeking && v.currentTime > t && v.currentSrc.startsWith('blob:')
    }, stream.segments[1][0] + 0.25)
    await probe.close()
    assert.deepEqual(native, [])
    console.log('Cancelled a paused prefetch and resumed on the smaller stream.')
  }
  console.log(
    'Passed direct chapters, transcript, shared time, restored legacy routes and no-script fallback.',
  )
} finally {
  await browser.close()
  server?.close()
}
