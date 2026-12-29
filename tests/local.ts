import { init, close, engine, root } from '../apps/worker/db'
import { sheetProfile } from '../apps/worker/render'
import { rpc } from '../apps/worker/scenarios'
import { localAdapter } from '../packages/scenarios/local.mjs'
import { runScenario } from '../test-kit/studio-runner.mjs'
import scripts from '../test-kit/scenarios.json'
import { writeFileSync, mkdirSync, readFileSync, copyFileSync } from 'node:fs'
await init()
const { hash, read, pathFor } = await import('../apps/worker/data')
const { history } = await import('../apps/worker/scenarios')
const results = []
try {
  for (const s of scripts.filter((s) => !process.argv[2] || s.id === process.argv[2])) {
    const r: any = await runScenario(s, localAdapter(rpc))
    const entry = history().find((item) => item.runId === r.runId)
    const project = entry && read(entry.projectId)
    results.push({
      ...r,
      projectId: project?.id,
      started: entry?.started,
      finished: entry?.finished,
      version: 1,
      fixtureHash: project?.sources[0].hash,
    })
    if (project && r.status === 'passed' && ['S02', 'S03'].includes(r.id)) {
      const dir = root + '/examples'
      mkdirSync(dir, { recursive: true })
      for (const run of project.runs) {
        const name = Object.keys(run.manifest).find((key) => key.endsWith('.zip'))!
        copyFileSync(pathFor(project.id) + '/' + run.id + '/' + name, dir + '/' + name)
      }
    }
    console.log(
      r.id,
      r.status,
      r.durationMs,
      r.error || '',
      JSON.stringify(r.steps.flatMap((v: any) => v.checks.filter((c: any) => !c.pass))),
    )
    if (r.status !== 'passed') process.exitCode = 1
  }
  mkdirSync('docs/evidence', { recursive: true })
  writeFileSync(
    'docs/evidence/local.json',
    JSON.stringify(
      {
        date: new Date(),
        engine,
        workerHash: hash(readFileSync('apps/worker/service.ts')),
        profileHash: hash(
          JSON.stringify(
            [
              'apps/worker/render.ts',
              'apps/worker/sheet.ts',
              'apps/worker/print-page.ts',
              'apps/worker/print-png.ts',
              'packages/contracts/redwood.ts',
            ].map((file) => [file, hash(readFileSync(file))]),
          ),
        ),
        profile: sheetProfile,
        renderer: 'pdf-lib (vector PDF) and resvg (300 dpi PNG)',
        provider: 'fictional directory',
        parser: 'deterministic',
        results,
      },
      null,
      2,
    ),
  )
} finally {
  await close()
}
