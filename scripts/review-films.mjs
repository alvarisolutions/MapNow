// Browser regression and media smoke tests. No sign-in, network writes or enquiry submissions.
import { chromium, firefox, webkit } from 'playwright'
import { readFile, mkdir, stat } from 'node:fs/promises'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import express from 'express'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const data = JSON.parse(await readFile('apps/site/films.json', 'utf8'))
const stream = JSON.parse(await readFile('apps/site/tour-stream.json', 'utf8'))
const config = JSON.parse(await readFile('vercel.json', 'utf8'))
const offline = process.argv.includes('--offline')
const engine = process.env.MAPNOW_ENGINE || 'chromium'
const target = process.env.MAPNOW_PUBLIC_ORIGIN
const app = express()
const dir = process.env.MAPNOW_PUBLIC_DIR || 'dist-site'
let interruptTour = false
let interruptSection = ''
const stalled = new Set()
app.use((req, res, next) => {
  if (interruptSection && req.path === '/tour/' + stream.name) {
    const match = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range || '')
    if (match) {
      const partial = interruptSection === 'partial'
      interruptSection = ''
      stalled.add(res)
      res.once('close', () => stalled.delete(res))
      if (partial) {
        res.writeHead(206, {
          'Content-Type': 'video/mp4',
          'Content-Range': 'bytes ' + match[1] + '-' + match[2] + '/' + stream.bytes,
          'Content-Length': Number(match[2]) - Number(match[1]) + 1,
        })
        // A corrupt prefix must be discarded before retrying this section.
        res.write(Buffer.alloc(2048, 0xff))
      }
      return
    }
  }
  if (interruptTour && req.path === '/tour/' + data.stem + '.mp4') {
    stalled.add(res)
    res.once('close', () => stalled.delete(res))
    return
  }
  const policy = config.headers.find((h) => h.source.startsWith('/films('))
  if (req.path === '/films' || req.path === '/films.html')
    for (const h of policy.headers)
      res.setHeader(h.key, h.value.replace('; upgrade-insecure-requests', ''))
  next()
})
app.use(express.static(dir, { extensions: ['html'] }))
const server = target || offline ? null : app.listen(0, '127.0.0.1')
if (server) await once(server, 'listening')
const url = offline
  ? pathToFileURL(resolve('output/films/index.html')).href
  : (target || 'http://127.0.0.1:' + server.address().port) + '/films'
const prefix =
  (process.env.MAPNOW_REVIEW_DIR || 'tmp/films/browser') +
  '/' +
  (offline ? 'offline' : target ? 'production' : 'site') +
  '/' +
  engine
