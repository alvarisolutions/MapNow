// Check the staged app through a local server. Intercept every provider request.
// No form submission or code leaves the browser. Use the real installed SDK.
import { once } from 'node:events'
import { mkdir, readFile, readdir, stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import express from 'express'
import { chromium } from 'playwright'
const checks = []
for (const s of await readdir('.release')) {
  if (!/^smoke-[a-zA-Z0-9]{6}$/.test(s)) continue
  const info = await stat('.release/' + s + '/vercel.json').catch(() => null)
  if (info) checks.push({ s, time: info.mtimeMs })
}
const dir = checks.sort((a, b) => b.time - a.time)[0]?.s
assert.ok(dir, 'Run npm run check:pilot first.')
const stage = resolve('.release', dir)
const config = JSON.parse(await readFile(stage + '/vercel.json', 'utf8'))
const app = express()
const output = 'tmp/pilot-review'
await mkdir(output, { recursive: true })
app.use((_req, res, next) => {
  for (const h of config.headers[0].headers)
    res.setHeader(h.key, h.value.replace('; upgrade-insecure-requests', ''))
  next()
})
app.use(express.static(stage + '/public'))
app.get(/^\/(projects|settings|training|sign-in|reviews|enquiries)(\/.*)?$/, (_req, res) =>
  res.sendFile('pilot.html', { root: stage + '/public' }),
)
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({ timeout: 180000 })
try {
  const context = await browser.newContext({
    reducedMotion: 'reduce',
    viewport: { width: 1280, height: 820 },
  })
  const page = await context.newPage()
  const failures = []
  page.on('pageerror', (err) => failures.push(err.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && /content security policy/i.test(m.text())) failures.push(m.text())
  })
  page.setDefaultTimeout(150000)
  let attempted = 0,
    managed = false,
    confirmedRevocation = true,
    authorised = false,
    inboxCalls = 0
  // A delayed list transport must not be needed to submit the next response.
  // Hold the first write until the browser has shown its pending state.
  let releaseComment
  const pendingComment = new Promise((done) => {
    releaseComment = done
  })
  const sample = {
    id: '88f88d46-c2e2-47cc-8293-cd23c3988b54',
    version: 7,
    name: 'Fictional review case',
    runs: [
      {
        id: 'review-run',
        plan: { revision: 'C', survey: true, surveyRevision: 'S1' },
        holds: { F05: 'HOLD_SURVEY_GAP' },
      },
    ],
    tasks: [
      {
        id: 'review-task',
        runId: 'review-run',
        figure: 'F05',
        discipline: 'ecology',
        state: 'Requested',
        date: '2026-12-27T00:00:00Z',
        question: 'Check survey coverage.',
        events: [],
      },
    ],
  }
  let reviewMode = false
  let reviewReads = 0
  const savedProject = structuredClone(sample)
  const submittedVersions = []
  const requests = [
    {
      id: '75749542-6636-4a0e-9802-a71ba4cc42cb',
      created_at: '2026-12-27T00:00:00Z',
      name: 'Fictional contact',
      organisation: 'Example Environmental',
      email: 'demonstration+test@example.invalid',
      topic: 'report',
      contacted_at: null,
    },
  ]
  await page.route('**/*', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin === 'https://' + 'x'.repeat(20) + '.supabase.co') {
      const headers = {
        'access-control-allow-origin': origin,
        'access-control-allow-headers': '*',
        'access-control-allow-methods': 'POST,OPTIONS',
      }
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      if (url.pathname === '/auth/v1/otp') {
        attempted++
        if (req.postDataJSON()?.create_user !== false) failures.push('unexpected signup')
        return route.fulfill({ json: {}, headers })
      }
      if (url.pathname === '/auth/v1/verify')
        return route.fulfill({ status: 403, json: { msg: 'Expired', code: 'otp_expired' }, headers })
      failures.push('Unexpected provider action ' + url.pathname)
      return route.abort()
    }
    if (url.origin !== origin) {
      failures.push('Unexpected external request')
      return route.abort()
    }
    if (url.pathname === '/api/workspace') {
      const target = url.searchParams.get('route')
      if (!authorised) return route.fulfill({ status: 401, json: { message: 'Sign in' } })
      if (target === '/p/' + sample.id + '/comment' && reviewMode && req.method() === 'POST') {
        const body = req.postDataJSON()
        submittedVersions.push(body.version)
        if (body.version !== savedProject.version || body.task !== sample.tasks[0].id)
          return route.fulfill({ status: 409, json: { message: 'Stale review' } })
        if (submittedVersions.length === 1) await pendingComment
        savedProject.version++
        savedProject.tasks[0].events.push(body.message)
        savedProject.tasks[0].state = body.return ? 'Returned for rerun' : 'In review'
        return route.fulfill({ json: savedProject })
      }
      if (target === '/projects' && reviewMode) reviewReads++
      if (target === '/projects')
        return route.fulfill({
          json: {
            projects: reviewMode ? [sample] : [],
            cases: [{ id: 'MN00', name: 'Redwood Road', objective: 'Compare the revised works' }],
            engine: 'Test',
            ...(managed ? { inbox: true, pending: requests.filter((v) => !v.contacted_at).length } : {}),
          },
        })
      if (target === '/enquiries' && managed) {
        inboxCalls++
        if (req.method() === 'GET') {
          const rows = requests.filter(
            (v) => (url.searchParams.get('contacted') === 'yes') === !!v.contacted_at,
          )
          return route.fulfill({ json: { rows, total: rows.length } })
        }
        const body = req.postDataJSON()
        const i = requests.findIndex((r) => r.id === body.id)
        if (i === -1) return route.fulfill({ status: 409, json: { message: 'Changed' } })
        if (body.confirm === true) requests.splice(i, 1)
        else requests[i].contacted_at = body.contacted ? '2026-12-27T11:30:00Z' : null
        return route.fulfill({ json: { updated: true } })
      }
      if (target === '/session/sign-out') {
        authorised = false
        return route.fulfill({ json: { signedOut: true, revoked: confirmedRevocation } })
      }
      failures.push('Unexpected route ' + target)
      return route.fulfill({ json: {}, status: 404 })
    }
    if (url.pathname.startsWith('/api/')) {
      failures.push('Unexpected API request')
      return route.abort()
    }
    return route.continue()
  })
  const action = (name, exact = true) => page.getByRole('button', { name, exact })
  const fit = async () =>
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  await page.goto(origin + '/projects')
  await page.getByRole('heading', { name: 'Sign in to MapNow' }).waitFor()
  await page.getByText('Sign in again to reopen your workspace.').waitFor()
  await page.screenshot({ path: output + '/expired.png' })
  await page.goto(origin + '/sign-in')
  await page.getByLabel('Work email').waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: output + '/sign-in.png' })
  await page.setViewportSize({ width: 360, height: 780 })
  await fit()
  await page.getByLabel('Work email').fill('test@example.invalid')
  await action('Send sign-in code').click()
  await page.getByLabel('Email code').fill('12345678')
  await action('Continue').click()
  await page.getByText('Check your email code or request a new one.').waitFor()
  assert.equal(attempted, 1)
  await page.screenshot({ path: output + '/code.png' })
  await action('Start again').click()
  await page.getByLabel('Work email').waitFor()
  authorised = true
  await page.goto(origin + '/enquiries')
  await page.getByRole('heading', { name: 'Page unavailable' }).waitFor()
  assert.equal(inboxCalls, 0)
  await page.goto(origin + '/projects')
  await page.getByText(/No active projects/).waitFor()
  assert.equal(await action('Demo enquiries', false).count(), 0)
  await action('Open sample').click()
  await page.getByText(/fictional Redwood Road project/).waitFor()
  await fit()
  await page.screenshot({ path: output + '/new.png' })
  reviewMode = true
  await page.goto(origin + '/reviews')
  await action('Respond').click()
  const reply = page.getByLabel('Review response')
  await reply.fill('Check S1 first.')
  await fit()
  await action('Add comment').click()
  await page.getByText('Saving response…').waitFor()
  assert.equal(await action('Return for rerun').isDisabled(), true)
  assert.equal(await reply.isDisabled(), true)
  releaseComment()
  await page.getByText('In review', { exact: true }).waitFor()
  await action('Respond').click()
  await reply.fill('Return for S2.')
  await action('Return for rerun').click()
  await action('Prepare rerun').waitFor()
  assert.deepEqual(submittedVersions, [7, 8])
  assert.equal(reviewReads, 1)
  assert.equal(await page.getByText('Check S1 first.').count(), 1)
  assert.equal(await page.getByText('Return for S2.').count(), 1)
  await fit()
  await page.screenshot({ path: output + '/review-mobile.png' })
  // A subsequent, deliberately stale list response cannot erase the last save.
  await page.setViewportSize({ width: 1280, height: 850 })
  const staleList = page.waitForResponse(
    (r) => new URL(r.url()).searchParams.get('route') === '/projects',
  )
  await page.getByTitle('Reviews', { exact: true }).click()
  await (await staleList).finished()
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  )
  await action('Prepare rerun').waitFor()
  assert.equal(reviewReads, 2)
  reviewMode = false
  managed = true
  await page.goto(origin + '/projects')
  await action('Demo enquiries', false).click()
  await page.getByText('Fictional contact').waitFor()
  await page.screenshot({ path: output + '/inbox.png' })
  await page.setViewportSize({ width: 360, height: 830 })
  await fit()
  await page.screenshot({ path: output + '/inbox-mobile.png' })
  await action('Mark contacted').click()
  await page.getByRole('heading', { name: 'No new enquiries' }).waitFor()
  await action('Contacted').click()
  await action('Return to New').waitFor()
  await action('Remove enquiry from Fictional contact').click()
  await action('Cancel').click()
  assert.equal(requests.length, 1)
  await action('Remove enquiry from Fictional contact').click()
  await action('Remove enquiry').click()
  await page.getByText('No contacted requests yet').waitFor()
  assert.equal(requests.length, 0)
  await page.getByTitle('Workspace menu').click()
  await action('Sign out').click()
  await page.waitForURL(origin + '/')
  assert.equal(authorised, false)
  confirmedRevocation = false
  authorised = true
  await page.goto(origin + '/projects')
  await page.getByTitle('Workspace menu').click()
  await action('Sign out').click()
  await page.waitForURL(origin + '/sign-in?closed=local')
  await page.getByText(/couldn’t confirm that the remote session ended/).waitFor()
  assert.equal(authorised, false)
  assert.deepEqual(failures, [])
  console.log(
    'Connected browser checks passed. Redirect, closed signup, code error, member isolation, sequential review saves, delayed list handling, inbox status, cancellation, removal and sign-out. No external delivery.',
  )
} finally {
  await browser.close()
  server.close()
}
