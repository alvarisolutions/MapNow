// Rebuild crops from a fresh --films capture and that run's revision A F05 PNG.
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const src = 'tmp/films/v3/redwood'
const points = JSON.parse(readFileSync(join(src, 'points.json'), 'utf8'))
const folder = fileURLToPath(new URL('images/', import.meta.url))
const sheet = process.argv[2]
if (!sheet?.endsWith('MN00_A_001_F05_001_DRAFT.png') || !existsSync(sheet))
  throw Error('Supply the F05 PNG from the same MN00 Design A capture.')
const screens = {
  cover: ['A', 615, 483, 1467, 877],
  map: ['A', 0, 0, 2880, 1860],
  first: ['F05A', 0, 114, 2880, 1480],
  request: ['request', ...points.request.modal],
  refer: ['refer', ...points.refer.modal],
  sample: ['sample', 316, 299, 2248, 652],
  search: ['search', 314, 774, 2252, 444],
  comparison: ['overlay', 315, 160, 2250, 1430],
  matches: ['choices', 322, 778, 2230, 900],
  'gap-edge': ['C', 1368, 762, 680, 494],
  incomplete: ['held', 713, 1388, 2076, 386],
  returned: ['task', 318, 340, 2240, 690],
  'title-detail': [sheet, 65, 3067, 4831, 374],
}
for (const [name, [source, x, y, width, height]] of Object.entries(screens)) {
  const file = source === sheet ? sheet : join(src, source + '.png')
  const header = readFileSync(file)
  const [inputWidth, inputHeight] = source === sheet ? [4961, 3508] : [2880, 1860]
  if (
    header.readUInt32BE(16) !== inputWidth ||
    header.readUInt32BE(20) !== inputHeight ||
    x + width > inputWidth ||
    y + height > inputHeight
  )
    throw Error('Review changed screen geometry for ' + file)
  execFileSync('ffmpeg', [
    '-nostdin',
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-threads',
    '1',
    '-i',
    file,
    '-vf',
    ['crop=' + width, height, x, y, 'exact=1'].join(':'),
    '-frames:v',
    '1',
    '-threads',
    '1',
    join(folder, name + '.png'),
  ])
}
copyFileSync(join(src, 'S03.png'), join(folder, 'check.png'))
console.log('Captured ' + Object.keys(screens).length + ' figures plus the verified S03 check.')
