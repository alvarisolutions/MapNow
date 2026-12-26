import { useEffect, useRef, useState } from 'react'
import {
  Play,
  RotateCcw,
  Download,
  ChevronRight,
  Square,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react'
import { localAdapter } from '../../packages/scenarios/local.mjs'
import { runScenario } from '../../test-kit/studio-runner.mjs'
import scenarios from '../../test-kit/scenarios.json'
import { type Project, hectares, figures, date, type Assessment } from '../../packages/contracts'
import { titleCase } from '../../packages/contracts/layers'
import { api, error, link, go, download } from './common'
import { MapCanvas } from './Map'
import catalogue from '../../test-kit/fixtures/catalogue.json'
export function Studio({ engine }: { engine: string }) {
  const [id, select] = useState('S02'),
    [query, filter] = useState(''),
    [past, log] = useState<any[]>([])
  const [active, setActive] = useState(false),
    [results, update] = useState<any[]>([]),
    [events, record] = useState<any[]>([])
  const [p, set] = useState<Project>(),
    [preview, assess] = useState<Assessment>(),
    [step, show] = useState<any>()
  const next = useRef<(() => void) | null>(null),
    control = useRef<AbortController | null>(null)
  const s = scenarios.find((s) => s.id === id)!,
    info = catalogue.cases.find((c) => c.id === s.caseId)!
  const latest = past.find((r) => r.scenarioId === id && r.finalised)
  const report = results.find((t) => t.id === id),
    r = p?.runs.at(-1),
    task = p?.tasks.at(-1)
  function cancel() {
    control.current?.abort()
    next.current?.()
    next.current = null
  }
  useEffect(() => {
    api('/studio').then(log).catch(error)
    return cancel
  }, [])
  function reset(k: string) {
    select(k)
    record([])
    set(undefined)
    assess(undefined)
    show(undefined)
    update([])
  }
  async function execute(mode: string) {
    const ac = new AbortController()
    control.current = ac
    setActive(true)
    update([])
    const all = []
    try {
      for (const script of mode === 'all' ? scenarios : [s]) {
        if (ac.signal.aborted) break
        select(script.id)
        record([])
        set(undefined)
        assess(undefined)
        let projectId = ''
        const started = new Date()
        const result: any = await runScenario(
          script,
          localAdapter((name: string, payload: any) => api('/rpc/' + name, payload)),
          {
            signal: ac.signal,
            beforeStep: async (e: any) => {
              projectId = e.projectId
              if (mode === 'guided') {
                const project = await api('/p/' + projectId)
                set(project)
                if (ac.signal.aborted) return
                await new Promise<void>((resolve) => {
                  next.current = resolve
                  show(e)
                })
                show(undefined)
              }
            },
            onEvent: async (e: any) => {
              const project = await api('/p/' + projectId)
              set(project)
              const a = await api('/p/' + projectId + '/assess', { plan: project.plan })
              assess(a)
              record((rows) => [...rows, e])
            },
          },
        )
        all.push({
          ...result,
          started,
          projectId,
          version: 1,
          engine,
          parser: 'Local rules',
          sources: 'Synthetic kit',
          renderer: 'resvg',
        })
        update([...all])
      }
      log(await api('/studio'))
    } catch (e) {
      error(e)
    } finally {
      setActive(false)
      show(undefined)
    }
  }
  const text = active ? 'Running' : report ? titleCase(report.status) : 'Ready'
  return (
    <div className="studio">
      <aside className="scroll">
        <h2>Test Studio</h2>
        <input
          placeholder="Search examples"
          aria-label="Search examples"
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
        {scenarios
          .filter((item) =>
            (item.id + item.title + item.caseId).toLowerCase().includes(query.toLowerCase()),
          )
          .map((item) => (
            <button
              disabled={active}
              key={item.id}
              data-testid={'scenario-' + item.id}
              className={'script ' + (id === item.id ? 'active' : '')}
              onClick={() => reset(item.id)}
            >
              <span>{item.id}</span>
              {item.title}
              {past.find((r) => r.scenarioId === item.id)?.status === 'passed' && <CheckCircle2 />}
            </button>
          ))}
      </aside>
      <main className="scroll">
        <div className="row between wrap">
          <span className="badge warn">Synthetic test project</span>
          <span className="tiny">{engine} · PostGIS · Local rules · Test providers</span>
        </div>
        <h1>
          {s.id} &nbsp; {s.title}
        </h1>
        <p>{s.question}</p>
        <div className="row wrap controlRow">
          {!active ? (
            <>
              <button className="primary" onClick={() => execute('auto')}>
                <Play />
                Run automatically
              </button>
              <button className="outline" onClick={() => execute('guided')}>
                Guided
              </button>
              <button className="outline" onClick={() => execute('all')}>
                Run all
              </button>
              <button onClick={() => reset(id)}>
                <RotateCcw />
                Reset example
              </button>
            </>
          ) : (
            <button onClick={cancel}>
              <Square />
              Cancel
            </button>
          )}
          <strong data-testid="scenario-status" role="status">
            {text}
          </strong>
          {report && (
            <button onClick={() => download(results, 'MapNow-' + id + '.json')}>
              <Download />
              Save report
            </button>
          )}
        </div>
        {step && (
          <div className="note row between">
            <span>
              Step {step.index} · {step.instruction}
            </span>
            <button
              className="primary"
              onClick={() => {
                next.current?.()
                next.current = null
              }}
            >
              Next
              <ChevronRight />
            </button>
          </div>
        )}
        {report?.error && (
          <p className="reason">
            {report.error} · Step {report.failedStep}
          </p>
        )}
        <div className="evidence">
          {p && (
            <div className="studioMap">
              <MapCanvas key={p.id} p={p} plan={p.plan} a={r || preview} compact />
            </div>
          )}
          {p && (
            <div className="stack pad">
              <strong>
                {info.name} · {p.plan.revision}
              </strong>
              {!r && preview && (
                <>
                  {preview.held.map((k) => (
                    <p className="reason" key={k}>
                      {k} · {preview.holds[k]}
                    </p>
                  ))}
                  {preview.areas.retentionConflictM2 != null &&
                    preview.areas.retentionConflictM2 > 0 && (
                      <p>
                        Retention conflict · {preview.areas.retentionConflictM2.toLocaleString('en-AU')}{' '}
                        m²
                      </p>
                    )}
                </>
              )}
              {r && (
                <>
                  <div className="row between">
                    Survey gap <strong data-testid="survey-gap">{hectares(r.areas.gapM2)}</strong>
                  </div>
                  <div className="row between">
                    Overlap <strong data-testid="overlap-total">{hectares(r.areas.overlapM2)}</strong>
                  </div>
                  <div className="row between">
                    Map sheets <strong data-testid="bundle-sheet-count">{r.ready.length}</strong>
                  </div>
                  {r.plan.figures.map((k) => (
                    <div key={k} data-testid={'figure-' + k} className="row between">
                      {figures[k]}
                      <strong>{r.held.includes(k) ? 'Held' : 'Ready'}</strong>
                    </div>
                  ))}
                  {task && (
                    <div className="row between">
                      Review<strong data-testid="task-discipline">{titleCase(task.discipline)}</strong>
                    </div>
                  )}
                  <button className="outline" onClick={() => go(link(p, 'runs/' + r.id))}>
                    Inspect sheets
                    <ExternalLink />
                  </button>
                </>
              )}
            </div>
          )}
        </div>
        <div className="card">
          <h3>
            {info.name} · {s.steps.length} steps
          </h3>
          {s.steps.map((item, i) => {
            const e = events[i]
            return (
              <details key={id + i} open={e && !e.passed ? true : undefined}>
                <summary>
                  {e ? (
                    e.passed ? (
                      <CheckCircle2 className="ok" />
                    ) : (
                      <AlertTriangle />
                    )
                  ) : (
                    <span>{i + 1}</span>
                  )}
                  {item.instruction}
                  {e && <small>{e.durationMs} ms</small>}
                </summary>
                <table>
                  <thead>
                    <tr>
                      <th>Check</th>
                      <th>Expected</th>
                      <th>Observed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {item.checks.map((c, j) => (
                      <tr key={j}>
                        <td>{c.path}</td>
                        <td>{JSON.stringify(c.value)}</td>
                        <td>{e ? JSON.stringify(e.checks[j].actual) : 'Pending'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {e && <small>Evidence · {e.evidenceId}</small>}
              </details>
            )
          })}
          <p>All plans and locations are synthetic. {info.objective}</p>
          {info.publicReferences.map((url, i) => (
            <a key={url} target="_blank" href={url} rel="noreferrer">
              Source {i + 1} ↗ &nbsp;
            </a>
          ))}
          {latest && (
            <p>
              Latest completed {id} · {date(latest.started)} · {latest.status} · Run {latest.runId}{' '}
              <button onClick={() => download(latest, latest.runId + '.json')}>Save evidence</button>
            </p>
          )}
        </div>
        <div className="card stack">
          <h3>How to read a run</h3>
          <p>
            <strong>Passed</strong> means the recorded checks matched, including expected holds.{' '}
            <strong>Failed</strong> means a result differed. <strong>Blocked</strong> means a
            prerequisite prevented the test. Inspect the step before retrying.
          </p>
          <p>
            Guided and automatic runs use separate synthetic projects. Reset example clears this view.
            Saved runs and evidence remain on this computer. An unaided trial uses a fresh project
            outside Test Studio.
          </p>
        </div>
      </main>
    </div>
  )
}
