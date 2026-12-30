import { testTime } from './limits'
import { spawn } from 'node:child_process'
import { cp, mkdir, mkdtemp } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
export default async function launch() {
  // Each run serves a private snapshot. A later Vite build can safely replace
  // dist while this browser is reading its current HTML and hashed chunks.
  await mkdir('tmp', { recursive: true })
  const snapshot = await mkdtemp(resolve('tmp/browser-run-'))
  const resources = [
    'dist',
    'apps/worker/spatial.sql',
    'packages/brand/print',
    'test-kit/fixtures',
    'packages/training/wattlebend',
    'output/pdf/MapNow-Training-Guide.pdf',
    ...['walkthrough.mp4', 'walkthrough.vtt', 'walkthrough.webp', 'transcript.txt'].map(
      (name) => 'apps/site/public/' + name,
    ),
  ]
  for (const asset of resources) await cp(asset, join(snapshot, asset), { recursive: true })
  const child = spawn(
    process.execPath,
    ['--import', 'tsx', resolve('apps/worker/server.ts'), '--production'],
    {
      cwd: snapshot,
      env: {
        ...process.env,
        PORT: '5198',
        MAPNOW_HOME: join(snapshot, 'workspace'),
        MAPNOW_DATABASE_URL: '',
      },
      stdio: 'inherit',
      windowsHide: true,
    },
  )
  const deadline = Date.now() + testTime(120000)
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw Error('Isolated browser server failed')
    try {
      const res = await fetch('http://127.0.0.1:5198/api/projects')
      if (res.ok)
        return () => {
          child.kill()
        }
    } catch {}
    await delay(500)
  }
  child.kill()
  throw Error('Isolated server timed out')
}
