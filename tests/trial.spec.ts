import { testTime } from './limits'
import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { unzipSync, strFromU8 } from 'fflate'

const trial = 'docs/consultant-trial/Consultant/'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const navigate = (page: Page, name: string) =>
  page.getByRole('navigation').getByText(name, { exact: true }).click()
const design = (page: Page, value: string) =>
  page.getByLabel('Design', { exact: true }).selectOption(value)
async function open(page: Page, name: string) {
  await page.goto('/projects/new?sample')
  await page.getByLabel('Project name').fill(name)
  await page.getByRole('button', { name: /MN00/ }).click()
  await expect(page.getByText('1.05 ha', { exact: true })).toBeVisible()
}

async function generate(
  page: Page,
  revision: string,
  status: 'calculated' | 'withheld' | 'verified_zero' | 'not_requested' = 'calculated',
) {
  const held = status === 'withheld',
    count = held || status === 'not_requested' ? 4 : 5
  await expect(page.getByLabel('Design', { exact: true })).toHaveValue(revision)
  const action = 'Generate ' + count + (held ? ' ready' : '') + ' drafts'
  await button(page, action).click()
  if (held) {
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('F05')
    await dialog.getByLabel('I understand the omissions').check()
    await dialog.getByRole('button', { name: action }).click()
  }
  await expect(
    page.getByText(count + ' ready · ' + Number(held) + ' held', { exact: true }),
  ).toBeVisible({ timeout: testTime(90000) })
  const link = page.getByText(held ? 'Download partial bundle' : 'Download bundle', { exact: true })
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()])
  const bytes = readFileSync(await download.path())
  if (['A', 'B', 'C'].includes(revision)) {
    const [repeat] = await Promise.all([page.waitForEvent('download'), link.click()])
    expect(repeat.suggestedFilename()).toBe(download.suggestedFilename())
    expect(readFileSync(await repeat.path()).equals(bytes)).toBe(true)
  }
  const archive = unzipSync(bytes)
  const read = (key: string) => strFromU8(archive[key])
  const manifest = JSON.parse(read('manifest.json'))
  const name = download.suggestedFilename()
  expect(name).toBe(manifest.archive)
  expect(name).toContain('MN00_' + revision + '_' + manifest.setVersion + '_R' + manifest.runId)
  await expect(page.getByText(name, { exact: true })).toBeVisible()
  expect(read('index.txt')).toContain(name)
  expect(manifest.overlapStatus).toBe(status)
  expect(Object.keys(archive).filter((n) => n.endsWith('_DRAFT.pdf'))).toHaveLength(count)
  const areas = read('areas.csv')
  if (held || status === 'not_requested') {
    expect(areas).toContain('overlapM2,,' + status + ',')
    expect(areas).not.toMatch(/^(good|degraded),/m)
    expect(manifest.overlapM2).toBeNull()
    expect(manifest.overlapChangeM2).toBeNull()
    expect(Object.keys(archive).some((n) => n.includes('_F05_'))).toBeFalsy()
    expect(read('index.txt').includes('Omitted F05')).toBe(held)
  }
  if (held) {
    await expect(button(page, 'Accept for internal use')).toHaveCount(0)
    expect(manifest.omissions.F05).toBe('HOLD_SURVEY_GAP')
  }
  return { manifest, name, areas }
}

