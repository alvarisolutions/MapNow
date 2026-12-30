import { z } from 'zod'
import type { Project } from '../../packages/contracts'
import { check, report, hash, save, now } from './data'
import { assess, planSchema, refer, useSource } from './service'

// Keep the existing decision identity even when extra display fields are added.
const matchKey = ({
  start,
  end,
  match,
  context,
}: {
  start: number
  end: number
  match: string
  context: string
}) => hash(JSON.stringify({ start, end, match, context }))

// Both transports use the same project rules. Generation has its own lifecycle
// (local queue or atomic hosted publish), so never accept a posted run here.
export async function projectCommand(p: Project, cmd: string, x: any) {
  if (cmd === 'assess')
    return await assess(
      p,
      planSchema.parse(x.plan),
      x.old ? p.runs.find((r) => r.id === x.old) : undefined,
    )
  if (cmd === 'report') {
    const extract = z.string().max(50000).parse(x.text)
    const result = report(
      extract,
      p.runs.find((r) => r.id === x.run),
      p.runs.find((r) => r.id === x.old),
    )
    return {
      ...result,
      hits: result.hits.map((h) => ({
        ...h,
        decision: p.decisions[x.run + '-' + matchKey(h)],
      })),
    }
  }
  check(!p.studio || cmd === 'archive', 'Test Studio owns this project')
  check(p.version === x.version, 'Project has changed. Reload and try again.')
  check(cmd === 'archive' || !p.archived)
  const run = p.runs.find((r) => r.id === x.run)
  const message = () => z.string().trim().min(1).max(500).parse(x.message)
  switch (cmd) {
    case 'useWorks':
    case 'useSurvey':
      return await useSource(p, z.string().uuid().parse(x.sourceId), cmd === 'useSurvey')
    case 'plan': {
      const plan = planSchema.parse(x.plan)
      check(plan.provider === p.plan.provider)
      await assess(p, plan)
      p.plan = plan
      return save(p, 'Updated draft request')
    }
    case 'archive':
      p.archived = !p.archived
      return save(p, p.archived ? 'Archived' : 'Restored')
    case 'refer':
      check(run)
      refer(p, run, z.enum(['F01', 'F02', 'F03', 'F04', 'F05']).parse(x.figure), message())
      return p
    case 'comment': {
      const task = p.tasks.find((t) => t.id === x.task)
      check(task)
      task.events.push(now() + ' · ' + message())
      task.state = x.return === true ? 'Returned for rerun' : 'In review'
      return save(p, 'Review updated')
    }
    case 'decision':
      check(run && ['Update needed', 'Historical', 'Unrelated', 'Reviewed'].includes(x.decision))
      p.decisions[run.id + '-' + matchKey(x.match)] = x.decision
      return save(p, 'Report match · ' + x.decision)
    case 'accept':
      check(run && run.ready.length && run === p.runs.at(-1) && !run.held.length && x.confirm === true)
      if (!p.accepted.includes(run.id)) p.accepted.push(run.id)
      return save(p, 'Accepted for internal drafting · ' + run.id)
    default:
      throw Error('Unknown operation')
  }
}
