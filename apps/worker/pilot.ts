import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, basename, dirname, resolve } from 'node:path'
import { unzipSync } from 'fflate'
import { z } from 'zod'
import { bundleName, type Project, type Run } from '../../packages/contracts'
import { isExample } from '../../packages/contracts/standards'
import { catalogue, wattlebend, extractPath } from '../../packages/training/catalogue'
import { check, create, hash, inspect, inspectPackage, pathFor, now, read, save } from './data'
import { assess, generate, planSchema, returnedReview } from './service'
import { requestWorkspace } from './db'
import { projectCommand } from './commands'

export type Broker = (op: string, payload: Record<string, unknown>) => Promise<any>
export type PilotInput = { method: 'GET' | 'POST'; route: string; body?: any; query: URLSearchParams }
type FileResult = { bytes: Uint8Array; type: string; name: string; download: boolean }
export class PilotProblem extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}
const uid = z.string().uuid()
const catalogueItem = catalogue.cases.find((c) => c.id === 'MN00')!
const surveyFile = 'docs/training/inputs/MN00_S2.gpkg'
const safeName = z
  .string()
  .trim()
  .min(1)
  .max(72)
  .regex(/^[\p{L}\p{N} ._&()'-]+$/u)
const projectInput = z
  .object({
    caseId: z.enum(['MN00', 'WB07']),
    name: safeName.optional(),
    lead: safeName.max(50).optional(),
    code: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,20}$/)
      .optional(),
  })
  .strict()
const verbs = new Set([
  'assess',
  'report',
  'generate',
  'plan',
  'archive',
  'refer',
  'comment',
  'decision',
  'accept',
  'trainingSurvey',
  'useSurvey',
])
const contentTypes: Record<string, string> = {
  png: 'image/png',
  pdf: 'application/pdf',
  zip: 'application/zip',
  csv: 'text/csv; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  json: 'application/json',
}

function trustedRecord(raw: string, pid?: string): Project {
  const p = JSON.parse(raw)
  uid.parse(p.id)
  check(
    ['MN00', 'WB07'].includes(p.caseId) && p.srid === 7850 && !p.studio && (!pid || p.id === pid),
    'Training record unavailable.',
  )
  return p
}
function hydrate(p: Project) {
  const dir = pathFor(p.id)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'project.json'), JSON.stringify(p), { flag: 'wx' })
  for (const s of p.sources) {
    if (s.info.correctedSurvey === 'S2') {
      const bytes = readFileSync(surveyFile)
      check(hash(bytes) === s.hash, 'Training survey changed.')
      writeFileSync(join(dir, uid.parse(s.id)), bytes, { flag: 'wx' })
    }
  }
}
function archiveName(r: Run) {
  const name = Object.keys(r.manifest).find((k) => k.endsWith('.zip'))
  check(name && /^[a-zA-Z0-9_.-]+\.zip$/.test(name), 'Archive unavailable.')
  return name
}
async function fetchArchive(p: Project, r: Run, db: Broker) {
  const b64 = await db('archive', { project: p.id, run: r.id })
  const zip = Buffer.from(b64, 'base64')
  check(
    zip.length <= 4200000 && hash(zip) === r.manifest[archiveName(r)],
    'Draft archive failed its integrity check.',
  )
  return zip
}
async function previousFiles(p: Project, r: Run, db: Broker) {
  const zip = await fetchArchive(p, r, db)
  const dir = join(pathFor(p.id), uid.parse(r.id))
  mkdirSync(dir)
  const items = unzipSync(zip)
  for (const [name, digest] of Object.entries(r.manifest)) {
    const bytes = name === archiveName(r) ? zip : items[name]
    check(
      /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,200}$/.test(name) && bytes && hash(bytes) === digest,
      'Earlier set failed its integrity check.',
    )
    writeFileSync(join(dir, name), bytes, { flag: 'wx' })
  }
}
async function getFile(
  p: Project,
  run: string,
  key: string,
  download: boolean,
  db: Broker,
): Promise<FileResult> {
  const r = p.runs.find((v) => v.id === run)
  check(r && Object.hasOwn(r.manifest, key), 'File unavailable.')
  const zip = await fetchArchive(p, r, db)
  const archive = key === archiveName(r)
  const bytes = archive ? zip : unzipSync(zip, { filter: (f) => f.name === key })[key]
  const type = contentTypes[key.split('.').at(-1)!]
  check(type && bytes && hash(bytes) === r.manifest[key], 'File unavailable.')
  return {
    bytes,
    type,
    name: archive ? bundleName(p, r, p.runs.indexOf(r) + 1) : key,
    download: archive || download,
  }
}

