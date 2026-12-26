import express from 'express'
import { randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { z } from 'zod'
import { init, root, engine } from './db'
import {
  projects,
  read,
  save,
  create,
  hash,
  pathFor,
  fixtures,
  check,
  now,
  search,
  report,
  inspect,
  inspectPackage,
} from './data'
import { history, rpc } from './scenarios'
import { generate, assess, refer, planSchema, returnedReview, useSource } from './service'
import catalogue from '../../test-kit/fixtures/catalogue.json'
import { bundleName, type Plan } from '../../packages/contracts'
const app = express()
app.disable('x-powered-by')
const port = Number(process.env.PORT || 5173)
const prod = process.argv.includes('--production')
await init()
if (!projects().some((p) => !p.studio)) create('MN00', { name: 'Example Road' })
app.use((req, res, next) => {
  const hosts = ['127.0.0.1:' + port, 'localhost:' + port]
  if (
    !hosts.includes(req.headers.host || '') ||
    (req.headers.origin && !hosts.some((h) => req.headers.origin === 'http://' + h)) ||
    req.headers['sec-fetch-site'] === 'cross-site'
  )
    return res.sendStatus(403)
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
  })
  if (req.method === 'POST' && req.headers['x-mapnow'] !== 'local') return res.sendStatus(403)
  if (prod)
    res.set(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; object-src 'none'; frame-ancestors 'none'",
    )
  next()
})
app.use(express.json({ limit: '2mb' }))
app.get('/api/projects', (_req, res) =>
  res.json({
    engine,
    projects: projects()
      .filter((p) => !p.studio)
      .sort((a, b) => b.date.localeCompare(a.date)),
    cases: catalogue.cases,
  }),
)
app.get('/api/studio', (_req, res) => res.json(history()))
app.post('/api/rpc/:name', async (req, res) => res.json(await rpc(req.params.name, req.body)))
app.post('/api/search', (req, res) => res.json(search(req.body)))
app.post('/api/projects', (req, res) => {
  const { caseId, name, code, lead, parcelIds } = z
    .object({
      caseId: z.string(),
      code: z
        .string()
        .regex(/^[a-zA-Z0-9_-]{1,20}$/)
        .optional(),
      name: z.string().trim().min(1).max(80).optional(),
      lead: z.string().trim().min(1).max(50).optional(),
      parcelIds: z.array(z.string()).optional(),
    })
    .parse(req.body)
  const candidates = search({}).filter((c) => parcelIds?.includes(c.id) && c.caseId === caseId)
  if (parcelIds)
    check(
      candidates.length && candidates.length === parcelIds.length,
      'Select parcels in a single test area',
    )
  const p = create(caseId, { name, code, lead })
  if (parcelIds) {
    const polys = candidates.map(
      (c) => p.layers.parcels.find((f) => f.properties.fid === c.fid)!.geometry.coordinates,
    )
    p.plan.site = { type: 'MultiPolygon', coordinates: polys }
    p.plan.parcelIds = parcelIds
    p.plan.basis = ''
    save(p, 'Selected candidate parcels')
  }
  res.json(p)
})
app.get('/api/p/:id', (req, res) => res.json(read(req.params.id)))
app.get('/api/p/:id/text', (req, res) => {
  const p = read(req.params.id),
    file = fixtures + '/' + p.caseId + '/extract.txt'
  res.json({ text: existsSync(file) ? readFileSync(file, 'utf8') : '' })
})
app.get('/api/p/:id/file/:run/:key', (req, res) => {
  const { id, run, key } = req.params,
    p = read(id),
    r = p.runs.find((r) => r.id === run)
  check(r && Object.hasOwn(r.manifest, key), 'File unavailable')
  if (p.plan.provider === 'print_denied' && r.ready.includes('F03'))
    check(/_F0[1245]_/.test(key), 'Wetland print rights withdrawn')
  const file = pathFor(id) + '/' + r.id + '/' + key
  const bytes = readFileSync(file)
  check(hash(bytes) === r.manifest[key], 'Checksum mismatch')
  if (key.endsWith('.zip')) res.attachment(bundleName(p, r, p.runs.indexOf(r) + 1))
  else if (req.query.download) res.attachment(key)
  res.type(key.split('.').at(-1)!).send(bytes)
})
const jobs = root + '/jobs'
mkdirSync(jobs, { recursive: true })
type Job = {
  id: string
  project: string
  version: number
  plan: Plan
  reviewId?: string
  status: string
  message?: string
  key: string
  started: string
}
const jobFile = (id: string) => jobs + '/' + z.string().uuid().parse(id) + '.json'
function store(job: Job) {
  const file = jobFile(job.id)
  writeFileSync(file + '.tmp', JSON.stringify(job))
  renameSync(file + '.tmp', file)
}
function load(id: string): Job {
  return JSON.parse(readFileSync(jobFile(id), 'utf8'))
}
let tail = Promise.resolve()
function enqueue(job: Job) {
  tail = tail.then(async () => {
    try {
      const p = read(job.project)
      if (!p.runs.some((r) => r.id === job.id)) {
        check(
          !p.archived && p.version === job.version,
          'Project changed. Check the new version and try again.',
        )
        job.status = 'Checking inputs'
        store(job)
        await assess(p, job.plan)
        job.status = 'Rendering and checking sheets'
        store(job)
        await generate(p, job.plan, undefined, job.id, job.reviewId)
      }
      job.status = 'Ready'
    } catch (e: any) {
      job.status = 'Failed'
      job.message = e.message
    }
    store(job)
  })
}
for (const f of readdirSync(jobs).filter((f) => f.endsWith('.json'))) {
  const job = load(f.slice(0, -5))
  if (!['Ready', 'Failed'].includes(job.status)) enqueue(job)
}
app.get('/api/jobs/:id', (req, res) => res.json(load(req.params.id)))
app.post(
  '/api/p/:id/upload',
  express.raw({ type: 'application/octet-stream', limit: '12mb' }),
  async (req, res) => {
    const p = read(req.params.id)
    check(
      !p.archived && !p.studio && p.version === Number(req.query.version) && Buffer.isBuffer(req.body),
    )
    const name = z
      .string()
      .regex(/^[\w .()_-]{1,128}$/)
      .parse(req.query.name)
    const id = randomUUID(),
      file = pathFor(p.id) + '/' + id
    writeFileSync(file, req.body, { flag: 'wx' })
    const info = await inspect(file, name, p.plan.revision)
    const source = { name, id, info, hash: hash(req.body), date: now() }
    if (name.toLowerCase().endsWith('.gpkg')) await inspectPackage(p, source)
    p.sources.push(source)
    res.json(save(p, 'Inspected ' + name))
  },
)
app.post('/api/p/:id/:cmd', async (req, res) => {
  const p = read(req.params.id),
    x = req.body,
    cmd = req.params.cmd
  if (cmd === 'assess')
    return res.json(
      await assess(p, planSchema.parse(x.plan), x.old ? p.runs.find((r) => r.id === x.old) : undefined),
    )
  if (cmd === 'report') {
    const extract = z.string().max(50000).parse(x.text)
    const result = report(
      extract,
      p.runs.find((r) => r.id === x.run),
      p.runs.find((r) => r.id === x.old),
    )
    return res.json({
      ...result,
      hits: result.hits.map((h) => ({
        ...h,
        decision: p.decisions[x.run + '-' + hash(JSON.stringify(h))],
      })),
    })
  }
  check(!p.studio || cmd === 'archive', 'Test Studio owns this project')
  if (cmd === 'generate' && existsSync(jobFile(x.id))) {
    const existing = load(x.id)
    check(
      existing.project === p.id &&
        existing.key === hash(JSON.stringify(x.plan)) &&
        existing.reviewId === x.reviewId,
      'Conflicting retry',
    )
    return res.json(existing)
  }
  check(p.version === x.version, 'Project has changed. Reload and try again.')
  check(cmd === 'archive' || !p.archived)
  const run = p.runs.find((r) => r.id === x.run)
  const message = () => z.string().trim().min(1).max(500).parse(x.message)
  switch (cmd) {
    case 'generate': {
      const plan = planSchema.parse(x.plan)
      const task = returnedReview(p, plan, z.string().uuid().optional().parse(x.reviewId))
      const a = await assess(p, plan)
      check(
        a.eligible.length && (!a.held.length || x.allowPartial),
        'Confirm the listed omissions first',
      )
      const job: Job = {
        id: z.string().uuid().parse(x.id),
        project: p.id,
        version: p.version,
        plan,
        reviewId: task?.id,
        status: 'Queued',
        key: hash(JSON.stringify(x.plan)),
        started: now(),
      }
      store(job)
      enqueue(job)
      return res.json(job)
    }
    case 'useWorks':
    case 'useSurvey':
      return res.json(await useSource(p, z.string().uuid().parse(x.sourceId), cmd === 'useSurvey'))
    case 'plan': {
      const plan = planSchema.parse(x.plan)
      check(plan.provider === p.plan.provider)
      await assess(p, plan)
      p.plan = plan
      return res.json(save(p, 'Updated draft request'))
    }
    case 'archive':
      p.archived = !p.archived
      return res.json(save(p, p.archived ? 'Archived' : 'Restored'))
    case 'refer':
      check(run)
      refer(p, run, x.figure, message())
      return res.json(p)
    case 'comment': {
      const task = p.tasks.find((t) => t.id === x.task)
      check(task)
      task.events.push(now() + ' · ' + message())
      task.state = x.return ? 'Returned for rerun' : 'In review'
      return res.json(save(p, 'Review updated'))
    }
    case 'decision':
      check(run && ['Update needed', 'Historical', 'Unrelated', 'Reviewed'].includes(x.decision))
      p.decisions[
        run.id +
          '-' +
          hash(
            JSON.stringify({
              start: x.match.start,
              end: x.match.end,
              match: x.match.match,
              context: x.match.context,
            }),
          )
      ] = x.decision
      return res.json(save(p, 'Report match · ' + x.decision))
    case 'accept':
      check(run && run.ready.length && run === p.runs.at(-1) && !run.held.length && x.confirm === true)
      if (!p.accepted.includes(run.id)) p.accepted.push(run.id)
      return res.json(save(p, 'Accepted for internal drafting · ' + run.id))
    default:
      throw Error('Unknown operation')
  }
})
app.use('/api', (_req, res) => res.sendStatus(404))
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(400).json({
    message: err instanceof z.ZodError ? 'Check the form values.' : String(err.message).slice(0, 250),
  })
})
if (prod) {
  app.use(express.static('dist'))
  app.get('/{*path}', (_req, res) => res.sendFile(resolve('dist/index.html')))
} else {
  const { createServer } = await import('vite')
  const vite = await createServer({
    server: { middlewareMode: true, hmr: { host: '127.0.0.1', port: port + 1 } },
    appType: 'spa',
  })
  app.use(vite.middlewares)
}
app.listen(port, '127.0.0.1', () => console.log('MapNow synthetic workspace · http://127.0.0.1:' + port))