test('trial reverses the comparison and preserves the local review after a design rerun', async ({
  page,
}) => {
  test.setTimeout(testTime(300000))
  await open(page, 'Reverse trial')
  await page.getByTitle('Toggle Native overlap').click()
  await expect(page.locator('[data-layer=overlap]')).toBeVisible()
  await page.getByTitle('Toggle Native overlap').click()
  await expect(page.locator('[data-layer=overlap]')).toBeHidden()
  await expect(page.getByText('1.05 ha', { exact: true })).toBeVisible()
  await design(page, 'B')
  await expect(page.getByText('1.29 ha', { exact: true })).toBeVisible()
  await generate(page, 'B')
  await navigate(page, 'Map')
  await design(page, 'A')
  await expect(page.getByText('1.05 ha', { exact: true })).toBeVisible()
  const a = await generate(page, 'A')
  expect(a.manifest.overlapChangeM2).toBe(-2400)
  expect(a.areas).toContain('sharedM2,21000,')
  await navigate(page, 'Compare')
  await expect(page.getByText('-0.24 ha', { exact: true }).first()).toBeVisible()
  await page.getByText('Footprints and condition classes').click()
  await expect(page.getByRole('row').filter({ hasText: 'Degraded' })).toContainText('-0.24 ha')
  const text = readFileSync(trial + 'Report_extract.txt', 'utf8')
  await page.getByLabel('Report extract').fill(text)
  await button(page, 'Check extract').click()
  await expect(page.locator('mark')).toHaveText(['1.29 ha', '12,900 m²'])
  await button(page, 'Show context').first().click()
  await expect(page.locator('.reportMatch p').first()).toHaveText(text.trim())
  await page.getByLabel('Match decision').first().selectOption('Update needed')
  await page.getByLabel('Match decision').last().selectOption('Historical')
  await button(page, 'Check extract').click()
  await expect(page.getByLabel('Match decision').last()).toHaveValue('Historical')
  await expect(page.getByLabel('Report extract')).toHaveValue(text)
  await navigate(page, 'Drafts')
  await button(page, 'Accept for internal use').click()
  await button(page, 'Confirm acceptance').click()
  await expect(page.getByText('Accepted internally')).toBeVisible()
  await navigate(page, 'Map')
  await design(page, 'C')
  await expect(page.getByText('0.19 ha', { exact: true })).toBeVisible()
  const c = await generate(page, 'C', 'withheld')
  await page.getByRole('button', { name: /F05 · Potential clearing/ }).click()
  await button(page, 'Request review').click()
  await page
    .getByLabel('Review question')
    .fill('Check F05 in Design C against S1 for the uncovered strip.')
  await button(page, 'Create review task').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByTitle('Reviews').click()
  const task = page.locator('.card').filter({ hasText: c.manifest.runId })
  let confirmed: number | undefined
  for (const [action, state] of [
    ['Add comment', 'In review'],
    ['Return for rerun', 'Returned for rerun'],
  ]) {
    await task.getByText('Respond').click()
    await page.getByLabel('Review response').fill('Check alternative B under S1.')
    const saved = page.waitForResponse(
      (res) => res.url().endsWith('/comment') && res.request().method() === 'POST',
    )
    await button(page, action).click()
    const receipt = await saved
    expect(receipt.status()).toBe(200)
    const version = receipt.request().postDataJSON().version
    if (confirmed !== undefined) expect(version).toBe(confirmed)
    confirmed = (await receipt.json()).version
    expect(confirmed).toBe(version + 1)
    await expect(task.getByRole('textbox')).toHaveCount(0)
    await expect(task.getByText(state, { exact: true })).toBeVisible()
    await expect(task).toContainText('Original hold')
  }
  await expect(task.getByText(/Check alternative B under S1\./)).toHaveCount(2)
  await task.getByText('Prepare rerun').click()
  await design(page, 'B')
  await expect(page.getByText('1.29 ha', { exact: true })).toBeVisible()
  await generate(page, 'B')
  await expect(button(page, 'Accept for internal use')).toBeVisible()
  await page.getByTitle('Reviews').click()
  await expect(task).toContainText('Rechecked')
  await task.getByText('View evidence').click()
  await expect(page.getByRole('heading', { name: 'F05 · Potential clearing' })).toBeVisible()
  await expect(page.getByText(c.name)).toBeVisible()
  await expect(page.getByText('Withheld', { exact: true })).toBeVisible()
})

