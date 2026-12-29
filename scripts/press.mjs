// Capture the real rendered interface for the guides. The film build owns social.png.
import { chromium } from 'playwright'
import express from 'express'
import { mkdir } from 'node:fs/promises'
import { once } from 'node:events'
await mkdir('tmp/press', { recursive: true })
const app = express()
app.use(express.static('dist-site'))
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
const browser = await chromium.launch({
  timeout: 180000,
  executablePath: process.env.MAPNOW_BROWSER || undefined,
})
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(180000)
  const root = 'http://127.0.0.1:' + server.address().port
  await page.goto(root + '/practice.html', { waitUntil: 'domcontentloaded' })
  await page.evaluate(async () => {
    await document.fonts.ready
    await document.querySelector('.field img').decode()
  })
  await page.setViewportSize({ width: 1920, height: 1200 })
  await page.addStyleTag({
    content:
      '.hero{display:block;max-width:none}.intro{display:none}.map-demo{width:1440px}.data-pin,.geo-label,.compass,.map-key{font-size:26px} .switches button{font-size:32px;width:76px}.map-demo figcaption{gap:30px;padding:32px;font-size:32px}.map-demo figcaption p{font-size:27px}.field .compass{top:6%}.field .data-pin{font-size:30px}.map-demo{box-shadow:none;border-radius:0}',
  })
  for (const rev of ['B', 'C', 'A']) {
    await page.locator('[data-rev=' + rev + ']').click()
    await page.locator('.field').screenshot({ path: 'tmp/press/' + rev + '.png' })
  }
} finally {
  await browser.close()
  server.close()
}
