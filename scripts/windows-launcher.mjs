// Double-click entry for the private, local Windows exercise. No network bind.
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import assert from 'node:assert/strict'

const location = dirname(fileURLToPath(import.meta.url))
const checking = process.argv.includes('--smoke')
const port = checking ? 5386 : 5173
const base = 'http://127.0.0.1:' + port
const data = checking
  ? mkdtempSync(join(tmpdir(), 'mapnow-check-'))
  : join(process.env.LOCALAPPDATA || location, 'MapNow', 'Training')
mkdirSync(data, { recursive: true })
console.log('\n   MapNow    /    Redwood Road training\n')
console.log('   Fictional data only. Keep this window open while you work.')
console.log('   Loading the local map engine. First launch may take a few minutes.\n')
const app = spawn(
  process.execPath,
  ['--disable-warning=ExperimentalWarning', 'server.mjs', '--production'],
  {
    cwd: location,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      MAPNOW_HOME: data,
      MAPNOW_DATABASE_URL: '',
      MAPNOW_PILOT_FONTS: '',
    },
  },
)
const stop = () => {
  if (app.exitCode === null && !app.killed) app.kill()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
process.once('exit', stop)
let opened = false
let failed = false
let portBusy = false
app.stderr.on('data', (d) => {
  if (String(d).includes('EADDRINUSE')) portBusy = true
  if (checking) process.stderr.write(d)
})
app.once('error', () => {
  failed = true
  console.error('   Could not start the local runtime. Extract the complete archive first.')
})
app.once('exit', (code) => {
  if (!opened && !failed)
    console.error(
      portBusy
        ? '   A workspace may already be running. Check the first MapNow window or close the other application on port 5173.'
        : '   MapNow could not start. Check that all files are extracted and this Windows account can save local data.',
    )
  process.exitCode = failed || !opened ? 1 : code || 0
})
const lines = createInterface({ input: app.stdout })
lines.on('line', async (s) => {
  if (checking) console.log(s)
  if (!s.includes(base) || opened) return
  opened = true
  if (checking) {
    try {
      const response = await fetch(base + '/api/projects')
      const list = await response.json()
      const project = list.projects.find((p) => p.caseId === 'MN00')
      assert.ok(project)
      const result = await fetch(base + '/api/p/' + project.id + '/assess', {
        method: 'POST',
        headers: { 'X-MapNow': 'local', 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: project.plan }),
      })
      const state = await result.json()
      assert.equal(state.areas.overlapM2, 10500)
      assert.equal(state.eligible.length, 5)
      for (const path of ['/projects', '/walkthrough.mp4', '/training-guide.pdf', '/transcript.txt']) {
        const r = await fetch(base + path, { method: 'HEAD' })
        assert.equal(r.status, 200)
      }
      console.log('Verified local app, training resources and 1.05 ha with the bundled runtime.')
    } catch (e) {
      failed = true
      console.error(e)
    } finally {
      stop()
    }
    return
  }
  console.log('   Ready  ' + base + '/projects\n')
  console.log('   Choose Open sample to create a new exercise.')
  console.log('   Press Ctrl+C to stop MapNow once generation has finished.')
  console.log('   Training data  ' + data + '\n')
  const open = spawn(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      "Start-Process -FilePath '" + base + "/projects' -WindowStyle Hidden",
    ],
    { windowsHide: true, stdio: 'ignore' },
  )
  open.once('error', () => console.log('   Open the address above in your browser.'))
})