await mkdir(prefix, { recursive: true })
const browser = await { chromium, firefox, webkit }[engine].launch({
  executablePath: process.env.MAPNOW_BROWSER || undefined,
  timeout: 180000,
})
const errors = []
const requested = new WeakMap()
let status = ''
async function create(scripting = true) {
  const page = await browser.newPage({
    javaScriptEnabled: scripting,
    acceptDownloads: true,
    viewport: { width: 1440, height: 972 },
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(26000)
  const reads = []
  requested.set(page, reads)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (req) => {
    const u = new URL(req.url())
    if (u.pathname.endsWith('/tour/' + stream.name)) reads.push(req.headers().range ?? 'none')
    if (u.origin !== new URL(url).origin || req.method() !== 'GET')
      errors.push('Unrelated request ' + u.origin)
  })
  page.on('console', (m) => {
    if (
      m.type() === 'error' &&
      /content.security.policy|securitypolicy|stylesheet|script load|not allowed to load/i.test(m.text())
    )
      errors.push(m.text().slice(0, 180))
  })
  return page
}
async function view(page, w) {
  await page.setViewportSize({ width: w, height: w < 740 ? 860 : 960 })
  await page.evaluate(() => document.fonts.ready)
  const fits = await page.evaluate(() => {
    const d = document.documentElement
    return (
      d.scrollWidth <= window.innerWidth &&
      Array.from(document.querySelectorAll('.jump,.number,.time,.topic,.now h2,.top')).every(
        (n) => n.scrollWidth <= n.clientWidth + 1,
      )
    )
  })
  assert(fits, 'Layout overflow at ' + w)
  // WebKit's Windows screenshot helper injects a stylesheet even with caret:initial.
  // Keep the real CSP active and exercise every viewport without injecting CSS on that port.
  if (engine !== 'webkit' && [375, 768, 1280, 1440].includes(w))
    await page.screenshot({ caret: 'initial', path: prefix + '/player-' + w + '.png', fullPage: true })
}
async function watch(page, sec, slug) {
  const started = Date.now()
  await page.waitForFunction(
    ({ sec, slug }) => {
      const v = document.querySelector('video')
      if (v.error) throw Error(v.error.message || 'Media error ' + v.error.code)
      if (
        v.readyState >= 2 &&
        !v.paused &&
        !v.seeking &&
        v.currentTime >= sec + 0.32 &&
        v.currentTime < sec + 12 &&
        document.querySelector('.jump[aria-current]')?.dataset.slug === slug
      ) {
        v.pause()
        return true
      }
      return false
    },
    { sec, slug },
    { timeout: 55000 },
  )
  assert.equal(
    await page.locator('#current').innerText(),
    data.chapters.find((c) => c.slug === slug).label,
  )
  assert.equal(
    await page.locator('.save-clip').getAttribute('href'),
    './tour/' + data.chapters.find((c) => c.slug === slug).file + '.mp4',
  )
  await page.locator('.buffering').waitFor({ state: 'hidden' })
  if (target) console.log('Time to 0.32s playback', slug, Date.now() - started, 'ms')
}
// Simulate losing one request, both before headers and after a few bytes.
// Either case should still decode audio and video from the selected chapter.
async function checkSectionRetry(mode, chapter) {
  const page = await create()
  try {
    await page.goto(url + '#' + chapter.slug, { waitUntil: 'domcontentloaded' })
    interruptSection = mode
    await page.locator('.start').click()
    await watch(page, chapter.start, chapter.slug)
    assert.equal(interruptSection, '')
    const reads = requested.get(page)
    assert.match(reads[0], /^bytes=\d+-\d+$/)
    assert.equal(reads[1], reads[0])
    assert.equal(reads.filter((r) => r === reads[0]).length, 2)
    assert(!reads.includes('none'))
    assert(await page.locator('video').evaluate((v) => v.currentSrc.startsWith('blob:') && !v.error))
    if (engine === 'chromium') {
      assert(await page.locator('video').evaluate((v) => v.webkitAudioDecodedByteCount > 0))
    }
    console.log('Recovered', mode, 'request on', chapter.slug, 'with a single bounded retry.')
  } finally {
    interruptSection = ''
    await page.close()
    for (const res of stalled) res.destroy()
    stalled.clear()
  }
}
// A native decoder can finish the old play after a chapter click. Reproduce both
// clock readings seen on Windows WebKit, then verify real playback and a user pause.
async function checkNativeReplay() {
  const page = await create()
  try {
    await page.addInitScript(() => Object.defineProperty(window, 'MediaSource', { value: undefined }))
    await page.goto(url + '#review', { waitUntil: 'domcontentloaded' })
    const last = data.chapters.at(-1)
    for (const clock of ['ended', 'reset']) {
      await page.locator(clock === 'ended' ? '.start' : '[data-slug="review"]').click()
      await page.waitForFunction((t) => {
        const v = document.querySelector('video')
        return !v.seeking && !v.paused && v.currentTime > t + 0.2
      }, last.start)
      const reloads = await page.locator('video').evaluate((v, state) => {
        let loads = 0
        const load = v.load.bind(v)
        v.load = () => {
          loads++
          load()
        }
        // Override the one clock reading during the click. Leave subsequent
        // downloads, decoding, audio and navigation to the browser.
        const field = state === 'ended' ? 'ended' : 'currentTime'
        Object.defineProperty(v, field, { configurable: true, value: state === 'ended' ? true : 0 })
        document.querySelector('[data-slug="survey"]').click()
        delete v[field]
        delete v.load
        return loads
      }, clock)
      assert.equal(reloads, 1)
      await watch(page, data.chapters[3].start, 'survey')
      const paused = await page.locator('video').evaluate(async (v) => {
        v.dispatchEvent(new Event('ended'))
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
        return v.paused && !v.error && v.webkitAudioDecodedByteCount > 0
      })
      assert(paused, 'A late end event must respect a manual pause')
      assert.equal(await page.locator('.jump[aria-current]').getAttribute('data-slug'), 'survey')
      assert.equal(await page.locator('.notice').textContent(), '')
    }
    console.log('Both native end states, nonzero chapter replay and manual pause passed.')
  } finally {
    await page.close()
  }
}
// A stalled request must not discard the requested chapter. Hold only the local
// master in a fresh context. A manual retry or a fresh request can still load.
async function checkRecovery(mode, chapter) {
  const page = await create()
  await page.setViewportSize({ width: mode === 'auto' ? 320 : 1250, height: 830 })
  interruptTour = true
  try {
    await page.goto(url + '#' + chapter.slug, { waitUntil: 'domcontentloaded' })
    await page.locator('.start').click()
    await page.locator('.buffering').waitFor()
    assert(stalled.size > 0)
    const short = page.locator('.short-film')
    assert.equal(
      await short.evaluate((link) => link.href),
      new URL('./tour/' + chapter.file + '.mp4', url).href,
    )
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.screenshot({ path: prefix + '/resume-' + mode + '.png', caret: 'initial' })
    interruptTour = false
    if (mode === 'clip') {
      const [tab] = await Promise.all([page.waitForEvent('popup'), short.click()])
      await tab.waitForURL(new URL('./tour/' + chapter.file + '.mp4', url).href)
      await tab.locator('video').waitFor()
      assert(await page.locator('video').evaluate((v) => v.paused))
      await tab.close()
    } else {
      if (mode === 'manual') await page.locator('.retry').press('Enter')
      await watch(page, chapter.start, chapter.slug)
      if (mode === 'auto') {
        const ranges = requested.get(page)
        assert.equal(ranges.filter((r) => r === ranges[0]).length, 3)
        assert(await page.locator('video').evaluate((v) => v.currentSrc.startsWith('blob:')))
      }
      assert(await page.locator('video').evaluate((v) => !v.muted && v.webkitAudioDecodedByteCount > 0))
    }
    assert.equal(await page.locator('#current').innerText(), chapter.label)
  } finally {
    interruptTour = false
    await page.close()
    for (const res of stalled) res.destroy()
    stalled.clear()
  }
}
try {
  const page = await create()
  const response = await page.goto(url, { waitUntil: 'domcontentloaded' })
  if (!offline) {
    assert.equal(response.status(), 200)
    assert.match(response.headers()['x-robots-tag'] || '', /noindex, nofollow/)
    const policy = response.headers()['content-security-policy'] || ''
    assert.match(policy, /connect-src 'self';/)
    assert.match(policy, /media-src 'self' blob:;/)
    assert.doesNotMatch(policy, /unsafe-inline|supabase\.co/)
  }
  await page.waitForFunction(
    () =>
      document.querySelector('video').readyState >= 1 || Boolean(document.querySelector('video').error),
  )
  assert.equal(await page.locator('.jump').count(), 7)
  assert.equal(await page.locator('.words h3').count(), 7)
  assert.equal(
    (await page.locator('#access').innerText()).trim(),
    data.spoken ? 'English narration and captions' : 'Silent with on-screen captions',
  )
  assert.equal(await page.locator('.jump[aria-current]').count(), 1)
  assert.equal(
    await page.locator('.primary').first().getAttribute('href'),
    'https://mapnow-five.vercel.app/#demo',
  )
  const assets = page.locator('.failure a, .save a, a.single')
  assert.equal(await assets.count(), 12)
  assert.equal(await page.locator('a[download]').count(), offline ? 0 : 12)
  if (offline) {
    assert.equal(await page.locator('.save-clip').innerText(), 'Open this clip')
    assert(
      await assets.evaluateAll((links) =>
        links.every((a) => a.target === '_blank' && a.relList.contains('noopener')),
      ),
    )
  }
  for (const n of await assets.evaluateAll((xs) => xs.map((x) => x.getAttribute('href')))) {
    assert.match(n, /^\.\/tour\/MapNow-[A-Za-z0-9-]+\.(mp4|txt|pdf)$/)
    const folder = offline ? 'output/films' : dir
    assert.ok((await stat(resolve(folder, n))).size > 1200)
  }
  await page.keyboard.press('Tab')
  // Playwright's WebKit port defaults to tabbing through form controls only.
  // Verify its first control and then exercise the skip link with Enter.
  if (
    engine === 'webkit' &&
    !(await page.locator('.skip').evaluate((n) => n === document.activeElement))
  ) {
    assert(
      await page
        .locator('.start, .share')
        .evaluateAll((items) => items.includes(document.activeElement)),
    )
    await page.locator('.skip').focus()
  }
  assert(await page.locator('.skip').evaluate((n) => n === document.activeElement))
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.activeElement?.id === 'watch')
  await page.evaluate(() => {
    document.activeElement.blur()
    window.scrollTo(0, 0)
  })
  const capable = await page.locator('video').evaluate((v) => !v.error)
  if (!capable) {
    assert(engine !== 'chromium', 'Chromium release checks require MP4 support')
    assert(await page.locator('.failure').isVisible())
    status = 'MP4 unsupported by test engine. Verified fallback, links, layout and text.'
  }
  for (const width of [320, 375, 415, 640, 768, 895, 942, 1024, 1280, 1440]) await view(page, width)
  await page.locator('.words summary').press('Enter')
  assert(await page.locator('.writing').isVisible())
  await page.locator('.words summary').press('Space')
  if (capable) {
    assert(await page.locator('.start').isVisible())
    const bounded = await page.locator('video').evaluate((v) => v.currentSrc.startsWith('blob:'))
    if (offline) assert(!bounded)
    else if (engine !== 'webkit') assert(bounded, 'Expected the chapter reader')
    if (bounded) assert.equal(requested.get(page).length, 0, 'Do not request footage before play')
    await page.locator('.start').press('Enter')
    await watch(page, 0, 'overview')
    if (offline && engine === 'chromium') {
      const [clip] = await Promise.all([
        page.waitForEvent('popup'),
        page.getByRole('link', { name: 'Open this clip, Overview' }).click(),
      ])
      await clip.waitForURL(new URL('./tour/' + data.chapters[0].file + '.mp4', url).href)
      await clip.locator('video').waitFor()
      await clip.close()
      assert.equal(await page.locator('#current').innerText(), data.chapters[0].label)
    }
    const media = await page.locator('video').evaluate((v) => ({
      controls: v.controls,
      muted: v.muted,
      volume: v.volume,
      src: v.currentSrc,
      decoded: v.webkitAudioDecodedByteCount,
      tracks: v.audioTracks?.length,
      videoTracks: v.videoTracks?.length,
      hasAudio: v.mozHasAudio,
      width: v.videoWidth,
      height: v.videoHeight,
      duration: v.duration,
      w: v.clientWidth,
      h: v.clientHeight,
      fit: getComputedStyle(v).objectFit,
    }))
    assert(media.controls)
    assert.equal(media.fit, 'fill')
    assert(Math.abs(media.h - (media.w * 9) / 16) <= 1, 'The tour needs a 16:9 frame')
    assert.equal(media.muted, false)
    assert(media.volume > 0)
    if (typeof media.decoded === 'number' && engine === 'chromium')
      assert.equal(media.decoded > 0, data.spoken, 'Unexpected decoded sound in Chromium')
    if (typeof media.hasAudio === 'boolean') assert.equal(media.hasAudio, data.spoken)
    // Windows Playwright WebKit exposes empty lists even for the playing video.
    // In that port check the actual media URL and movie header, without claiming
    // that the port reported a decoded sound track.
    if (
      engine === 'webkit' &&
      process.platform === 'win32' &&
      media.videoTracks === 0 &&
      media.tracks === 0
    ) {
      const clip = './tour/' + data.stem + '.mp4'
      if (bounded) assert(media.src.startsWith('blob:'))
      else assert.equal(media.src, new URL(clip, url).href)
      const file = await readFile(resolve(offline ? 'output/films' : dir, clip))
      const end = 1024 * 1024
      let bytes = file.subarray(0, end)
      if (!offline) {
        const request = await page.request.get(new URL(clip, url).href, {
          headers: { Range: 'bytes=0-' + (end - 1) },
        })
        assert.equal(request.status(), 206)
        const header = await request.body()
        assert(header.equals(bytes), 'Playback header differs from staged movie')
        bytes = header
      }
      const pos = bytes.indexOf('moov') - 4
      assert(pos >= 0 && pos < bytes.indexOf('mdat'))
      const box = bytes.subarray(pos, pos + bytes.readUInt32BE(pos))
      assert(box.includes('vide') && box.includes('avc1'))
      assert.equal(box.includes('soun'), data.spoken)
      assert.equal(box.includes('mp4a'), data.spoken)
      console.log('WebKit track lists unavailable. Verified movie header only for sound.')
    } else if (typeof media.tracks === 'number') assert.equal(media.tracks, data.spoken ? 1 : 0)
    console.log('Playback', {
      spoken: data.spoken,
      decodedBytes: media.decoded,
      tracks: media.tracks,
      audio: media.hasAudio,
    })
    assert(Math.abs(media.duration - data.frames / data.fps) < 0.15)
    // Windows WebKit can return the presentation dimensions while the page is scaled.
    // Check that ratio and require the complete resolution on the same stream below.
    if (engine === 'webkit' && media.width !== 1920) {
      assert(
        Math.abs(media.width - media.w) <= 1 && Math.abs(media.height - media.h) <= 1,
        JSON.stringify(media),
      )
    } else assert.deepEqual([media.width, media.height], [1920, 1080])
    for (const [index, c] of data.chapters.entries()) {
      if (!index) continue
      if (index === 3 || index === 5) {
        const size = index === 3 ? { width: 375, height: 860 } : { width: 1280, height: 900 }
        await page.setViewportSize(size)
        // Check the resized picture after paint, before requesting another native frame.
        const box = await page.locator('video').evaluate(async (v) => {
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
          return [v.clientWidth, v.clientHeight]
        })
        assert(box[0] > 0 && box[0] <= size.width && Math.abs(box[1] - (box[0] * 9) / 16) <= 1)
      }
      await page.locator('[data-slug="' + c.slug + '"]').press('Enter')
      await watch(page, c.start, c.slug)
      if (engine !== 'webkit')
        await page
          .locator('video')
          .screenshot({ caret: 'initial', path: prefix + '/start-' + c.slug + '.png' })
    }
    await page.locator('.words summary').click()
    await page.locator('[data-cue="report"]').click()
    await watch(page, data.chapters[5].start, 'report')
    // WebKit can report the final frame before the pause and ended events arrive.
    // Exercise an immediate click as well as a replay after the actual announcement.
    for (const afterNotice of [false, true]) {
      await page.locator('video').evaluate((v) => {
        v.currentTime = v.duration - 0.6
        return v.play()
      })
      await page.waitForFunction(() => document.querySelector('video').ended)
      if (afterNotice) await page.locator('.notice').filter({ hasText: 'End of the tour' }).waitFor()
      await page.locator('[data-slug="overview"]').click()
      await watch(page, 0, 'overview')
      assert.equal(await page.locator('.notice').textContent(), '', 'Stale end notice on replay')
    }
    const deep = await create()
    await deep.goto(url + '#survey', { waitUntil: 'domcontentloaded' })
    await deep.waitForSelector('.jump[data-slug="survey"][aria-current]')
    assert.equal(await deep.locator('.jump[aria-current]').count(), 1)
    assert(await deep.locator('video').evaluate((v) => v.paused && v.poster.endsWith('/survey.webp')))
    await deep.locator('.start').click()
    await watch(deep, data.chapters[3].start, 'survey')
    // Exercise copy failure without changing anyone's clipboard.
    await deep.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }),
    )
    await deep.locator('.share').click()
    assert.equal(
      await deep.locator('.copy-url').inputValue(),
      'https://mapnow-five.vercel.app/films#survey',
    )
    if (bounded) {
      for (const current of [page, deep]) {
        assert(await current.locator('video').evaluate((v) => v.currentSrc.startsWith('blob:')))
        const reads = requested.get(current)
        assert(reads.length > 0)
        for (const value of reads) {
          const match = /^bytes=(\d+)-(\d+)$/.exec(value)
          assert(match, 'Unexpected open-ended media request')
          const first = Number(match[1])
          const last = Number(match[2])
          assert(last >= first && last - first < 2200000, 'Oversized range')
          assert(stream.segments.some(([, start]) => start === first))
          assert(stream.segments.some(([, end]) => end === last + 1))
        }
      }
      const survey = stream.segments.findIndex(([t]) => t === data.chapters[3].start)
      const [from, , after] = stream.segments.slice(survey - 1, survey + 2)
      assert.equal(requested.get(deep)[0], 'bytes=' + from[1] + '-' + (after[1] - 1))
      console.log(
        'Bounded chapter requests',
        requested.get(page).length,
        'direct',
        requested.get(deep).length,
      )
    }
    await deep.close()
    if (engine === 'webkit') {
      // Retain the production stylesheet for this check. With no styles,
      // Windows WebKit letterboxes file URLs in its default 2:1 media box.
      await page.setViewportSize({ width: 1920, height: 1150 })
      await page.evaluate(async () => {
        const v = document.createElement('video')
        v.muted = true
        v.width = 1920
        v.height = 1080
        v.src = document.querySelector('.failure a').href
        document.body.replaceChildren(v)
        await v.play()
      })
      await page.waitForFunction(() => document.querySelector('video').currentTime > 0.55)
      assert.deepEqual(
        await page.locator('video').evaluate((v) => {
          v.pause()
          return [v.videoWidth, v.videoHeight, v.clientWidth, v.clientHeight]
        }),
        [1920, 1080, 1920, 1080],
      )
    }
    if (server && bounded) {
      await checkSectionRetry('headers', data.chapters[3])
      await checkSectionRetry('partial', data.chapters[4])
    }
    status = 'Played all seven chapters, next/previous jumps, transcript seek, restart and direct link.'
  }
  await page.close()
  const plain = await create(false)
  await plain.goto(url, { waitUntil: 'domcontentloaded' })
  assert.equal(await plain.locator('.single').count(), 7)
  assert((await plain.locator('video[controls]').count()) === 1)
  await plain.locator('summary').click()
  assert(await plain.locator('.writing').isVisible())
  await plain.close()
  if (server && engine === 'chromium') {
    await checkNativeReplay()
    await checkRecovery('auto', data.chapters[3])
    await checkRecovery('manual', data.chapters[5])
    await checkRecovery('clip', data.chapters[4])
    console.log('Interrupted video, chapter resume, keyboard retry and separate clip passed.')
  }
  assert.deepEqual(errors, [])
  console.log(
    engine,
    offline ? 'offline' : target ? 'live' : 'staged',
    status,
    'Keyboard, no-script fallback and 320–1440 px passed.',
  )
} finally {
  await browser.close()
  if (server) server.close()
}
