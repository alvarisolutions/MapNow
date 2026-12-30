// QA the isolated static build. All enquiries in this script are intercepted.
import express from 'express'
import { once } from 'node:events'
import { chromium, firefox, webkit } from 'playwright'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const target = process.env.MAPNOW_PUBLIC_ORIGIN
const app = express()
app.use(express.static(process.env.MAPNOW_PUBLIC_DIR || 'dist-site', { extensions: ['html'] }))
const server = target ? null : app.listen(0, '127.0.0.1')
if (server) await once(server, 'listening')
const folder = process.env.MAPNOW_REVIEW_DIR || 'tmp/site-review'
await mkdir(folder, { recursive: true })
const origin = target || 'http://127.0.0.1:' + server.address().port
const engine = process.env.MAPNOW_ENGINE || 'chromium'
assert.ok(['chromium', 'firefox', 'webkit'].includes(engine), 'Choose chromium, firefox or webkit')
const browser = await { chromium, firefox, webkit }[engine].launch({
  executablePath: process.env.MAPNOW_BROWSER || undefined,
  timeout: 260000,
})
try {
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  const page = await context.newPage()
  console.log('Engine', engine, browser.version())
  page.setDefaultTimeout(180000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push([res.url(), res.status()])
  })
  await page.route('**/api/enquiries', (r) => r.fulfill({ json: { received: true } }))
  await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 120000 })
  await page.evaluate(async () => {
    await document.fonts.ready
    await document.querySelector('.product-view img').decode()
  })
  for (const width of [
    1440, 390, 1280, 1151, 1141, 1024, 971, 970, 881, 796, 768, 536, 486, 461, 460, 360, 320,
  ]) {
    await page.setViewportSize({ width, height: width < 800 ? 840 : 900 })
    console.log(
      width,
      await page.evaluate(() => [
        document.documentElement.scrollWidth,
        Math.floor(
          document.querySelector('h1').getBoundingClientRect().height /
            parseFloat(getComputedStyle(document.querySelector('h1')).lineHeight) +
            0.5,
        ),
        document.querySelector('h1').getBoundingClientRect().width,
      ]),
    )
    if ([1440, 390, 1024, 971, 320].includes(width))
      await page.screenshot({ path: folder + '/' + width + '.png' })
    if (width === 1440) await page.screenshot({ path: folder + '/page.png', fullPage: true })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    const sizes = await page.locator('.intro [data-film]').evaluateAll((links) =>
      links.map((link) => {
        const rect = link.getBoundingClientRect()
        return {
          top: rect.top,
          height: rect.height,
          oneLine: rect.height < 61,
          fits: link.scrollWidth <= link.clientWidth,
        }
      }),
    )
    assert.equal(sizes.length, 2)
    assert.ok(
      sizes.every((entry) => entry.oneLine && entry.fits),
      'Keep both film choices legible at ' + width,
    )
    assert.equal(sizes[0].top === sizes[1].top, width > 460, 'Film choice layout at ' + width)
    const cramped = await page.locator('header a:visible').evaluateAll((links) =>
      links.some((a, i) => {
        const box = a.getBoundingClientRect()
        const text = document.createRange()
        text.selectNodeContents(a.firstChild.nodeType === 3 ? a.firstChild : a.lastChild)
        return (
          text.getClientRects().length > 1 ||
          links.slice(i + 1).some((next) => next.getBoundingClientRect().left < box.right - 1)
        )
      }),
    )
    assert.equal(cramped, false, 'Keep the header readable at ' + width)
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  assert.equal(await page.locator('video,.map-demo,.figures').count(), 0)
  await page.locator('nav a[href="#specialists"]').click()
  await page.waitForURL(origin + '/#specialists')
  await page.locator('#specialists').screenshot({ path: folder + '/specialists.png' })
  await page.goto(origin + '/#survey-gap')
  await page.waitForURL(origin + '/practice#survey-gap')
  await page.locator('[data-design="C"]').waitFor()
  assert.match(await page.locator('#scenario').textContent(), /ecologist/i)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.locator('[data-design="C"]').waitFor()
  // On WebKit a refresh can still restore the fragment scroll position while
  // the first off-screen click is being positioned. Check C immediately, then
  // let the page finish laying out before testing the same link a second time.
  await page.waitForLoadState('load')
  await page.evaluate(async () => {
    await document.fonts.ready
    await document.querySelector('.field img').decode()
  })
  // Check the actual dot (not the text box) against the plotted centre in metres.
  const mapWidths = [
    320, 321, 330, 340, 350, 355, 356, 358, 360, 365, 369, 374, 375, 380, 390, 400, 414, 420, 440, 460,
    480, 485, 486, 490, 500, 512, 520, 544, 560, 576, 600, 629, 640, 675, 680, 681, 720, 768, 795, 796,
    880, 881, 944, 970, 971, 1024, 1100, 1140, 1141, 1280, 1440, 1920,
  ]
  let smallestStreet = Infinity
  let tightestGap = Infinity
  for (const width of mapWidths) {
    await page.setViewportSize({ width, height: 900 })
    for (const [design, east] of [
      ['A', 264.375],
      ['B', 279.375],
      ['C', 380.5],
    ]) {
      const result = await page.evaluate((design) => {
        document.querySelector('[data-rev="' + design + '"]').click()
        const box = (sel) => document.querySelector(sel).getBoundingClientRect()
        const field = box('.field')
        // Firefox includes the 2.2 m stroke in the client rectangle. Measure
        // the projected path itself, including its live design transform.
        const outline = document.querySelector('.outline rect')
        const path = outline.getBBox()
        const matrix = outline.getScreenCTM()
        const nw = new DOMPoint(path.x, path.y).matrixTransform(matrix)
        const se = new DOMPoint(path.x + path.width, path.y + path.height).matrixTransform(matrix)
        const road = document.querySelector('.street-names text')
        const vertical = box('.street-names text:last-child')
        const compass = box('.compass')
        const label = box('.data-pin')
        const dot = getComputedStyle(document.querySelector('.data-pin'), '::after')
        const obstructed = (a, b) =>
          a.top < b.bottom && a.bottom > b.top && a.left < b.right && a.right > b.left
        return {
          west: ((nw.x - field.left) * 480) / field.width,
          east: ((se.x - field.left) * 480) / field.width,
          north: ((nw.y - field.top) * 320) / field.height,
          south: ((se.y - field.top) * 320) / field.height,
          x: ((label.left + parseFloat(dot.left) - field.left) * 480) / field.width,
          y: ((label.top + parseFloat(dot.top) - field.top) * 320) / field.height,
          street: (parseFloat(getComputedStyle(road).fontSize) * field.width) / 480,
          gap: box('.map-key').top - road.getBoundingClientRect().bottom,
          clear:
            !obstructed(label, box('.geo-label')) &&
            !obstructed(label, compass) &&
            !obstructed(vertical, compass) &&
            !obstructed(label, vertical) &&
            box('.map-key').right <= field.right &&
            label.right <= field.right,
        }
      }, design)
      const name = design + ' at ' + width + 'px ' + JSON.stringify(result)
      assert.ok(Math.abs(result.x - east) < 1 && Math.abs(result.y - 190) < 1, name)
      const west = { A: 90, B: 120, C: 150 }[design]
      assert.ok(Math.abs(result.west - west) < 0.1 && Math.abs(result.east - west - 240) < 0.1, name)
      assert.ok(Math.abs(result.north - 140) < 0.1 && Math.abs(result.south - 240) < 0.1, name)
      assert.ok(result.street >= 10 && result.gap >= 1 && result.clear, name)
      smallestStreet = Math.min(smallestStreet, result.street)
      tightestGap = Math.min(tightestGap, result.gap)
    }
  }
  console.log(
    'Verified A/B/C across',
    mapWidths.length,
    'widths. Minimum street size and key gap in px',
    smallestStreet.toFixed(2),
    tightestGap.toFixed(2),
  )
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.locator('[data-rev="A"]').click()
  await page.locator('[data-design="A"]').waitFor()
  await page.locator('#specialists a[href="#survey-gap"]').click()
  await page.locator('[data-design="C"]').waitFor()
  await page.locator('#workflow a[href="#example"]').click()
  await page.locator('[data-design="B"]').waitFor()
  await page.goBack()
  await page.locator('[data-design="C"]').waitFor()
  await page.locator('#workflow a[href="#maps"]').click()
  await page.waitForURL(origin + '/practice#maps')
  assert.equal(await page.locator('.chooser button').count(), 5)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('#workflow').screenshot({ path: folder + '/exercise-mobile.png' })
  await page.getByRole('button', { name: 'Open menu' }).press('Enter')
  assert.ok(
    await page
      .locator('#navigation a')
      .first()
      .evaluate((a) => document.activeElement === a),
  )
  await page.keyboard.press('Escape')
  assert.ok(await page.locator('.nav-toggle').evaluate((e) => document.activeElement === e))
  await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('navigation').getByText('Training').click()
  await page.getByRole('button', { name: 'Revision A' }).click()
  assert.equal(await page.locator('#pin-number').textContent(), '1.05 ha')
  await page.getByRole('button', { name: 'Revision C' }).click()
  assert.equal(await page.locator('#pin-number').textContent(), '0.19 ha')
  assert.match(await page.locator('#scenario-text').textContent(), /withheld/)
  await page.screenshot({ path: folder + '/revision-c.png' })
  await page.getByRole('button', { name: 'Next revision' }).click()
  assert.equal(await page.locator('#pin-number').textContent(), '1.05 ha')
  await page.goto(origin)
  await page.locator('#workflow').screenshot({ path: folder + '/problems-mobile.png' })
  await page.locator('#specialists').screenshot({ path: folder + '/specialists-mobile.png' })
  await page.locator('#questions summary').first().click()
  await page.locator('footer [data-privacy]').click()
  assert.equal(await page.locator('#privacy').isVisible(), true)
  await page.keyboard.press('Escape')
  if (await page.locator('#enquiry').count()) {
    await page.getByLabel('First name').fill('Test')
    await page.getByLabel('Organisation').fill('Fictional')
    await page.getByLabel('Work email').fill('qa@example.invalid')
    await page.locator('#enquiry button').click()
    await page.locator('form.done').waitFor()
  } else {
    assert.equal(await page.locator('#contact-options a').getAttribute('href'), '/watch')
  }
  if (process.argv.includes('--media')) {
    await page.goto(origin + '/#training')
    await page.waitForURL(origin + '/practice#training')
    for (const option of await page.locator('.chooser button').all()) {
      await option.click()
      await page.locator('#preview').evaluate((i) => i.decode())
    }
    const player = page.locator('video')
    console.log(
      'Browser support',
      await player.evaluate((v) => v.canPlayType('video/mp4;codecs="avc1.42E01E,mp4a.40.2"')),
    )
    await player.evaluate((v) => {
      v.muted = true
      v.textTracks[0].mode = 'showing'
    })
    for (const [index, sec] of [78, 19, 38, 98, 0, 78].entries()) {
      if (index === 0) await page.locator('#workflow a[data-play="78"]').click()
      else await page.locator('.chapters button[data-play="' + sec + '"]').click()
      await page.waitForFunction((s) => {
        const video = document.querySelector('video')
        if (video.error)
          throw Error('Video playback issue ' + video.error.code + ' ' + video.error.message)
        const track = video.textTracks[0]
        if (
          !video.paused &&
          !video.seeking &&
          video.readyState > 1 &&
          video.currentTime >= s + 0.7 &&
          video.currentTime < s + 12 &&
          track?.mode === 'showing' &&
          track.cues?.length === 28 &&
          track.activeCues?.length > 0
        ) {
          video.pause()
          return true
        }
        return false
      }, sec)
      const caption = await player.evaluate((v) => {
        const cue = v.textTracks[0].activeCues[0]
        return [cue.startTime, cue.text.length]
      })
      assert.ok(caption[0] >= sec && caption[0] < sec + 1 && caption[1] > 0, 'Opening caption at ' + sec)
      if (sec === 78) {
        const result = await player.evaluate((v) => [
          v.videoWidth,
          v.videoHeight,
          Math.round(v.duration),
          v.clientWidth,
          v.clientHeight,
        ])
        // Windows WebKit can report the rendered size. Verify the full frame separately.
        if (engine === 'webkit' && result[0] !== 1920) {
          assert.ok(Math.abs(result[0] - result[3]) <= 1)
          assert.ok(Math.abs(result[1] - result[4]) <= 1)
        } else assert.deepEqual(result.slice(0, 2), [1920, 1080])
        assert.equal(result[2], 139)
        await page.screenshot({ path: folder + '/training.png' })
      }
    }
    if (engine === 'webkit') {
      await page.setViewportSize({ width: 2000, height: 1170 })
      // Only change this disposable page after completing the interaction checks.
      await page.evaluate(() => {
        const test = document.createElement('video')
        test.muted = true
        test.width = 1920
        test.height = 1080
        test.src = '/walkthrough.mp4'
        document.body.replaceChildren(test)
        return test.play()
      })
      await page.waitForFunction(() => document.querySelector('video').currentTime >= 0.5)
      assert.deepEqual(
        await page.locator('video').evaluate((v) => {
          v.pause()
          return [v.videoWidth, v.videoHeight]
        }),
        [1920, 1080],
      )
    }
    for (const p of [
      '/MapNow-Overview.pdf',
      '/transcript.txt',
      '/example/Redwood-Road-B.pdf',
      '/walkthrough.webp',
      '/social.png',
    ]) {
      const result = await context.request.get(new URL(p, origin).toString())
      assert.ok(result.ok(), p)
      assert.ok((await result.body()).length > 500)
    }
    assert.deepEqual(errors, [])
  }
  console.log('Site interactions passed', errors)
} finally {
  await browser.close()
  server?.close()
}