function checkPlan(x: any) {
  const plan = planSchema.parse(x)
  check(
    (!plan.standard || isExample(plan.standard)) &&
      !plan.site &&
      !plan.disturbance &&
      !plan.concept &&
      !plan.parcelIds &&
      plan.provider === 'available' &&
      ['A', 'B', 'C'].includes(plan.revision) &&
      plan.source === 'works_' + plan.revision.toLowerCase(),
    'Use the supplied fictional boundaries for this exercise.',
  )
  return plan
}

async function addSurvey(p: Project) {
  check(p.caseId === 'MN00', 'Corrected survey S2 is for Redwood Road only.')
  check(
    !p.sources.some((s) => s.info.correctedSurvey === 'S2'),
    'Training survey S2 is already available.',
  )
  const id = randomUUID(),
    name = 'MN00_S2.gpkg',
    file = join(pathFor(p.id), id)
  const data = readFileSync(surveyFile)
  writeFileSync(file, data, { flag: 'wx' })
  const info = await inspect(file, name, p.plan.revision)
  const source = { name, id, hash: hash(data), info, date: now() }
  await inspectPackage(p, source)
  check(info.correctedSurvey === 'S2', 'The training survey could not be verified.')
  p.sources.push(source)
  return save(p, 'Inspected training survey S2')
}

