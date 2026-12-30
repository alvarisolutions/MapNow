// Check the staged public site without sending enquiries or Auth requests.
import express from 'express'
import { once } from 'node:events'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const stage = resolve(process.env.MAPNOW_STAGE || '.release/connected')
const config = JSON.parse(await readFile(stage + '/vercel.json', 'utf8'))
const app = express()
const output = 'tmp/access-review'
await mkdir(output, { recursive: true })
const source = await readFile('tmp/accessibility/node_modules/axe-core/axe.min.js', 'utf8')
app.use((_req, res, next) => {
  for (const h of config.headers[0].headers)
    res.setHeader(h.key, h.value.replace('; upgrade-insecure-requests', ''))
  next()
})
app.use(express.static(stage + '/public', { extensions: ['html'] }))
app.get('/sign-in', (_req, res) => res.sendFile('pilot.html', { root: stage + '/public' }))
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port
let browser
const faults = [],
  pending = []
try {
  browser = await chromium.launch({ timeout: 200000 })
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(90000)
  page.on('pageerror', (e) => faults.push(String(e).slice(0, 200)))
  await page.route('https://**/*', (r) => r.abort())
  const responses = [503, 429, 400, 201]
  await page.route('**/api/enquiries', (r) => {
    const status = responses.shift()
    return r.fulfill({ status, json: { received: status === 201 } })
  })
  const snap = async (name) => page.screenshot({ path: output + '/' + name + '.png' })
  const check = (value, label) => {
    if (!value) {
      faults.push(label)
      console.log(label)
    }
  }
  // The image under the compass and key varies. Both use white text, so a
  // completely white photograph gives their lowest possible contrast.
  const checkLabelColours = async (name) => {
    const ratios = await page.evaluate((privacy) => {
      const selectors = privacy
        ? [
            '#privacy-title',
            '#privacy p',
            ...(document.querySelector('#privacy a') ? ['#privacy a'] : []),
          ]
        : [
            '.intro > .kicker',
            'h1',
            'h1 em',
            '.geo-label',
            '.geo-label b',
            '.compass',
            '#pin-title',
            '#pin-number',
            '#pin-change',
            '.map-key span',
          ]
      const rgb = (css) => css.match(/[\d.]+/g).map(Number)
      function luminance(channels) {
        return channels.slice(0, 3).reduce((value, c, i) => {
          const s = c / 255
          const linear = s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
          return value + [0.2126, 0.7152, 0.0722][i] * linear
        }, 0)
      }
      return selectors.flatMap((selector) => {
        const elements = [...document.querySelectorAll(selector)]
        if (!elements.length) throw new Error('Missing contrast target ' + selector)
        return elements
          .filter((e) => e.getClientRects().length)
          .map((element) => {
            const ink = rgb(getComputedStyle(element).color)
            if (ink.length !== 3) throw new Error('Review text opacity on ' + selector)
            let fill
            for (let parent = element; parent; parent = parent.parentElement) {
              const style = getComputedStyle(parent)
              if (style.opacity !== '1' || style.backgroundImage !== 'none')
                throw new Error('Review colour layers on ' + selector)
              fill = rgb(style.backgroundColor)
              if (fill[3] !== 0) break
            }
            const [r, g, b, alpha = 1] = fill
            if (alpha < 1 && ink.some((n) => n !== 255))
              throw new Error('Review non-white text on translucent ' + selector)
            const paper = [r, g, b].map((n) => n * alpha + (1 - alpha) * 255)
            const [low, high] = [luminance(ink), luminance(paper)].sort((a, b) => a - b)
            return [selector, (high + 0.05) / (low + 0.05)]
          })
      })
    }, name === 'privacy')
    assert.ok(ratios.length, 'No visible label colours for ' + name)
    for (const [label, ratio] of ratios) check(ratio >= 4.5, name + ' contrast ' + label)
    await writeFile(output + '/' + name + '-colours.json', JSON.stringify(ratios, null, 2))
    console.log(name, 'minimum label contrast', Math.min(...ratios.map((r) => r[1])).toFixed(2))
  }
  // Prove the text contrast over the photo even if a crop placed bright
  // white pixels behind it. Measure the browser's rendered gradients without
  // glyphs and use each text run's individual line bounds.
  async function checkCover() {
    await page.evaluate(() => document.fonts.ready)
    const cover = page.locator('.landing .cover')
    const runs = await cover.evaluate((root) => {
      const box = root.getBoundingClientRect()
      const bg = getComputedStyle(root).backgroundImage
      if (!bg.includes('aerial.webp')) throw Error('Missing background photo')
      root.style.backgroundImage = bg.replace(/url\([^)]+\)/, 'linear-gradient(white, white)')
      const intro = root.querySelector('.intro')
      const result = []
      for (const selector of [
        '.kicker',
        'h1',
        'h1 span',
        'h1 em',
        '.lead',
        '.inspect',
        '.availability',
      ]) {
        const target = intro.querySelector(selector)
        const ink = getComputedStyle(target)
          .color.match(/[\d.]+/g)
          .map(Number)
        const rects = []
        for (const text of target.childNodes) {
          if (text.nodeType !== Node.TEXT_NODE || !text.textContent.trim()) continue
          const range = document.createRange()
          range.selectNodeContents(text)
          for (const r of range.getClientRects())
            rects.push([r.left - box.left, r.top - box.top, r.right - box.left, r.bottom - box.top])
        }
        if (!rects.length || ink.length !== 3) throw Error('Contrast target ' + selector)
        result.push({ selector, ink, rects })
      }
      intro.style.visibility = 'hidden'
      return result
    })
    const png = await cover.screenshot({ scale: 'css' })
    const ratios = await cover.evaluate(
      async (root, { runs, src }) => {
        root.style.removeProperty('background-image')
        root.querySelector('.intro').style.removeProperty('visibility')
        const img = new Image()
        img.src = src
        await img.decode()
        const c = document.createElement('canvas')
        c.width = img.width
        c.height = img.height
        const ctx = c.getContext('2d')
        ctx.drawImage(img, 0, 0)
        const { data } = ctx.getImageData(0, 0, c.width, c.height)
        const linear = Array.from({ length: 256 }, (_, i) =>
          i <= 10 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4,
        )
        const lum = (d, i = 0) =>
          0.2126 * linear[d[i]] + 0.7152 * linear[d[i + 1]] + 0.0722 * linear[d[i + 2]]
        return runs.map(({ selector, ink, rects }) => {
          let worst = 0
          for (const [l, t, r, b] of rects) {
            for (let y = Math.floor(t); y < Math.ceil(b); y++)
              for (let x = Math.floor(l); x < Math.ceil(r); x++) {
                worst = Math.max(worst, lum(data, (y * c.width + x) * 4))
              }
          }
          return [selector, (lum(ink) + 0.05) / (worst + 0.05)]
        })
      },
      { runs, src: 'data:image/png;base64,' + png.toString('base64') },
    )
    for (const [label, ratio] of ratios)
      check(
        ratio >= 4.5,
        'Cover contrast ' + page.viewportSize().width + ' ' + label + ' ' + ratio.toFixed(2),
      )
    await writeFile(output + '/cover-' + page.viewportSize().width + '.json', JSON.stringify(ratios))
    console.log(
      'Cover',
      page.viewportSize().width,
      'on white',
      Math.min(...ratios.map((r) => r[1])).toFixed(2),
    )
  }
  const scan = async (name) => {
    await page.evaluate(() => document.fonts.ready)
    if (!(await page.evaluate(() => Boolean(window.axe)))) await page.evaluate(source)
    if (['practice', 'privacy'].includes(name)) await checkLabelColours(name)
    const r = await page.evaluate(async () => {
      const data = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
        resultTypes: ['violations', 'incomplete'],
      })
      const simple = (items) =>
        items.map((t) => ({
          id: t.id,
          nodes: t.nodes.map((n) => [n.target, n.failureSummary?.slice(0, 360)]),
        }))
      return {
        checked: data.passes.length,
        violations: simple(data.violations),
        incomplete: simple(data.incomplete),
      }
    })
    await writeFile(output + '/' + name + '.json', JSON.stringify(r, null, 2))
    if (r.violations.length) faults.push({ name, violations: r.violations })
    if (r.incomplete.length) pending.push([name, r.incomplete.map((i) => i.id)])
    console.log(
      name,
      r.checked,
      'rules passed',
      r.violations.map((v) => v.id),
    )
  }
  const active = (selector) => page.evaluate((s) => document.activeElement.matches(s), selector)
  const hit = (key) => page.keyboard.press(key)
  const plain = await browser.newPage({ javaScriptEnabled: false })
  await plain.goto(origin)
  assert.ok(await plain.locator('#enquiry-fallback a').isVisible())
  assert.equal(await plain.locator('#enquiry-fallback a').getAttribute('href'), '/watch')
  assert.ok(await plain.locator('#enquiry').isHidden())
  await plain.close()
  await page.goto(origin)
  assert.ok(await page.locator('#enquiry-fallback').isHidden())
  for (const width of [320, 390, 720, 880, 881, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 960 })
    await checkCover()
  }
  await page.evaluate(() => scrollTo(0, 0))
  await scan('public')
  await hit('Tab')
  check(await active('.skip'), 'Skip link must be first')
  await hit('Enter')
  check(page.url().endsWith('#main'), 'Skip destination')
  for (const name of ['overview', 'redwood']) {
    const trigger = '[data-film="' + name + '"]'
    await page.locator(trigger).focus()
    await hit('Enter')
    await page.locator('#screening[open] video').waitFor()
    await scan('screening-' + name)
    await hit('Escape')
    await page.locator('#screening video').waitFor({ state: 'detached' })
    check(await active(trigger), 'Closing the film returns focus to ' + name)
  }
  await page.goto(origin + '/overview')
  await scan('overview')
  await page.locator('#transcript summary').click()
  await page.setViewportSize({ width: 320, height: 800 })
  await scan('overview-transcript')
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto(origin + '/watch')
  await scan('watch')
  await page.locator('#transcript summary').click()
  await page.setViewportSize({ width: 360, height: 800 })
  await scan('watch-transcript')
  await page.goto(origin + '/wattlebend#hold')
  await scan('wattlebend')
  await page.locator('#transcript summary').click()
  await scan('wattlebend-transcript')
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto(origin + '/practice')
  await scan('practice')
  await page.getByRole('button', { name: 'Revision A' }).focus()
  await hit('Enter')
  check((await page.locator('#pin-number').textContent()) === '1.05 ha', 'Keyboard comparison')
  await checkLabelColours('revision-a')
  await page.getByRole('button', { name: 'Revision C' }).focus()
  await hit('Space')
  check(
    (await page.locator('#scenario-text').textContent()).includes('withheld'),
    'Keyboard hold message',
  )
  await page.goto(origin)
  await page.locator('footer [data-privacy]').focus()
  await hit('Enter')
  await page.locator('dialog[open]').waitFor()
  await scan('privacy')
  await snap('notice')
  await hit('Escape')
  check(await active('footer [data-privacy]'), 'Privacy dialog returns focus')
  await page.setViewportSize({ width: 720, height: 480 })
  await page.evaluate(() => scrollTo(0, 0))
  await page.locator('.nav-toggle').focus()
  await hit('Enter')
  check(await page.getByRole('navigation').isVisible(), 'Mobile keyboard open')
  check(await active('#navigation a'), 'Mobile menu moves focus to first link')
  await hit('Escape')
  check(await active('.nav-toggle'), 'Mobile menu Escape returns focus')
  await page.locator('.nav-toggle').press('Enter')
  await scan('narrow')
  await hit('Escape')
  await page.setViewportSize({ width: 320, height: 600 })
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Reflow')
  await page.getByLabel('First name').fill('Example')
  await page.getByLabel('Organisation').fill('Fictional rehearsal')
  const contact = 'check@example.invalid'
  await page.getByLabel('Work email').fill(contact)
  for (const word of ['confirm', 'Too many', 'Check the', 'received']) {
    await page.locator('#enquiry button[type=submit]').press('Enter')
    await page.locator('.form-status').filter({ hasText: word }).waitFor()
    check(await active('.form-status'), 'Request result focus ' + word)
    if (responses.length) assert.equal(await page.getByLabel('Work email').inputValue(), contact)
  }
  assert.equal(responses.length, 0)
  await scan('received')
  await page.setViewportSize({ width: 1240, height: 850 })
  await page.evaluate(() => scrollTo(0, 0))
  const cdp = await page.context().newCDPSession(page)
  for (const type of ['deuteranopia', 'protanopia', 'achromatopsia']) {
    await cdp.send('Emulation.setEmulatedVisionDeficiency', { type })
    await snap(type)
  }
  await cdp.send('Emulation.setEmulatedVisionDeficiency', { type: 'none' })
  await page.goto(origin + '/sign-in')
  await page.getByLabel('Work email').waitFor()
  await scan('sign-in')
  await page.goto(origin + '/films.html#water')
  await page.waitForSelector('.jump[data-slug="water"][aria-current]')
  await page.setViewportSize({ width: 1440, height: 960 })
  await scan('films')
  await page.locator('.words summary').click()
  await page.setViewportSize({ width: 360, height: 860 })
  await scan('film-transcript')
  await page.setViewportSize({ width: 1440, height: 960 })
  for (const [title, path] of [
    ['kit', 'Start here.html'],
    ['readiness', '06 Operations/Readiness.html'],
    ['results', '05 Facilitator/Pilot results.html'],
  ]) {
    await page.goto(pathToFileURL(resolve('output/launch/MapNow/', path)).href)
    await scan(title)
  }
  console.log('Manual review items', JSON.stringify(pending))
  if (faults.length) {
    console.log('Review required', JSON.stringify(faults).slice(0, 2000))
    process.exitCode = 1
  } else
    console.log(
      'Passed staged keyboard, narrow view, enquiry recovery and automated accessibility checks.',
    )
} finally {
  await browser?.close()
  server.close()
}
