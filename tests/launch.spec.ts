import { test, expect } from '@playwright/test'

test('an unavailable project list is recoverable and never presented as empty', async ({ page }) => {
  await page.route(
    '**/api/projects',
    (r) => r.fulfill({ status: 503, contentType: 'text/html', body: 'unavailable' }),
    { times: 1 },
  )
  await page.goto('/projects')
  await expect(page.getByRole('alert')).toContainText('MapNow could not load')
  await expect(page.getByRole('button', { name: 'Open sample' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible()
  await page
    .getByRole('textbox', { name: 'Search projects' })
    .fill('no project in this exercise matches this line')
  await expect(page.getByText(/No matches/)).toBeVisible()
  await page.getByRole('button', { name: 'Watch the walkthrough' }).click()
  await expect(page.getByRole('heading', { name: /Follow a design change/ })).toBeVisible()
  await expect(page.locator('video track')).toHaveAttribute('kind', 'captions')
  await expect(page.getByRole('button', { name: /Check a report extract/ })).toBeVisible()
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(page.getByRole('link', { name: /Illustrated guide/ })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await page.screenshot({ path: '.mapnow/mobile-help.png', fullPage: true })
  await page.getByRole('button', { name: 'Open sample' }).click()
  await expect(page.getByRole('button', { name: /MN00/ })).toBeVisible()
})

test('the training centre serves only the intended reference files', async ({ request }) => {
  for (const [name, mime] of [
    ['training-guide.pdf', 'application/pdf'],
    ['walkthrough.vtt', 'text/vtt'],
    ['walkthrough.webp', 'image/webp'],
    ['transcript.txt', 'text/plain'],
  ]) {
    const r = await request.get('/' + name)
    expect(r.status()).toBe(200)
    expect(r.headers()['content-type']).toContain(mime)
    expect((await r.body()).byteLength).toBeGreaterThan(400)
  }
  const video = await request.get('/walkthrough.mp4', { headers: { Range: 'bytes=0-127' } })
  expect(video.status()).toBe(206)
  expect((await video.body()).toString('ascii')).toContain('ftyp')
  const privateFile = await request.get('/MapNow-Sales-Guide.pdf')
  expect(privateFile.headers()['content-type']).not.toContain('application/pdf')
})
