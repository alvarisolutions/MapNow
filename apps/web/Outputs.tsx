import { useState, useEffect, type CSSProperties } from 'react'
import swipe from './Swipe.module.css'
import {
  Download,
  ArrowLeftRight,
  ClipboardCheck,
  MessageSquarePlus,
  ZoomIn,
  ZoomOut,
  FileDown,
} from 'lucide-react'
import { type Props, api, command, link, Dialog, file, Status, go, error } from './common'
import { MapCanvas, type Camera } from './Map'
import {
  date,
  num,
  hectares,
  holds,
  figures,
  bundleName,
  sameSurvey,
  surveyName,
  type Run,
  type Figure,
  type Project,
  type Assessment,
  type Shape,
} from '../../packages/contracts'
import { titleCase } from '../../packages/contracts/layers'
const number = (p: Project, r: Run) => 'Set ' + (p.runs.indexOf(r) + 1) + ' · Design ' + r.plan.revision
function SetSelect({ p, r, change }: { p: Project; r: Run; change: (r: Run) => void }) {
  return (
    <select
      aria-label="Draft set"
      value={r.id}
      onChange={(e) => change(p.runs.find((t) => t.id === e.target.value)!)}
    >
      {p.runs.map((t) => (
        <option key={t.id} value={t.id}>
          {number(p, t)}
        </option>
      ))}
    </select>
  )
}
export function Outputs({ p, setProject, id }: Props & { id?: string }) {
  const r = id ? p.runs.find((r) => r.id === id) : p.runs.at(-1)
  const [current, pick] = useState<Figure | undefined>(() =>
      r?.plan.figures.find((f) => f === new URLSearchParams(location.search).get('figure')),
    ),
    [modal, show] = useState(''),
    [message, write] = useState(''),
    [zoom, fit] = useState(false)
  if (!r)
    return (
      <div className="empty">
        <h2>{id ? 'Draft set unavailable' : 'No drafts yet'}</h2>
        <p>
          {id
            ? 'Check the project and saved run identifier.'
            : 'Review the site and choose figures to generate the first set.'}
        </p>
        <button className="primary" onClick={() => go(link(p))}>
          Open map
        </button>
      </div>
    )
  const k = current && r.plan.figures.includes(current) ? current : r.plan.figures[0]
  const held = r.holds[k],
    png = file(p, r, '_' + k + '_' + r.origins[k] + '_DRAFT.png'),
    pdf = file(p, r, '_' + k + '_' + r.origins[k] + '_DRAFT.pdf')
  const denied = p.plan.provider === 'print_denied' && r.ready.includes('F03')
  const accept = p.accepted.includes(r.id)
  const zip = Object.keys(r.manifest).some((key) => key.endsWith('.zip'))
    ? bundleName(p, r, p.runs.indexOf(r) + 1)
    : undefined
  async function submit() {
    try {
      const updated = await command(p, modal, { run: r!.id, figure: k, message, confirm: true })
      setProject(updated)
      show('')
      write('')
    } catch (e) {
      error(e)
    }
  }
  return (
    <div className="outputs">
      <aside className="scroll">
        <SetSelect
          p={p}
          r={r}
          change={(t) => {
            pick(undefined)
            go(link(p, 'runs/' + t.id))
          }}
        />
        <h4>
          {r.ready.length} ready · {r.held.length} held
        </h4>
        <small>
          {p.code} · Survey {surveyName(r.plan)} · {date(r.date)}
        </small>
        {r.plan.figures.map((f) => (
          <button className={'sheet ' + (k === f ? 'active' : '')} key={f} onClick={() => pick(f)}>
            {r.ready.includes(f) && !(denied && f === 'F03') && (
              <img alt="" src={file(p, r, '_' + f + '_' + r.origins[f] + '_DRAFT.png')} />
            )}
            <div>
              <strong>
                {f} · {r.plan.layouts[f]?.title || figures[f]}
              </strong>
              <small>{r.holds[f] ? 'Held' : r.changes.reused.includes(f) ? 'Reused' : 'Rendered'}</small>
            </div>
          </button>
        ))}
        <h4>Downloads</h4>
        {Object.keys(r.manifest)
          .filter(
            (n) =>
              [
                'areas.csv',
                'changes.csv',
                'review-summary.txt',
                'manifest.json',
                'change-log.txt',
                'index.txt',
                'maps.pdf',
              ].includes(n) && !denied,
          )
          .map((n) => (
            <a key={n} download href={file(p, r, n)}>
              <FileDown />
              {n}
            </a>
          ))}
      </aside>
      <main className="scroll">
        <div className="row between wrap">
          <h2>
            {k} · {r.plan.layouts[k]?.title || figures[k]}
          </h2>
          {!held && !(denied && k === 'F03') && (
            <div className="row">
              <button onClick={() => fit(!zoom)}>
                {zoom ? <ZoomOut /> : <ZoomIn />}
                {zoom ? 'Fit sheet' : 'Full size'}
              </button>
              <a download className="outline" href={pdf}>
                PDF
              </a>
              <a download className="outline" href={png}>
                PNG
              </a>
            </div>
          )}
        </div>
        {held || (denied && k === 'F03') ? (
          <div className="card">
            <Status hold>Held</Status>
            <p>{holds[held || 'HOLD_RIGHTS']}</p>
            <div className="studioMap">
              <MapCanvas p={p} plan={r.plan} a={r} compact />
            </div>
          </div>
        ) : (
          <div className={'paper ' + (zoom ? 'zoom' : '')}>
            <img alt={figures[k] + ' print preview'} src={png} />
          </div>
        )}
        <div className="row between wrap">
          <span className="tiny">
            {number(p, r)} · EPSG:{p.srid} {r.scales[k] ? ' · 1:' + r.scales[k]?.toLocaleString() : ''}
            {r.changes.reused.includes(k) && ' · Reused from Set ' + Number(r.origins[k])}
          </span>
          {!p.studio && (
            <button onClick={() => show('refer')}>
              <MessageSquarePlus />
              Request review
            </button>
          )}
        </div>
        <div className="card">
          <div className="row between wrap">
            <h3>{r.held.length ? 'Incomplete · Internal draft' : 'Internal draft'}</h3>
            {p.runs.length > 1 && (
              <button onClick={() => go(link(p, 'compare'))}>
                <ArrowLeftRight />
                Compare
              </button>
            )}
          </div>
          <div className="stats">
            {Object.entries({
              Site: r.areas.siteM2,
              Footprint: r.areas.worksM2,
              'Survey gap': r.areas.gapM2,
              Overlap: r.areas.overlapM2,
              ...(r.status === 'calculated' || r.status === 'verified_zero' ? r.areas.classes : {}),
            }).map(([name, value]) => (
              <div key={name}>
                <small>{titleCase(name)}</small>
                <strong>
                  {name === 'Overlap' && r.status === 'not_requested'
                    ? 'Not requested'
                    : hectares(value)}
                </strong>
              </div>
            ))}
          </div>
          {r.status === 'verified_zero' && (
            <p>Verified zero · Survey coverage and field inventory complete.</p>
          )}
          {r.status === 'not_requested' && (
            <p>F05 was not requested. This set has no overlap measurement.</p>
          )}
          {r.held.map((f) => (
            <p key={f} className="reason">
              {f} omitted · {holds[r.holds[f]!]}
            </p>
          ))}
          {!denied && zip && (
            <p className="bundleIdentity">
              {p.name} · {number(p, r)}
              <br />
              <strong>{zip}</strong>
            </p>
          )}
          {denied ? (
            <p className="reason">
              Wetland print permission has been withdrawn. The bundle is unavailable.
            </p>
          ) : (
            <div className="row wrap">
              {r.ready.length > 0 && zip && (
                <a className="primary" href={file(p, r, '.zip')} download>
                  <Download />
                  Download {r.held.length ? 'partial ' : ''}bundle
                </a>
              )}
              {accept ? (
                <Status>Accepted internally</Status>
              ) : (
                !p.studio &&
                r === p.runs.at(-1) &&
                !r.held.length && (
                  <button className="outline" onClick={() => show('accept')}>
                    <ClipboardCheck />
                    Accept for internal use
                  </button>
                )
              )}
            </div>
          )}
        </div>
      </main>
      {modal && (
        <Dialog
          title={modal === 'refer' ? 'Request specialist review' : 'Accept internal draft'}
          close={() => show('')}
        >
          {modal === 'refer' ? (
            <>
              <p>
                {k} · {['F04', 'F05'].includes(k) ? 'Ecology' : 'Cartography'} · The saved draft, source
                versions and checks will be linked to this request.
              </p>
              <textarea
                aria-label="Review question"
                maxLength={500}
                placeholder="What should the reviewer check?"
                value={message}
                onChange={(e) => write(e.target.value)}
              />
            </>
          ) : (
            <p>
              Confirm you have checked the site, design, source dates, credits, labels, print scale and
              calculations. Draft markings will remain.
            </p>
          )}
          <div className="actions">
            <button className="primary" disabled={modal === 'refer' && !message.trim()} onClick={submit}>
              {modal === 'refer' ? 'Create review task' : 'Confirm acceptance'}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
type Hit = {
  start: number
  end: number
  match: string
  context: string
  decision?: string
  metric?: 'works' | 'ambiguous'
  currentArea?: string
}
type Report = { status: string; hits: Hit[]; matches: number; newValueHa: string | null }

function ReportMatch({
  text,
  hit,
  save,
  saving,
}: {
  text: string
  hit: Hit
  save: (value: string) => void
  saving: boolean
}) {
  const [expanded, expand] = useState(false)
  const sentence = new Intl.Segmenter('en-AU', { granularity: 'sentence' })
    .segment(text)
    .containing(hit.start)
  const from = !expanded && sentence ? sentence.index : 0
  const to = !expanded && sentence ? sentence.index + sentence.segment.length : text.length
  return (
    <div className="reportMatch">
      <p>
        {text.slice(from, hit.start)}
        <mark>{hit.match}</mark>
        {text.slice(hit.end, to)}
      </p>
      {!hit.metric && hit.currentArea && <p className="tiny">F05 · Current overlap {hit.currentArea}</p>}
      {hit.metric === 'works' && <p className="tiny">F02 · Current works area {hit.currentArea}</p>}
      {hit.metric === 'ambiguous' && (
        <p className="reason">Both earlier areas had this value. Check the subject before editing.</p>
      )}
      <div className="row wrap">
        <button className="link" aria-expanded={expanded} onClick={() => expand(!expanded)}>
          {expanded ? 'Hide context' : 'Show context'}
        </button>
        <select
          className="small"
          aria-label="Match decision"
          value={hit.decision || ''}
          disabled={saving}
          onChange={(e) => save(e.target.value)}
        >
          <option disabled value="">
            Choose action
          </option>
          {['Update needed', 'Historical', 'Unrelated', 'Reviewed'].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
    </div>
  )
}

function ReportCheck({
  p,
  setProject,
  a,
  b,
  text,
  write,
  comparable,
}: Props & {
  a: Run
  b: Run
  text: string
  write: (s: string) => void
  comparable: boolean
}) {
  const [report, set] = useState<Report>(),
    [busy, wait] = useState(false)
  async function check() {
    wait(true)
    try {
      const response = await command(p, 'report', { run: b.id, old: a.id, text })
      set(response)
    } catch (e) {
      error(e)
    } finally {
      wait(false)
    }
  }
  async function record(hit: Hit, decision: string) {
    wait(true)
    try {
      setProject(await command(p, 'decision', { run: b.id, match: hit, decision }))
      set((v) => v && { ...v, hits: v.hits.map((h) => (h === hit ? { ...h, decision } : h)) })
    } catch (e) {
      error(e)
    } finally {
      wait(false)
    }
  }
  return (
    <div className="card stack">
      <h2>Check report text</h2>
      <p>
        Check earlier works and overlap values against Design {b.plan.revision}. Edit the source
        separately and paste the revised text to recheck.
      </p>
      <textarea
        aria-label="Report extract"
        readOnly={busy}
        maxLength={50000}
        value={text}
        onChange={(e) => {
          write(e.target.value)
          set(undefined)
        }}
      />
      {!text.trim() && (
        <small>
          Paste a synthetic extract
          {p.caseId === 'MN00' ? ' or use the supplied Redwood Road text' : ''}.
        </small>
      )}
      <button className="outline" disabled={busy || !text.trim()} onClick={check}>
        Check extract
      </button>
      {report && (
        <strong role="status">
          {!comparable || report.status === 'not_comparable'
            ? 'Review earlier claims manually. No replacement is available.'
            : report.status === 'checked'
              ? report.matches +
                (report.matches === 1 ? ' matching reference' : ' matching references') +
                (report.newValueHa ? ' · New overlap ' + report.newValueHa + ' ha' : '')
              : titleCase(report.status)}
        </strong>
      )}
      {comparable &&
        report?.hits.map((hit) => (
          <ReportMatch
            key={hit.start}
            text={text}
            hit={hit}
            saving={busy}
            save={(value) => record(hit, value)}
          />
        ))}
    </div>
  )
}

function areaChange(value: number | null | undefined) {
  return (value != null && value > 0 ? '+' : '') + hectares(value)
}
function Breakdown({
  a,
  b,
  removed,
  added,
}: {
  a: Run
  b: Run
  removed?: number | null
  added?: number | null
}) {
  const prior = a.areas,
    current = b.areas
  const shared = prior.worksM2 != null && removed != null ? Math.max(0, prior.worksM2 - removed) : null
  const share = (r: Run) =>
    r.areas.worksM2 && r.areas.overlapM2 != null ? (r.areas.overlapM2 / r.areas.worksM2) * 100 : null
  const left = share(a),
    right = share(b)
  const classes = Object.keys({ ...prior.classes, ...current.classes })
  return (
    <details>
      <summary>Footprints and condition classes</summary>
      {shared != null && added != null && removed != null && (
        <p>
          Shared footprint {hectares(shared)} · Land in only one design {hectares(added + removed)}
        </p>
      )}
      <div className="tableWrap">
        <table>
          <thead>
            <tr>
              <th>Measure</th>
              <th>Design {a.plan.revision}</th>
              <th>Design {b.plan.revision}</th>
              <th>Change</th>
            </tr>
          </thead>
          <tbody>
            {['Footprint', ...classes].map((k) => {
              const x = k === 'Footprint' ? prior.worksM2 : prior.classes?.[k]
              const y = k === 'Footprint' ? current.worksM2 : current.classes?.[k]
              return (
                <tr key={k}>
                  <th>{titleCase(k)}</th>
                  <td>{hectares(x)}</td>
                  <td>{hectares(y)}</td>
                  <td>{x == null || y == null ? 'Unavailable' : areaChange(y - x)}</td>
                </tr>
              )
            })}
            {left != null && right != null && (
              <tr>
                <th>Native share of works</th>
                <td>{left.toFixed(2)}%</td>
                <td>{right.toFixed(2)}%</td>
                <td>
                  {right > left ? '+' : ''}
                  {(right - left).toFixed(2)} percentage points
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </details>
  )
}

function overlapLabel(run: Run) {
  if (run.status === 'not_requested') return 'Not requested'
  if (run.status === 'withheld') return 'Withheld'
  return hectares(run.areas.overlapM2) + (run.status === 'verified_zero' ? ' · Verified zero' : '')
}

function Swipe({
  p,
  a,
  b,
  camera,
  move,
  extent,
}: {
  p: Project
  a: Run
  b: Run
  camera?: Camera
  move: (v: Camera) => void
  extent: Shape[]
}) {
  const [split, setSplit] = useState(50)
  const style = { '--divider': split + '%' } as CSSProperties
  return (
    <div>
      <div className={'compareMap ' + swipe.frame} style={style}>
        <div className={swipe.current}>
          <MapCanvas
            p={p}
            plan={b.plan}
            a={b}
            camera={camera}
            move={move}
            compact
            extent={extent}
            swipe="current"
          />
        </div>
        <div className={swipe.prior} inert aria-hidden="true">
          <MapCanvas p={p} plan={a.plan} a={a} camera={camera} compact extent={extent} swipe="prior" />
        </div>
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          value={split}
          aria-label="Swipe between drafts"
          aria-describedby="swipe-help"
          aria-valuetext={
            split +
            ' percent prior design ' +
            a.plan.revision +
            ', ' +
            (100 - split) +
            ' percent current design ' +
            b.plan.revision
          }
          onChange={(e) => setSplit(e.currentTarget.valueAsNumber)}
        />
        <span className={swipe.line} aria-hidden="true">
          <span className={swipe.handle}>
            <ArrowLeftRight />
          </span>
        </span>
      </div>
      <div className={swipe.caption}>
        <strong>Prior · {a.plan.revision}</strong>
        <span id="swipe-help">
          Drag the divider or use the arrow keys. Pan and zoom both maps together.
        </span>
        <strong>Current · {b.plan.revision}</strong>
      </div>
    </div>
  )
}

export function Compare({ p, setProject }: Props) {
  const [leftId, left] = useState(p.runs.at(-2)?.id),
    [rightId, right] = useState(p.runs.at(-1)?.id)
  const a = p.runs.find((r) => r.id === leftId),
    b = p.runs.find((r) => r.id === rightId)
  const [camera, move] = useState<Camera>(),
    [mode, setMode] = useState<'pair' | 'overlay' | 'swipe'>('pair')
  const overlay = mode === 'overlay'
  const [extract, write] = useState<string>()
  const [unavailable, couldNotCompare] = useState('')
  const [comparison, save] = useState<{ pair: string; value: Assessment }>()
  const pair = leftId + '|' + rightId
  useEffect(() => {
    let live = true
    api('/p/' + p.id + '/text')
      .then((r) => {
        if (live) write((v) => v ?? r.text)
      })
      .catch(error)
    return () => {
      live = false
    }
  }, [p.id])
  useEffect(() => {
    let live = true
    couldNotCompare('')
    save(undefined)
    if (a && b && b.previous !== a.id && a.id !== b.id)
      command(p, 'assess', { plan: b.plan, old: a.id })
        .then((value) => {
          if (live) save({ pair, value })
        })
        .catch(() => {
          if (live) couldNotCompare(pair)
        })
    return () => {
      live = false
    }
  }, [pair])
  if (!a || !b)
    return (
      <div className="empty">
        <h2>Compare two saved drafts</h2>
        <p>Generate a second design to see the added and removed land.</p>
        <button onClick={() => go(link(p))}>Open map</button>
      </div>
    )
  const comparable =
    sameSurvey(a.plan, b.plan) &&
    a.areas.overlapM2 != null &&
    b.areas.overlapM2 != null &&
    ![a.status, b.status].some((s) => s === 'withheld' || s === 'not_requested')
  const change = b.previous === a.id ? b : comparison?.pair === pair ? comparison.value : undefined
  const d = change?.changes
  const extent = [a.shapes.site, b.shapes.site].filter((s): s is Shape => s !== null && s !== undefined)
  return (
    <main className="page">
      <div className="row between wrap">
        <h1>Compare drafts</h1>
        <div className="row wrap" role="group" aria-label="Comparison view">
          <button
            className={mode === 'swipe' ? 'active outline' : 'outline'}
            aria-pressed={mode === 'swipe'}
            onClick={() => setMode(mode === 'swipe' ? 'pair' : 'swipe')}
          >
            Swipe
          </button>
          <button
            className="outline"
            onClick={() => setMode(overlay || mode === 'swipe' ? 'pair' : 'overlay')}
          >
            {mode === 'pair' ? 'Overlay changes' : 'Side by side'}
          </button>
        </div>
      </div>
      <div className="two">
        <SetSelect p={p} r={a} change={(r) => left(r.id)} />
        <SetSelect p={p} r={b} change={(r) => right(r.id)} />
      </div>
      {a.id === b.id ? (
        <p className="note">Choose two different sets to compare.</p>
      ) : (
        <>
          {unavailable === pair && (
            <p className="reason" role="alert">
              The changed areas could not be loaded. Reopen the comparison to try again.
            </p>
          )}
          {mode === 'swipe' ? (
            <Swipe key={pair} p={p} a={a} b={b} camera={camera} move={move} extent={extent} />
          ) : (
            <div className={overlay ? '' : 'two'}>
              {(overlay ? [b] : [a, b]).map((r) => (
                <div className="compareMap" key={r.id}>
                  <MapCanvas
                    p={p}
                    plan={r.plan}
                    a={overlay ? change : r}
                    extent={extent}
                    compact
                    camera={camera}
                    move={move}
                    overlay={overlay}
                    opacity={{ works: overlay ? 0 : 1 }}
                  />
                </div>
              ))}
            </div>
          )}
          {overlay && d && (
            <div className="row wrap">
              <span className="landKey gained">Added in {b.plan.revision}</span>
              <span className="landKey lost">Removed from {a.plan.revision}</span>
            </div>
          )}
          <div className="card">
            <div className="stats">
              <div>
                <small>Prior overlap · {surveyName(a.plan)}</small>
                <strong>{overlapLabel(a)}</strong>
              </div>
              <div>
                <small>Current overlap · {surveyName(b.plan)}</small>
                <strong>{overlapLabel(b)}</strong>
              </div>
              <div>
                <small>Overlap change</small>
                <strong>
                  {comparable ? areaChange(b.areas.overlapM2! - a.areas.overlapM2!) : 'Unavailable'}
                </strong>
              </div>
              <div>
                <small>Added</small>
                <strong>
                  {d ? hectares(d.addedM2) : unavailable === pair ? 'Unavailable' : 'Pending'}
                </strong>
              </div>
              <div>
                <small>Removed</small>
                <strong>
                  {d ? hectares(d.removedM2) : unavailable === pair ? 'Unavailable' : 'Pending'}
                </strong>
              </div>
            </div>
            {comparable &&
              Math.abs(
                Number(num(b.areas.overlapM2!)) -
                  Number(num(a.areas.overlapM2!)) -
                  Number(num(b.areas.overlapM2! - a.areas.overlapM2!)),
              ) > 0.004 && (
                <p className="tiny">
                  The change uses unrounded areas. The difference is{' '}
                  {Math.abs(b.areas.overlapM2! - a.areas.overlapM2!).toLocaleString('en-AU', {
                    maximumFractionDigits: 1,
                  })}{' '}
                  m² before conversion to hectares.
                </p>
              )}
            {b.previous === a.id && (
              <p>
                Reused {b.changes.reused.join(', ') || 'none'} · Redrawn{' '}
                {b.changes.redrawn.join(', ') || 'none'} · Held {b.held.join(', ') || 'none'}
              </p>
            )}
            {comparable ? (
              <Breakdown a={a} b={b} added={d?.addedM2} removed={d?.removedM2} />
            ) : (
              <p className="reason">
                Overlap results cannot be compared.{' '}
                {sameSurvey(a.plan, b.plan)
                  ? 'Check coverage and F05 selection in both sets.'
                  : 'The survey basis changed. Do not attribute the difference to the design.'}{' '}
                Review previous report claims.
              </p>
            )}
          </div>
          <ReportCheck
            key={pair}
            p={p}
            setProject={setProject}
            a={a}
            b={b}
            text={extract ?? ''}
            write={write}
            comparable={comparable}
          />
        </>
      )}
    </main>
  )
}
