import { testTime } from './limits'
import { test, expect } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
test('map and revised draft', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/projects/new?sample')
  await page.getByRole('button', { name: /MN00/ }).click()
  await expect(page.getByText('1.05 ha')).toBeVisible()
  await page.screenshot({ path: '.mapnow/wide.png' })
  let interrupted = false
  await page.route(
    '**/api/jobs/**',
    (r) => {
      interrupted = true
      return r.fulfill({ status: 503, body: 'retry' })
    },
    { times: 1 },
  )
  await page.getByRole('button', { name: 'Generate 5 drafts' }).click()
  await expect(page.getByText('5 ready · 0 held')).toBeVisible({ timeout: testTime(60000) })
  await expect(page.getByAltText('Site location print preview')).toHaveJSProperty('complete', true)
  await expect
    .poll(() =>
      page
        .getByAltText('Site location print preview')
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(2000)
  const download = page.waitForEvent('download')
  await page.getByText('Download bundle').click()
  expect((await download).suggestedFilename()).toContain('DRAFT.zip')
  expect(interrupted).toBe(true)
  await page.screenshot({ path: '.mapnow/sheets.png' })
  await page.getByRole('button', { name: 'Map', exact: true }).click()
  await page.getByRole('combobox', { name: 'Design', exact: true }).selectOption('B')
  await expect(page.getByText('1.29 ha')).toBeVisible()
  await page.getByRole('button', { name: 'Generate 5 drafts' }).click()
  await expect(page.getByText('5 ready · 0 held')).toBeVisible({ timeout: testTime(60000) })
  await page.getByRole('navigation').getByText('Compare').click()
  await expect(page.locator('.stats').getByText('+0.24 ha', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Swipe', exact: true }).click()
  const slider = page.getByRole('slider', { name: 'Swipe between drafts' })
  await expect(slider).toHaveValue('50')
  await slider.press('ArrowRight')
  await expect(slider).toHaveValue('51')
  await expect(page.getByTitle('Zoom in')).toHaveCount(1)
  await page.getByTitle('Zoom in').click()
  await page.screenshot({ path: '.mapnow/swipe.png' })
  await page.getByRole('button', { name: 'Side by side' }).click()
  await page.getByRole('button', { name: 'Overlay changes' }).click()
  await expect(page.getByText('Added in B')).toBeVisible()
  await page.getByRole('button', { name: 'Side by side' }).click()
  await page.getByText('Footprints and condition classes').click()
  await expect(page.getByRole('row').filter({ hasText: 'Degraded' })).toContainText('+0.24 ha')
  await expect(page.getByRole('row').filter({ hasText: 'Good' })).toContainText('0.57 ha')
  await page.getByRole('button', { name: 'Check extract' }).click()
  await expect(page.getByText(/2 matching references/)).toBeVisible()
  await page.screenshot({ path: '.mapnow/compare.png' })
  expect(errors).toEqual([])
})
test('S03 protects an incomplete result', async ({ page }) => {
  await page.goto('/test-studio')
  await page.getByTestId('scenario-S03').click()
  await expect(page.getByText('Synthetic test project', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Run automatically' }).click()
  await expect(page.getByTestId('scenario-status')).toHaveText('Passed', { timeout: testTime(80000) })
  await expect(page.getByTestId('survey-gap')).toHaveText('0.19 ha')
  await expect(page.getByTestId('overlap-total')).toHaveText('Withheld')
  await expect(page.getByTestId('figure-F05')).toContainText('Held')
  await expect(page.getByTestId('bundle-sheet-count')).toHaveText('4')
  await expect(page.getByTestId('task-discipline')).toHaveText('Ecology')
  await page.screenshot({ path: '.mapnow/studio.png' })
  await page.getByText('Inspect sheets').click()
  await expect(page.getByText('Download partial bundle')).toBeVisible()
  await page.getByRole('button', { name: /F05 · Potential clearing/ }).click()
  await expect(page.getByText('Held', { exact: true }).first()).toBeVisible()
})
test('S12 keeps the revised street name on the sheet and in the PDF title', async ({ page }) => {
  await page.goto('/test-studio')
  await page.getByTestId('scenario-S12').click()
  await page.getByRole('button', { name: 'Run automatically' }).click()
  await expect(page.getByTestId('scenario-status')).toHaveText('Passed', { timeout: testTime(80000) })
  await expect(page.getByTestId('figure-F05')).toContainText('Held')
  await page.getByRole('button', { name: 'Inspect sheets' }).click()
  const title = 'Redwood Road | Site location'
  await expect(page.getByRole('heading', { name: 'F01 · ' + title, exact: true })).toBeVisible()
  const url = await page.getByRole('link', { name: 'PDF', exact: true }).getAttribute('href')
  expect(url).toMatch(/_F01_002_DRAFT\.pdf$/)
  const pdf = await page.request.get(url!)
  expect(pdf.ok()).toBe(true)
  expect((await PDFDocument.load(await pdf.body())).getTitle()).toBe(
    'MN00 / F01 / ' + title + ' / Internal draft',
  )
})
test('small view retains the map and request', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('application')).toBeVisible()
  await page.screenshot({ path: '.mapnow/mobile.png' })
  await page.getByRole('button', { name: 'Draft request' }).click()
  await expect(page.getByRole('button', { name: /Generate/ })).toBeVisible()
  await page.getByTitle('Hide draft set').click()
  await page.getByTitle('Show layers').click()
  await expect(page.getByText('Site boundary')).toBeVisible()
})