// Only request types explicitly supported for invited synthetic exercises
// reach this handler. No desktop routes, operator actions or raw uploads.
export async function pilotRequest(
  input: PilotInput,
  db: Broker,
): Promise<{ json: unknown } | { file: FileResult }> {
  const { route, method, query, body: x } = input
  if (route === '/projects' && method === 'GET') {
    const directory = await db('directory', {})
    const projects = (directory.projects as string[]).map((raw) => trustedRecord(raw))
    const canRead = directory.inbox === true
    return {
      json: {
        engine: 'Supabase PostgreSQL',
        cases: [catalogueItem, wattlebend],
        projects,
        ...(canRead ? { inbox: true, pending: directory.pending } : {}),
      },
    }
  }
  if (route === '/enquiries/pending' && method === 'GET') {
    const status = z.object({
      pending: z.number().int().nonnegative(),
      latest: z.number().int().nonnegative(),
    })
    return { json: status.parse(await db('pending', {})) }
  }
  if (route === '/enquiries' && method === 'GET') {
    const offset = z.coerce
      .number()
      .int()
      .min(0)
      .max(1000000)
      .parse(query.get('offset') || 0)
    return { json: await db('inbox', { contacted: query.get('contacted') === 'yes', offset }) }
  }
  if (route === '/enquiries' && method === 'POST') {
    const form = z
      .union([
        z.object({ id: uid, contacted: z.boolean() }).strict(),
        z.object({ id: uid, confirm: z.literal(true) }).strict(),
      ])
      .parse(x)
    const result = await db('contacted' in form ? 'contacted' : 'erase', form)
    if (result?.updated !== true)
      throw new PilotProblem(409, 'The enquiry changed. Refresh to see the current list.')
    return { json: { updated: true } }
  }
  const job = /^\/jobs\/([a-f0-9-]{36})$/.exec(route)
  const link = /^\/p\/([a-f0-9-]{36})(?:\/([A-Za-z]+)(?:\/([a-f0-9-]{36})\/([\w.-]+))?)?$/.exec(route)
  const creating = route === '/projects' && method === 'POST'
  if (!creating && !job && !link)
    throw new PilotProblem(404, 'This route is not available in the training workspace.')
  const id = creating ? randomUUID() : uid.parse(job ? query.get('project') : link?.[1])
  const p = creating ? null : trustedRecord(await db('open', { project: id }), id)
  const cmd = link?.[2]
  if (method === 'GET' && p) {
    if (job) {
      const r = p.runs.find((v) => v.id === job[1])
      if (!r)
        throw new PilotProblem(
          404,
          'No draft was saved for this request. Check Drafts before trying again.',
        )
      return { json: { id: r.id, status: 'Ready', project: id } }
    }
    if (!cmd) return { json: p }
    if (cmd === 'text') return { json: { text: readFileSync(extractPath(p.caseId), 'utf8') } }
    if (cmd === 'file' && link?.[3] && link[4])
      return { file: await getFile(p, link[3], link[4], query.has('download'), db) }
  }
  if (method !== 'POST' || (!creating && (!cmd || !verbs.has(cmd) || link?.[3])))
    throw new PilotProblem(404, 'This action is not available in the training workspace.')
  const directory = await mkdtemp(join(tmpdir(), 'mapnow-pilot-'))
  try {
    return await requestWorkspace.run(
      {
        directory,
        measure: (features, srid, complete) => db('analyse', { project: id, features, srid, complete }),
      },
      async () => {
        if (creating) {
          const { caseId, name, lead, code } = projectInput.parse(x)
          const sample = create(
            caseId,
            {
              name: name || (caseId === 'WB07' ? 'Wattlebend' : 'Redwood Road'),
              lead: lead || 'Pilot consultant',
              code,
            },
            false,
            id,
          )
          await db('create', { project: id, state: JSON.stringify(sample) })
          return { json: sample }
        }
        check(p && cmd && x && typeof x === 'object')
        hydrate(p)
        const version = p.version
        if (cmd === 'generate' || cmd === 'assess' || cmd === 'plan') checkPlan(x.plan)
        if (cmd === 'report' || cmd === 'assess') return { json: await projectCommand(p, cmd, x) }
        if (cmd === 'generate') {
          const key = uid.parse(x.id)
          const previous = p.runs.find((r) => r.id === key)
          if (previous) {
            check(
              JSON.stringify(previous.plan) === JSON.stringify(checkPlan(x.plan)),
              'Conflicting retry.',
            )
            return { json: { id: key, project: id, status: 'Ready' } }
          }
        }
        check(!p.archived || cmd === 'archive', 'Restore this project first.')
        if (version !== x.version)
          throw new PilotProblem(409, 'The project changed. Reopen it before continuing.')
        if (cmd === 'generate') {
          if (p.runs.length >= 16)
            throw new PilotProblem(409, 'This exercise has 16 saved sets. Start a new sample.')
          const plan = checkPlan(x.plan)
          const task = returnedReview(p, plan, uid.optional().parse(x.reviewId))
          const previous = p.runs.at(-1)
          if (previous) await previousFiles(p, previous, db)
          const a = await assess(p, plan)
          check(
            a.eligible.length && (!a.held.length || x.allowPartial === true),
            'Confirm the listed omissions first.',
          )
          const r = await generate(p, plan, undefined, x.id, task?.id)
          const archive = readFileSync(join(pathFor(id), r.id, archiveName(r)))
          if (archive.length > 4200000)
            throw new PilotProblem(413, 'This set is too large. Select fewer figures and try again.')
          await db('save', {
            project: id,
            version,
            state: JSON.stringify(p),
            run: r.id,
            archive: archive.toString('base64'),
          })
          return { json: { id: r.id, project: id, status: 'Ready' } }
        }
        if (cmd === 'trainingSurvey') await addSurvey(p)
        else await projectCommand(p, cmd, x)
        const result = read(id)
        await db('save', { project: id, version, state: JSON.stringify(result) })
        return { json: result }
      },
    )
  } finally {
    // mkdtemp created this request's private, unique scratch directory.
    if (
      dirname(resolve(directory)) === resolve(tmpdir()) &&
      /^mapnow-pilot-[a-zA-Z0-9]{6}$/.test(basename(directory))
    )
      await rm(directory, { recursive: true, force: true })
  }
}
