import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { init, query } from './db'
import { read, check, create, pathFor } from './data'
import { perform } from './scenarios'
import scripts from '../../test-kit/scenarios.json'
import { compareChecks } from '../../test-kit/studio-runner.mjs'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
// Single local SQL coordinator. Atomic lease assignment and fenced evidence publication.
const allowed = `ex.status='running' and p.kind='synthetic' and m.active and m.test_operator
and coalesce(m.expires>now(),true) and coalesce(pm.expires>now(),true)
and pm.capability in ('lead','consultant') and ex.created_at>now()-interval '24h'`
const scope = `private.executions ex join private.project_members pm using (org_id,project_id,actor)
 join private.members m using (org_id,actor)
 join app.projects p on p.id=ex.project_id and p.org_id=ex.org_id`
export async function processOne() {
  const lease = randomUUID()
  const job = await query(
    `with next as (
 select st.execution,st.idx,ex.scenario_id,ex.project_id
 from ${scope} join private.steps st on st.execution=ex.id
 where ${allowed} and (st.state='queued' or (st.state='running' and st.expires<=now()))
 order by ex.created_at limit 1 for update of st skip locked)
 update private.steps s set state='running',lease=$1,expires=now()+interval '120 seconds'
 from next n where n.execution=s.execution and n.idx=s.idx returning n.*,s.action`,
    [lease],
  )
  if (!job) return false
  let result: any,
    passed = false,
    state = 'error'
  try {
    const s = scripts.find((s) => s.id === job.scenario_id)!
    const step = s.steps[job.idx - 1]
    check(step.action === job.action)
    const id = job.project_id
    let p
    if (existsSync(pathFor(id) + '/project.json')) p = read(id)
    else {
      check(job.idx === 1)
      p = create(s.caseId, {}, true, id)
    }
    check(p.studio && p.caseId === s.caseId && !p.archived)
    result = await perform(p, step.action, structuredClone(step.input))
    passed = compareChecks(step.checks, result).every((c: any) => c.pass)
    state = 'observed'
  } catch (e: any) {
    console.error(job.scenario_id, job.idx, e.message)
  }
  await query(
    `update private.steps st set result=$1::jsonb,passed=$2,state=$3,evidence_id=$4 from ${scope}
 where st.execution=ex.id and ${allowed} and st.lease=$5 and st.expires>now() and st.state='running'`,
    [JSON.stringify(result ?? null), passed, state, randomUUID(), lease],
  )
  return true
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  check(process.env.MAPNOW_DATABASE_URL, 'Use a dedicated local synthetic PostgreSQL database')
  await init()
  while (true) if (!(await processOne())) await delay(500)
}
