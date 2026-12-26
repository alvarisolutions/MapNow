import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
test('guided scenario and independent reset', async ({ page }) => {
  await page.goto('/test-studio')
  await page.getByTestId('scenario-S10').click()
  await page.getByRole('button', { name: 'Guided' }).click()
  for (let i = 1; i <= 5; i++) {
    await expect(page.getByText('Step ' + i + ' ·', { exact: false })).toBeVisible()
    await page.getByRole('button', { name: 'Next' }).click()
  }
  await expect(page.getByTestId('scenario-status')).toHaveText('Passed')
  const [report] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save report' }).click(),
  ])
  const [scenario] = JSON.parse(readFileSync(await report.path(), 'utf8'))
  expect(scenario.id).toBe('S10')
  expect(scenario.status).toBe('passed')
  await page.getByRole('button', { name: 'Reset example' }).click()
  await expect(page.getByTestId('scenario-status')).toHaveText('Ready')
  await expect(page.getByRole('button', { name: 'Save report' })).toHaveCount(0)
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Save evidence' }).click(),
  ])
  const saved = JSON.parse(readFileSync(await file.path(), 'utf8'))
  expect(saved).toMatchObject({ scenarioId: 'S10', finalised: true })
  expect(file.suggestedFilename()).toBe(saved.runId + '.json')
  await expect(page.getByText('Latest completed S10', { exact: false })).toContainText(saved.runId)
})
test('search leaves both candidates unselected', async ({ page }) => {
  await page.goto('/projects/new')
  await page.getByPlaceholder('10 Example Road or Lot 1 T100').fill('10 Example Road')
  await page.getByRole('button', { name: 'Search' }).click()
  await expect(page.getByRole('checkbox')).toHaveCount(2)
  await expect(page.getByRole('checkbox').first()).not.toBeChecked()
})
test('uploaded GeoPackage is inspected before confirmation', async ({ page }) => {
  await page.goto('/projects/new')
  await page.getByLabel('Project name').fill('Imported example')
  await page.getByLabel('Project code').fill('UPLOAD')
  await page.getByRole('button', { name: 'Upload files' }).click()
  await page.getByText('Create test project').click()
  await page.locator('input[type=file]').setInputFiles('test-kit/fixtures/MN00/MN00.gpkg')
  await expect(page.getByText(/Verified MN00 test kit/)).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Map', exact: true }).click()
  await page.getByRole('button', { name: 'Confirm site' }).click()
  await page.getByLabel('Basis of confirmation').fill('Checked supplied synthetic site')
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm site' }).click()
  await expect(page.getByText('1.05 ha')).toBeVisible()
})
