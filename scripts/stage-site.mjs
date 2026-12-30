// Only promote an explicit, checked list from the separate public build.
import { inspectPublic } from './public-inventory.mjs'
import { mkdir, readFile, readdir, writeFile, cp, rm, stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const stage = resolve('.release/mapnow')
const live = resolve(stage, 'public')
const names = await inspectPublic('dist-site')
for (const name of names) {
  if (/\.(js|html|txt|vtt|xml|css)$/.test(name)) {
    const text = await readFile('dist-site/' + name, 'utf8')
    assert.doesNotMatch(
      text,
      /coterra|alvarisolutions|test-kit\/fixtures|service_role|sb_secret_|MAPNOW_ENQUIRY_KEY|\{\{\w+\}\}/i,
    )
  }
}
assert.ok((await stat('dist-site/walkthrough.mp4')).size > 1000000, 'Incomplete lesson')
const config = JSON.parse(await readFile('vercel.json', 'utf8'))
const home = await readFile('dist-site/index.html', 'utf8')
assert.ok(
  !home.includes('id="enquiry"') && !home.includes('href="/sign-in"'),
  'Use the protected release for a connected site',
)
Object.assign(config, {
  framework: null,
  buildCommand: null,
  installCommand: null,
  outputDirectory: 'public',
})
delete config.regions
delete config.functions
config.rewrites = config.rewrites.filter((rule) => rule.destination !== '/pilot.html')
config.headers = config.headers.filter((rule) => !rule.source.includes('sign-in'))
await mkdir(stage, { recursive: true })
for (const name of await readdir(stage)) {
  assert.ok(
    ['.env.local', '.gitignore', '.vercel', '.vercelignore', 'vercel.json', 'public'].includes(name),
    'Review unexpected staging file ' + name,
  )
}
if (live !== resolve('.release/mapnow/public')) throw Error('Unexpected staging path')
await rm(live, { recursive: true, force: true })
await mkdir(live, { recursive: true })
for (const name of names) await cp('dist-site/' + name, live + '/' + name)
await writeFile(stage + '/vercel.json', JSON.stringify(config, null, 2))
await writeFile(stage + '/.vercelignore', '.env*\n.gitignore\n')
console.log('Checked static release', names.length, 'files. Deploy only from .release/mapnow')
