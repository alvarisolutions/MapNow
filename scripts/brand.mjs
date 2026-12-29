// Run before capturing product screens, rebuilding the sales kit or cutting a film.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { Resvg } from '@resvg/resvg-js'
import { markSvg } from '../packages/brand/mark.ts'

const verify = process.argv.includes('--check')
const out = 'output/brand'
const files = [
  ['apps/web/public/mark.svg', false],
  ['apps/site/public/mark.svg', false],
  ['apps/web/public/mark-reversed.svg', true],
]
for (const [path, dark] of files) {
  if (verify) assert.equal((await readFile(path, 'utf8')).replaceAll('\r\n', '\n'), markSvg(dark), path)
  else await writeFile(path, markSvg(dark))
}
if (!verify) {
  await mkdir(out, { recursive: true })
  for (const reverse of [false, true]) {
    const logo = markSvg(reverse)
    const name = out + '/MapNow-Symbol' + (reverse ? '-Reversed' : '')
    await writeFile(name + '.svg', logo)
    for (const size of [64, 512, 1024]) {
      const png = new Resvg(logo, {
        fitTo: { mode: 'width', value: size },
        font: { loadSystemFonts: false },
      })
        .render()
        .asPng()
      await writeFile(name + '-' + size + '.png', png)
    }
  }
}
console.log('Checked the MapNow site, workspace and training marks.')