test('two MN00 projects keep distinct A/B/C bundles and a survey correction preserves C on S1', async ({
  page,
}) => {
  test.setTimeout(testTime(420000))
  const names = new Set<string>()
  for (let attempt = 0; attempt < 2; attempt++) {
    await open(page, 'MN00')
    const a = await generate(page, 'A')
    await navigate(page, 'Map')
    await design(page, 'B')
    await expect(page.getByText('1.29 ha', { exact: true })).toBeVisible()
    const b = await generate(page, 'B')
    await navigate(page, 'Map')
    await design(page, 'C')
    await expect(page.getByText('0.19 ha', { exact: true })).toBeVisible()
    const c = await generate(page, 'C', 'withheld')
    for (const run of [a, b, c]) {
      expect(names.has(run.name)).toBe(false)
      names.add(run.name)
    }
    if (!attempt) continue
    await page.getByRole('button', { name: /F05 · Potential clearing/ }).click()
    await button(page, 'Request review').click()
    await page.getByLabel('Review question').fill('Check the corrected survey for C.')
    await button(page, 'Create review task').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByTitle('Reviews').click()
    const task = page.locator('.card').filter({ hasText: c.manifest.runId })
    await task.getByText('Respond').click()
    await page.getByLabel('Review response').fill('Recheck C using the synthetic S2 inventory.')
    await button(page, 'Return for rerun').click()
    await expect(task.getByText('Prepare rerun')).toBeVisible()
    // A slow project reload must not leave the pre-review version available for upload.
    await page.route(
      '**/api/p/' + c.manifest.projectId,
      async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 350))
        await route.continue()
      },
      { times: 1 },
    )
    await task.getByText('Attach source').click()
    const [upload] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/upload?')),
      page.locator('input[type=file]').setInputFiles('docs/training/inputs/MN00_S2.gpkg'),
    ])
    expect(upload.ok(), 'Survey upload returned HTTP ' + upload.status()).toBe(true)
    await button(page, 'Use survey S2').click()
    await expect(page.getByText('1.53 ha', { exact: true })).toBeVisible()
    const corrected = await generate(page, 'C')
    expect(corrected.manifest.overlapM2).toBe(15300)
    expect(corrected.manifest.overlapChangeM2).toBeNull()
    await navigate(page, 'Compare')
    await expect(page.getByText(/The survey basis changed/)).toBeVisible()
    await page.getByTitle('Reviews').click()
    await expect(task).toContainText('Rechecked')
    await task.getByText('View evidence').click()
    await expect(page.getByText(c.name)).toBeVisible()
    await expect(page.getByText('Withheld', { exact: true })).toBeVisible()
  }
})

for (const rev of ['D', 'E', 'F']) {
  test(
    'replacement works ' + rev + ' preserves the original inventory, status and prior run',
    async ({ page }) => {
      test.setTimeout(testTime(240000))
      await open(page, 'Synthetic option ' + rev)
      const a = await generate(page, 'A')
      await navigate(page, 'Sources')
      await page.locator('input[type=file]').setInputFiles(trial + 'Inputs/works_' + rev + '.gpkg')
      const dialog = page.getByRole('dialog')
      await expect(dialog).toContainText('EPSG:7850')
      await expect(dialog).toContainText('metres')
      await button(page, 'Use as Revision ' + rev).click()
      const expected = rev === 'D' ? '1.17 ha' : rev === 'E' ? '1 m²' : '0.00 ha'
      await expect(page.getByText(expected, { exact: true })).toBeVisible()
      const { manifest, areas } = await generate(
        page,
        rev,
        rev === 'E' ? 'withheld' : rev === 'F' ? 'verified_zero' : 'calculated',
      )
      if (rev === 'D') {
        expect(manifest.overlapM2).toBe(11700)
        expect(manifest.overlapChangeM2).toBe(1200)
        expect(areas).toContain('degraded,6000,')
      }
      if (rev === 'E') {
        expect(manifest.overlapM2).toBeNull()
        await navigate(page, 'Compare')
        await button(page, 'Check extract').click()
        await expect(page.getByText(/No replacement is available/)).toBeVisible()
        await expect(page.locator('mark')).toHaveCount(0)
        await navigate(page, 'Drafts')
      }
      if (rev === 'F') {
        expect(manifest.overlapM2).toBe(0)
        await expect(page.getByText(/Verified zero/)).toBeVisible()
        await navigate(page, 'Map')
        await page.getByRole('checkbox', { name: /Potential clearing/ }).uncheck()
        await expect(page.getByText('Not requested', { exact: true })).toBeVisible()
        await generate(page, rev, 'not_requested')
      }
      await page.getByLabel('Draft set', { exact: true }).selectOption(a.manifest.runId)
      await expect(page.getByText(a.name, { exact: true })).toBeVisible()
    },
  )
}
