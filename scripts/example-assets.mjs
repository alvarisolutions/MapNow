// Build only the five explicitly public, fictional sheets from a new isolated run.
// No files or project state from the desktop workspace are ever used here.
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { PDFDocument } from 'pdf-lib'

mkdirSync('tmp', { recursive: true })
process.env.MAPNOW_HOME = mkdtempSync('tmp/site-example-')
delete process.env.MAPNOW_DATABASE_URL
const { init, close } = await import('../apps/worker/db.ts')
const { create, pathFor, hash } = await import('../apps/worker/data.ts')
const { generate, intact } = await import('../apps/worker/service.ts')
const out = 'apps/site/public/example'
mkdirSync(out, { recursive: true })
await init()
try {
  const p = create('MN00', { name: 'Redwood Road' })
  const a = await generate(p, p.plan)
  const b = await generate(p, { ...p.plan, revision: 'B', source: 'works_b' })
  const c = await generate(p, { ...p.plan, revision: 'C', source: 'works_c' })
  assert.ok(intact(p, b))
  assert.equal(a.areas.overlapM2, 10500)
  assert.equal(b.areas.overlapM2, 12900)
  assert.equal(b.changes.overlapM2, 2400)
  assert.equal(c.areas.overlapM2, null)
  assert.equal(c.areas.gapM2, 1900)
  assert.deepEqual(b.ready, ['F01', 'F02', 'F03', 'F04', 'F05'])
  assert.equal(b.held.length, 0)
  const checkFile = (name) => {
    let path = join(pathFor(p.id), b.id, name)
    assert.equal(hash(readFileSync(path)), b.manifest[name])
    return path
  }
  const pdf = checkFile('maps.pdf')
  assert.equal((await PDFDocument.load(readFileSync(pdf))).getPageCount(), 5)
  for (const fig of b.ready) {
    const key = Object.keys(b.manifest).find(
      (k) => k.includes('_' + fig + '_') && k.endsWith('_DRAFT.png'),
    )
    assert.ok(key)
    const conv = spawnSync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-y',
        '-i',
        checkFile(key),
        '-vf',
        'format=rgb24,scale=1240:-1:flags=lanczos',
        '-c:v',
        'libwebp',
        '-quality',
        '92',
        join(out, fig + '.webp'),
      ],
      { encoding: 'utf8', windowsHide: true },
    )
    if (conv.status !== 0) throw Error(conv.stderr || 'Install FFmpeg to build the example gallery.')
  }
  copyFileSync(pdf, join(out, 'Redwood-Road-B.pdf'))
  console.log(
    'Verified measured A, B and C. Exported the five synthetic revision B sheets.',
    process.env.MAPNOW_HOME,
  )
} finally {
  await close()
}
