import { randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync, mkdirSync, readdirSync } from 'node:fs'
import { assess, generate, refer } from './service'
import {
  check,
  fixtures,
  create,
  save,
  read,
  search,
  inspect,
  register,
  report,
  hash,
  pathFor,
  now,
} from './data'
import { root, analyse } from './db'
import { ids, propose, type Project, type Assessment } from '../../packages/contracts'
import { trainingName } from '../../packages/contracts/redwood'
import scripts from '../../test-kit/scenarios.json'
import { compareChecks, validateScenario } from '../../test-kit/studio-runner.mjs'
import { unzipSync } from 'fflate'
for (const script of scripts) validateScenario(script)
const dir = root + '/scenarios'
mkdirSync(dir, { recursive: true })
function result(p: Project, r: Assessment) {
  const count = (key: string) => new Set(p.layers[key]?.map((f) => f.properties.class_code)).size
  const provider = p.plan.provider
  const ready = 'ready' in r ? r.ready : []
  return {
    result: { ready, eligible: r.eligible, held: r.held, reason: r.holds[r.held[0]] },
    areas: r.areas,
    changes: r.changes,
    reference: p.reference,
    layers: {
      wetlandClassCount: count('wetlands'),
      conditionClassCount: count('vegetation'),
      surveyExtentShown: r.eligible.includes('F04') && !!p.layers.survey_extent,
      parcelCount: p.layers.parcels?.length,
      sourceSrid: p.srid,
      analysisSrid: p.srid,
      watercourseClasses: count('drainage'),
      coastalPlainWetlands: !!p.layers.wetlands,
      wetlandCount:
        provider === 'timeout' ? null : provider === 'complete_empty' ? 0 : p.layers.wetlands?.length,
      qualifiedAbsence: provider === 'complete_empty',
    },
  }
}
function bind(p: Project, rev: string) {
  const layer = 'works_' + rev.toLowerCase()
  check(p.layers[layer])
  p.plan.revision = rev
  p.plan.source = layer
}
export async function perform(p: Project, action: string, i: any) {
  check(p.studio && !p.archived, 'Synthetic scope required')
  const r = p.runs.at(-1)!
  const file = i.file ? fixtures + '/' + i.file : ''
  switch (action) {
    case 'prepare':
      bind(p, i.revision)
      if (i.approvedTestSrid) check(p.srid === i.approvedTestSrid)
      if (i.mapLot && i.recordLot !== i.mapLot) p.plan.basis = ''
      if (i.omit?.includes('survey_extent')) p.plan.survey = false
      p.plan.parcelIds = i.parcelIds
      p.reference = {
        instrument: i.reference,
        dossier: i.dossier,
        decisionM2: i.historicalDecisionM2,
        separateFromCalculation: i.historicalDecisionM2 != null,
      }
      save(p, 'Bound test evidence')
      return { bindings: p.plan }
    case 'manual':
      check(p.layers[i.layer])
      bind(p, i.layer.split('_')[1].toUpperCase())
      save(p, 'Confirmed manual layer')
      return { bindings: { ...p.plan, ai: false } }
    case 'interpret':
      return { proposal: propose(i.text, p.plan, i.duplicateRevision) }
    case 'validate':
      return result(p, await assess(p, p.plan))
    case 'confirmTestBoundary':
      p.plan.basis = i.basis
      p.plan.source = i.disturbance
      save(p, 'Test boundary confirmation')
      return result(p, await assess(p, p.plan))
    case 'generate':
    case 'revise':
    case 'editTitle': {
      if (action === 'revise') bind(p, i.revision)
      if (i.figures) p.plan.figures = i.figures === 'all' ? ids : i.figures
      const plan = structuredClone(p.plan)
      // Only the scripted title in Test Studio comes from the original exercise.
      // Preserve its source and keep manually entered titles outside this path.
      if (action === 'editTitle')
        plan.layouts[i.figure as keyof typeof plan.layouts] = { title: trainingName(i.title) }
      return result(p, await generate(p, plan, i.figure))
    }
    case 'mockProvider':
      p.plan.provider = i.state
      save(p, 'Test source changed')
      return {
        provider: { state: p.plan.provider },
        rights: { printWetlands: p.plan.provider !== 'print_denied' },
      }
    case 'refer': {
      const t = refer(p, r, i.figure, 'Please review ' + r.holds[i.figure as keyof typeof r.holds])
      return { task: { ...t, hasEvidence: !!r.holds[t.figure] && !!r.shapes.gap, externalSent: false } }
    }
    case 'checkReport':
      return {
        report: report(
          file ? readFileSync(file, 'utf8') : '',
          r,
          p.runs.at(-2),
          i.metric === 'historical_decision',
        ),
      }
    case 'search':
      return { search: { count: search(i).length, autoSelected: false } }
    case 'chooseParcel': {
      const c = search({}).find((c) => c.id === i.candidateId && c.caseId === p.caseId)
      check(c)
      const f = p.layers.parcels.find((f) => f.properties.fid === c.fid)!
      p.plan.site = f.geometry
      p.plan.basis = c.id
      save(p, 'Selected sample parcel')
      return { site: { confirmed: !!p.plan.basis, areaM2: (await assess(p, p.plan)).areas.siteM2 } }
    }
    case 'draw': {
      check(i.srid === p.srid)
      const ring = structuredClone(i.ring)
      const stack = [structuredClone(ring)]
      ring[1][0] += 1
      const restored = i.testUndo ? stack.pop() : ring
      const geometry = { type: 'Polygon', coordinates: [restored] }
      const a = await analyse([{ role: 'works', geometry }], p.srid)
      p.plan.disturbance = geometry
      p.plan.concept = true
      save(p, 'Recorded concept drawing')
      return {
        drawing: {
          areaM2: a.areas.worksM2,
          undoRestored: JSON.stringify(restored) === JSON.stringify(i.ring),
          quantitativeApproval: !p.plan.concept,
        },
      }
    }
    case 'import': {
      const info = await inspect(file, i.file, i.expectedRevision)
      p.sources.push({
        id: randomUUID(),
        name: i.file,
        hash: hash(readFileSync(file)),
        info,
        date: now(),
      })
      save(p, 'Inspected ' + i.file)
      return { import: info }
    }
    case 'register':
      return { registration: register(readFileSync(file, 'utf8'), i.testThresholdM) }
    case 'export': {
      check(!r.held.length || i.allowPartial)
      const key = Object.keys(r.manifest).find((k) => k.endsWith('.zip'))!
      const zip = readFileSync(pathFor(p.id) + '/' + r.id + '/' + key)
      check(hash(zip) === r.manifest[key])
      const bytes = unzipSync(zip),
        names = Object.keys(bytes)
      const manifest = JSON.parse(Buffer.from(bytes['manifest.json']).toString())
      const raw = Buffer.from(bytes['areas.csv'])
        .toString()
        .split('\r\n')
        .find((l) => l.startsWith('overlapM2,'))
        ?.split(',')[1]
      const omissions = Object.keys(manifest.omissions)
      return {
        package: {
          draft: manifest.mark.includes('INTERNAL DRAFT'),
          complete: !omissions.length,
          sheets: names.filter((k) => k.endsWith('_DRAFT.pdf')).length,
          pngCount: names.filter((k) => k.endsWith('.png')).length,
          hasCsv: names.includes('areas.csv'),
          hasLog: names.includes('change-log.txt'),
          hasManifest: !!manifest,
          overlapM2: raw ? Number(raw) : null,
          omissions,
        },
      }
    }
    default:
      throw Error('Unknown action')
  }
}
const pending = new Map<string, Promise<any>>()
const persist = (s: any) => {
  const file = dir + '/' + s.runId + '.json'
  writeFileSync(file + '.tmp', JSON.stringify(s))
  renameSync(file + '.tmp', file)
}
export function history() {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(dir + '/' + f, 'utf8')))
    .sort((a, b) => b.started.localeCompare(a.started))
}
export async function rpc(name: string, x: any): Promise<any> {
  if (name === 'begin_scenario') {
    const s = scripts.find((s) => s.id === x.scenarioId && s.caseId === x.caseId)
    check(s && x.version === 1 && typeof x.requestId === 'string')
    const prior = history().find((e) => e.request === x.requestId)
    if (prior) {
      check(prior.scenarioId === s.id)
      return prior
    }
    const p = create(s.caseId, {}, true)
    const run = {
      kind: 'synthetic',
      projectId: p.id,
      scenarioId: s.id,
      caseId: s.caseId,
      version: 1,
      runId: randomUUID(),
      request: x.requestId,
      started: now(),
      steps: [],
      status: 'running',
    }
    persist(run)
    return run
  }
  check(x.kind === 'synthetic' && /^[a-f0-9-]{36}$/.test(x.runId))
  const run = JSON.parse(readFileSync(dir + '/' + x.runId + '.json', 'utf8'))
  check(run.projectId === x.projectId)
  const p = read(run.projectId)
  check(p.studio && !p.archived)
  const scope = { kind: run.kind, projectId: run.projectId, runId: run.runId }
  const s = scripts.find((s) => s.id === run.scenarioId)!
  if (name === 'finish_scenario') {
    if (!run.finalised) {
      const failed = run.steps.some(
        (v: any, j: number) =>
          v.state === 'observed' &&
          compareChecks(s.steps[j].checks, v.observed).some((c: any) => !c.pass),
      )
      const complete =
        run.steps.length === s.steps.length && run.steps.every((v: any) => v.state === 'observed')
      run.status = failed
        ? 'failed'
        : x.clientStatus === 'passed' && complete
          ? 'passed'
          : ['blocked', 'cancelled', 'error'].includes(x.clientStatus)
            ? x.clientStatus
            : 'error'
      run.finalised = true
      run.finished = now()
      persist(run)
    }
    return { ...scope, finalised: true, status: run.status }
  }
  const index = x.stepIndex - 1,
    step = s.steps[index]
  check(Number.isInteger(x.stepIndex) && step && ['start_scenario_step', 'get_test_step'].includes(name))
  if (run.steps[index]) return run.steps[index]
  check(
    !run.finalised && run.steps.length === index && run.steps.every((v: any) => v.state === 'observed'),
  )
  const packet = { ...scope, stepIndex: x.stepIndex, action: step.action }
  if (pending.has(run.runId)) return { ...packet, state: 'running' }
  check(name === 'start_scenario_step')
  const work = perform(p, step.action, structuredClone(step.input))
    .then((observed) => ({ ...packet, observed, evidenceId: randomUUID(), state: 'observed' }))
    .catch((e) => {
      console.error(e.message)
      return { ...packet, state: 'error', message: e.message }
    })
  pending.set(run.runId, work)
  try {
    const observation = await work
    const latest = JSON.parse(readFileSync(dir + '/' + run.runId + '.json', 'utf8'))
    if (!latest.finalised) {
      run.steps.push(observation)
      persist(run)
    }
    return observation
  } finally {
    pending.delete(run.runId)
  }
}
