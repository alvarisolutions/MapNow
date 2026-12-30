// Production must never silently fall back to the brochure when a binding is lost.
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { inspectPublic } from './public-inventory.mjs'

const env = process.env
if (env.VERCEL_ENV === 'preview' || env.VERCEL_ENV === 'development') {
  assert.ok(!env.MAPNOW_PILOT_KEY && !env.MAPNOW_ENQUIRY_KEY, 'Keep server keys in production only')
  const output = resolve('dist-function/public')
  execFileSync(
    process.execPath,
    [
      'node_modules/vite/bin/vite.js',
      'build',
      '--config',
      'apps/site/vite.config.ts',
      '--outDir',
      output,
    ],
    {
      stdio: 'inherit',
      windowsHide: true,
      env: { ...env, MAPNOW_CONNECTED_STAGE: '0', MAPNOW_ENQUIRIES: 'disabled' },
    },
  )
  await inspectPublic(output)
  await mkdir('dist-function/api', { recursive: true })
  await writeFile(
    'dist-function/api/workspace.mjs',
    'export default function unavailable(req, res) { res.writeHead(404).end() }\n',
  )
} else {
  execFileSync(process.execPath, ['scripts/stage-pilot.mjs', '--vercel'], {
    stdio: 'inherit',
    windowsHide: true,
  })
}
