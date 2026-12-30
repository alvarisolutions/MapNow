import { useState, useEffect } from 'react'
import {
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelRightClose,
  Eye,
  EyeOff,
  Ellipsis,
  Layers,
  ArrowUp,
  Files,
  SlidersHorizontal,
  PenTool,
  ArrowRight,
  Undo2,
  Redo2,
  Plus,
  Trash2,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  LoaderCircle,
  FileStack,
  Scan,
} from 'lucide-react'
import { type Props, Dialog, api, error, go, link, command, Status, RequestError, pilot } from './common'
import {
  hectares,
  holds,
  ids,
  figures,
  polygon,
  points,
  bounds,
  propose,
  surveyName,
  type Point,
  type Project,
  type Assessment,
  type Plan,
  type Figure,
  type Layout,
} from '../../packages/contracts'
import { visible, palette, keysFor } from '../../packages/contracts/layers'
import { mapIllustration } from '../../packages/contracts/redwood'
import { Standards } from './Standards'
import { MapCanvas, type Camera } from './Map'
const groups: Record<string, string[]> = {
  Project: ['site', 'works', 'earthworks', 'retention', 'envelope'],
  Subdivision: ['lots', 'streets', 'open_space'],
  Survey: ['survey_extent', 'vegetation', 'trees', 'quadrats'],
  Context: ['wetlands', 'drainage', 'parcels', 'roads', 'context'],
  Checks: ['gap', 'overlap'],
}
export function FigureList({
  a,
  plan,
  update,
  edit,
}: {
  a?: Assessment
  plan: Plan
  update: (x: Partial<Plan>) => void
  edit?: (id: Figure) => void
}) {
  return (
    <div className="figList">
      {ids.map((id) => {
        const active = plan.figures.includes(id),
          held = a?.holds[id]
        return (
          <div key={id}>
            <div className="figRow">
              <label>
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() =>
                    update({
                      figures: active
                        ? plan.figures.filter((x) => x !== id)
                        : ids.filter((x) => plan.figures.includes(x) || x === id),
                    })
                  }
                />
                <span>{id}</span>
                {figures[id]}
              </label>
              {edit ? (
                <button title={'Edit ' + id} className="icon" onClick={() => edit(id)}>
                  <SlidersHorizontal />
                </button>
              ) : (
                active &&
                a &&
                (held ? <AlertTriangle className="amber" /> : <CheckCircle2 className="ok" />)
              )}
            </div>
            {active && held && <p className="reason">{holds[held]}</p>}
          </div>
        )
      })}
    </div>
  )
}
export function LayoutFields({
  id,
  value,
  change,
  detailed = false,
}: {
  detailed?: boolean
  id: Figure
  value: Layout
  change: (l: Layout) => void
}) {
  const update = (v: Layout) => change({ ...value, ...v })
  return (
    <div className="stack">
      <label>
        Figure title
        <input
          maxLength={45}
          value={value.title ?? figures[id]}
          onChange={(e) => update({ title: e.target.value })}
        />
      </label>
      <div className="two">
        <label>
          Paper
          <select
            value={value.paper || 'A3'}
            onChange={(e) => update({ paper: e.target.value as 'A3' | 'A4' })}
          >
            <option>A3</option>
            <option>A4</option>
          </select>
        </label>
        <label>
          Orientation
          <select
            value={value.portrait ? 'Portrait' : 'Landscape'}
            onChange={(e) => update({ portrait: e.target.value === 'Portrait' })}
          >
            <option>Landscape</option>
            <option>Portrait</option>
          </select>
        </label>
      </div>
      <div className="two">
        <label>
          Scale
          <select value={value.scale ?? 0} onChange={(e) => update({ scale: Number(e.target.value) })}>
            <option value={0}>Auto fit</option>
            {[
              1000,
              1500,
              2000,
              2500,
              3000,
              ...(detailed ? [3500, 4000, 4500] : []),
              5000,
              6000,
              7500,
              10000,
            ].map((n) => (
              <option value={n} key={n}>
                1:{n.toLocaleString()}
              </option>
            ))}
          </select>
        </label>
        <label>
          Legend
          <select
            value={value.legend || 'right'}
            onChange={(e) => update({ legend: e.target.value as 'left' | 'right' })}
          >
            <option value="left">Left</option>
            <option value="right">Right</option>
          </select>
        </label>
      </div>
    </div>
  )
}
export function Workspace({ p, setProject }: Props) {
  const reviewId = new URLSearchParams(location.search).get('review')
  const review = p.tasks.find((t) => t.id === reviewId && t.state === 'Returned for rerun')
  const original = review && p.runs.find((r) => r.id === review.runId)
  const draftKey = 'draft-' + p.id + '-' + p.version
  const [plan, set] = useState<Plan>(
    () => JSON.parse(sessionStorage.getItem(draftKey) || 'null') || p.plan,
  )
  useEffect(() => {
    sessionStorage.setItem(draftKey, JSON.stringify(plan))
  }, [draftKey, plan])
  const [a, assess] = useState<Assessment>(),
    [fault, fail] = useState('')
  const [left, setLeft] = useState(
      innerWidth > 860 && !(location.search.includes('draw') && innerWidth <= 1280),
    ),
    [right, setRight] = useState(innerWidth > 1280 || location.search.includes('draw'))
  const [fold, toggle] = useState<string[]>([]),
    [tab, switchTab] = useState('Layers')
  const [opacity, adjust] = useState<Record<string, number>>(() =>
    JSON.parse(
      localStorage.getItem('layers' + p.id) ||
        (p.caseId === 'WB07' ? '{"overlap":0,"vegetation":0.24}' : '{"overlap":0}'),
    ),
  )
  const [camera, move] = useState<Camera | undefined>(
    () => JSON.parse(localStorage.getItem('view' + p.id) || 'null') || undefined,
  )
  const [more, menu] = useState(''),
    [modal, open] = useState(''),
    [text, write] = useState(''),
    [note, say] = useState('')
  const [layout, style] = useState<Layout>({}),
    [basis, confirm] = useState(plan.basis)
  const [rings, draw] = useState<Point[][]>([[]]),
    [edits, keep] = useState<Point[][][]>([]),
    [redo, reapply] = useState<Point[][][]>([])
  const [editing, editingSet] = useState(!pilot && location.search.includes('draw')),
    [role, choose] = useState('Site boundary')
  const [snap, snapping] = useState(true),
    [submitting, submit] = useState(false),
    [job, working] = useState(localStorage.getItem('job' + p.id) || ''),
    [progress, status] = useState('Checking inputs')
  const [part, setPart] = useState(false)
  const layers = visible(p, plan, a)
  const prev = p.runs.at(-1)
  const store = (k: string, v: number) => {
    const o = { ...opacity, [k]: v }
    adjust(o)
    localStorage.setItem('layers' + p.id, JSON.stringify(o))
  }
  function showFigure(id: Figure | 'all') {
    const enabled = id === 'all' ? null : new Set([...keysFor(p, plan, id), 'context', 'gap'])
    const next = Object.fromEntries(
      Object.values(groups)
        .flat()
        .map((k) => [k, enabled && !enabled.has(k) ? 0 : 1]),
    )
    adjust(next)
    localStorage.setItem('layers' + p.id, JSON.stringify(next))
  }
  const viewport = (c: Camera) => {
    move(c)
    localStorage.setItem('view' + p.id, JSON.stringify(c))
  }
  const showRight = () => {
    if (innerWidth <= 1280) setLeft(false)
    setRight(true)
  }
  const showLeft = () => {
    if (innerWidth <= 1280) setRight(false)
    setLeft(true)
  }
  function update(v: Partial<Plan>) {
    set((x) => ({ ...x, ...v }))
    setPart(false)
  }
  useEffect(() => {
    const onResize = () => {
      if (innerWidth <= 1280 && right) setLeft(false)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [right])
  useEffect(() => {
    let active = true
    assess(undefined)
    fail('')
    if (plan.figures.length)
      command(p, 'assess', { plan })
        .then((res) => {
          if (active) assess(res)
        })
        .catch((e) => {
          if (active) fail(e.message)
        })
    return () => {
      active = false
    }
  }, [plan, p])
  useEffect(() => {
    if (!job) return
    let active = true,
      handle: number,
      failures = 0
    const poll = async () => {
      try {
        const j = await api('/jobs/' + job + '?project=' + p.id)
        if (!active) return
        if (j.project !== p.id || j.id !== job)
          throw Error('This draft request does not belong to the open project.')
        status(j.status)
        if (j.status === 'Failed')
          throw Error(j.message || 'The draft run failed. Review the inputs and try again.')
        if (j.status === 'Ready') {
          const updated = await api<Project>('/p/' + p.id)
          if (!active) return
          if (updated.id !== p.id || !updated.runs.some((r) => r.id === job))
            throw new RequestError('Draft record unavailable.', true)
          localStorage.removeItem('job' + p.id)
          working('')
          setProject(updated)
          go(link(p, 'runs/' + job))
          return
        }
        failures = 0
        handle = window.setTimeout(poll, 450)
      } catch (e) {
        if (!active) return
        if (e instanceof RequestError && e.transient) {
          failures++
          status('Reconnecting to draft run…')
          handle = window.setTimeout(poll, Math.min(15000, 800 * 2 ** Math.min(5, failures - 1)))
          return
        }
        working('')
        localStorage.removeItem('job' + p.id)
        error(e)
      }
    }
    poll()
    return () => {
      active = false
      clearTimeout(handle)
    }
  }, [job, p.id])
  async function generate() {
    if (job || submitting) return
    if (a?.held.length && !part) {
      open('partial')
      return
    }
    const id = crypto.randomUUID()
    submit(true)
    status('Checking inputs')
    try {
      const j = await command(p, 'generate', { id, plan, allowPartial: part, reviewId: review?.id })
      if (j.id !== id || j.project !== p.id)
        throw Error('Draft reference unavailable. Check Drafts before trying again.')
      localStorage.setItem('job' + p.id, id)
      working(id)
      open('')
    } catch (e) {
      if (e instanceof RequestError && e.transient) {
        // The controller may have accepted the request. Recover this exact run before retrying.
        localStorage.setItem('job' + p.id, id)
        working(id)
        open('')
      } else error(e)
    } finally {
      submit(false)
    }
  }
  function revision(rev: string) {
    update({
      revision: rev,
      source: 'works_' + rev.toLowerCase(),
      disturbance: undefined,
      concept: !!plan.site,
    })
  }
  function interpret() {
    const parsed = propose(text, plan)
    if (parsed.survey && parsed.survey !== surveyName(plan))
      say('The requested survey is not selected. Check the source and select it in Edit request.')
    else if (!p.layers['works_' + parsed.revision.toLowerCase()])
      say('Choose an available drawing before applying this request.')
    else {
      revision(parsed.revision)
      update({ figures: parsed.figures })
      say(
        'Proposed design ' +
          parsed.revision +
          ' · ' +
          parsed.figures.join(', ') +
          '. Review before generating.',
      )
    }
    showRight()
    write('')
  }
  const editFigure = (id: Figure) => {
    style(plan.layouts[id] || {})
    open(id)
  }
  const change = (next: Point[][]) => {
    keep([...edits, rings])
    draw(next)
    reapply([])
  }
  function add(pt: Point) {
    let value = pt.map((n) => Math.round(n * 100) / 100) as Point
    if (snap) {
      const nearby = Object.values(layers)
        .flat()
        .flatMap((f) => points(f.geometry))
        .find(([x, y]) => Math.hypot(pt[0] - x, pt[1] - y) <= 3)
      if (nearby) value = nearby
    }
    change([...rings.slice(0, -1), [...rings.at(-1)!, value]])
  }
  const displayDraw = () => {
    if (!editing) showRight()
    editingSet(!editing)
  }
  async function applyDraw() {
    const shape =
      rings.length > 1 && role.startsWith('Multipart')
        ? { type: 'MultiPolygon', coordinates: rings.map((r) => polygon([r]).coordinates) }
        : polygon(rings)
    const next = {
      ...plan,
      ...(role.includes('boundary')
        ? { site: shape, basis: '' }
        : { source: 'drawing', revision: 'DRAWN', disturbance: shape }),
      concept: true,
    }
    try {
      const updated = await command(p, 'plan', { plan: next })
      setProject(updated)
      set(updated.plan)
      editingSet(false)
      confirm('')
      draw([[]])
      keep([])
    } catch (e) {
      error(e)
    }
  }
  function fitLayer(k: string) {
    if (!layers[k]?.length) return
    const [x, y, x2, y2] = bounds(layers[k].map((f) => f.geometry))
    viewport({
      x: (x + x2) / 2,
      y: (y + y2) / 2,
      z: Math.min(15, Math.min(360 / (x2 - x), 220 / (y2 - y))),
    })
    store(k, 1)
    menu('')
  }
  const count = a?.eligible.length || 0
  const button = (
    <button
      className="primary wide generate"
      disabled={!count || !!job || submitting || p.studio}
      aria-live="polite"
      onClick={generate}
    >
      {job || submitting ? (
        <>
          <LoaderCircle className="spin" />
          {progress}
        </>
      ) : (
        <>
          <Files />
          Generate {count || ''} {a?.held.length ? 'ready ' : ''}draft{count === 1 ? '' : 's'}
          <ArrowRight />
        </>
      )}
    </button>
  )
  const standardControl = ['WB07', 'MN00'].includes(p.caseId) && (
    <button className="link" onClick={() => open('standard')}>
      <SlidersHorizontal />
      {plan.standard?.company || 'Consultancy standard'}
    </button>
  )
  const waterControl = (
    <label className="row">
      <input
        type="checkbox"
        checked={!!plan.waterWorks}
        onChange={(e) => update({ waterWorks: e.target.checked })}
      />
      Show works on F03
    </label>
  )
  const editList = <FigureList a={a} plan={plan} update={update} edit={editFigure} />
  return (
    <div className={'workspace ' + (left ? 'hasLeft ' : '') + (right ? 'hasRight' : '')}>
      {left && (
        <aside className="layers">
          <div className="switchRow">
            {['Layers', 'Figures'].map((s, i) => (
              <button key={s} className={tab === s ? 'selected' : ''} onClick={() => switchTab(s)}>
                {i ? <Files /> : <Layers />}
                {s}
              </button>
            ))}
            <button className="icon" title="Hide layers" onClick={() => setLeft(false)}>
              <PanelLeftClose />
            </button>
          </div>
          <div className="scroll">
            {tab === 'Layers' && p.caseId === 'WB07' && (
              <label className="pad">
                View layers for a figure
                <select
                  aria-label="View layers for a figure"
                  value=""
                  onChange={(event) => showFigure(event.target.value as Figure | 'all')}
                >
                  <option value="" disabled>
                    Choose a view…
                  </option>
                  <option value="all">All layers</option>
                  {ids.map((id) => (
                    <option key={id} value={id}>
                      {id} · {figures[id]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {tab === 'Layers' ? (
              Object.entries(groups).map(([group, keys]) => {
                const rows = keys.filter((k) =>
                  k === 'context' ? !!mapIllustration(p) : layers[k]?.length,
                )
                if (!rows.length) return null
                return (
                  <section key={group} className="group">
                    <button
                      className="groupTitle"
                      onClick={() =>
                        toggle(fold.includes(group) ? fold.filter((g) => g !== group) : [...fold, group])
                      }
                      aria-expanded={!fold.includes(group)}
                    >
                      {fold.includes(group) ? <ChevronRight /> : <ChevronDown />}
                      {group}
                      <span>{rows.length}</span>
                    </button>
                    {!fold.includes(group) &&
                      rows.map((k) => {
                        const [label, stroke, fill] = palette[k] || [
                          'AI aerial · fictional',
                          '#97ae8c',
                          '#d6e6cb',
                        ]
                        const hidden = opacity[k] === 0
                        return (
                          <div key={k}>
                            <div className={'layerRow ' + (hidden ? 'muted' : '')}>
                              <button
                                title={(hidden ? 'Show ' : 'Hide ') + label}
                                onClick={() => store(k, hidden ? 1 : 0)}
                                className="layerName"
                              >
                                <span
                                  className={'swatch ' + k}
                                  style={{
                                    borderColor:
                                      (k === 'site'
                                        ? plan.standard?.boundary
                                        : k === 'works'
                                          ? plan.standard?.works
                                          : undefined) || stroke,
                                    backgroundColor: fill === 'none' ? 'transparent' : fill,
                                  }}
                                />
                                {k === 'works' ? 'Works · ' + plan.revision : label}
                              </button>
                              <button
                                className="icon"
                                title={'Toggle ' + label}
                                aria-pressed={!hidden}
                                onClick={() => store(k, hidden ? 1 : 0)}
                              >
                                {hidden ? <EyeOff /> : <Eye />}
                              </button>
                              <button
                                className="icon"
                                title={label + ' options'}
                                onClick={() => menu(more === k ? '' : k)}
                              >
                                <Ellipsis />
                              </button>
                            </div>
                            {more === k && (
                              <div className="layerOptions">
                                <label>
                                  Opacity · {Math.round((opacity[k] ?? 1) * 100)}%
                                  <input
                                    type="range"
                                    min="0"
                                    max="1"
                                    step=".05"
                                    value={opacity[k] ?? 1}
                                    onChange={(e) => store(k, +e.target.value)}
                                  />
                                </label>
                                {k !== 'context' && (
                                  <button onClick={() => fitLayer(k)}>
                                    <Scan />
                                    Fit to layer
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )
                      })}
                  </section>
                )
              })
            ) : (
              <div className="pad stack">
                <h3>Print layouts</h3>
                <p>Adjust the sheets for your next draft. Map visibility only changes this view.</p>
                {standardControl}
                {waterControl}
                {editList}
                {button}
              </div>
            )}
          </div>
          <div className="sideFoot">
            <button
              className="outline wide"
              onClick={() => go(link(p, review ? 'sources?review=' + review.id : 'sources?upload'))}
            >
              <Plus />
              {pilot ? (p.caseId === 'WB07' ? 'View sources' : 'Training survey') : 'Add source'}
            </button>
          </div>
        </aside>
      )}
      <MapCanvas
        p={p}
        plan={plan}
        a={a}
        edit={editing ? rings : undefined}
        add={add}
        draw={pilot ? undefined : displayDraw}
        opacity={opacity}
        camera={camera}
        move={viewport}
        panel={!left ? showLeft : undefined}
        inspect={!right ? showRight : undefined}
      >
        {!editing && (
          <form
            className="command"
            onSubmit={(e) => {
              e.preventDefault()
              interpret()
            }}
          >
            <PenTool />
            <input
              aria-label="Map instruction"
              value={text}
              onChange={(e) => write(e.target.value)}
              placeholder="Describe a map or revision…"
            />
            {text ? (
              <button className="primary icon" aria-label="Propose request">
                <ArrowUp />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  showRight()
                  open('request')
                }}
              >
                <SlidersHorizontal />
                Edit request
              </button>
            )}
          </form>
        )}
        {!right && !editing && (
          <button className="primary drawerToggle" onClick={showRight}>
            <FileStack />
            Draft set · {count} <ChevronRight />
          </button>
        )}
      </MapCanvas>
      {right && (
        <aside className="inspector">
          <div className="inspectorTitle row between">
            <h2>{editing ? 'Draw geometry' : 'Draft set'}</h2>
            <button className="icon" title="Hide draft set" onClick={() => setRight(false)}>
              <PanelRightClose />
            </button>
          </div>
          {editing ? (
            <div className="scroll pad stack">
              <label>
                Save as
                <select value={role} onChange={(e) => choose(e.target.value)}>
                  {['Site boundary', 'Works', 'Multipart boundary', 'Multipart works'].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <p>
                Click the map or enter projected metres in EPSG:{p.srid}. Concept drawings require
                review.
              </p>
              <label className="row">
                <input type="checkbox" checked={snap} onChange={(e) => snapping(e.target.checked)} />
                Snap to vertices within 3 m
              </label>
              <div className="row">
                <button
                  disabled={!edits.length}
                  onClick={() => {
                    reapply([...redo, rings])
                    draw(edits.at(-1)!)
                    keep(edits.slice(0, -1))
                  }}
                >
                  <Undo2 />
                  Undo
                </button>
                <button
                  disabled={!redo.length}
                  onClick={() => {
                    keep([...edits, rings])
                    draw(redo.at(-1)!)
                    reapply(redo.slice(0, -1))
                  }}
                >
                  <Redo2 />
                  Redo
                </button>
              </div>
              {rings.map((ring, i) => (
                <div key={i}>
                  <h4>
                    {!i ? 'Outline' : role.startsWith('Multipart') ? 'Part ' + (i + 1) : 'Hole ' + i}
                  </h4>
                  {ring.map((pt, j) => (
                    <div className="row" key={j}>
                      {pt.map((v, k) => (
                        <input
                          key={k}
                          aria-label={(k ? 'Northing ' : 'Easting ') + (j + 1)}
                          type="number"
                          value={v}
                          onChange={(e) => {
                            const next = structuredClone(rings)
                            next[i][j][k] = +e.target.value
                            change(next)
                          }}
                        />
                      ))}
                      <button
                        title="Delete vertex"
                        onClick={() => {
                          const next = structuredClone(rings)
                          next[i].splice(j, 1)
                          change(next)
                        }}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  ))}
                </div>
              ))}
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault()
                  const f = new FormData(e.currentTarget)
                  add([Number(f.get('x')), Number(f.get('y'))])
                  e.currentTarget.reset()
                }}
              >
                <input required type="number" step="any" name="x" placeholder="Easting" />
                <input required type="number" name="y" step="any" placeholder="Northing" />
                <button title="Add vertex">
                  <Plus />
                </button>
              </form>
              <button
                className="outline"
                onClick={() => change([...rings, []])}
                disabled={rings.at(-1)!.length < 3}
              >
                {role.startsWith('Multipart') ? 'Add part' : 'Add hole'}
              </button>
              <button className="primary" onClick={applyDraw} disabled={rings.some((r) => r.length < 3)}>
                Save drawing
              </button>
              <button onClick={displayDraw}>Cancel</button>
            </div>
          ) : (
            <>
              <div className="scroll">
                <section className="infoBlock">
                  <div className="row between">
                    <div className="row">
                      <MapPin />
                      <strong>{p.code}</strong>
                    </div>
                    <button className="link" onClick={() => open('basis')}>
                      {plan.basis ? (
                        <>
                          <CheckCircle2 />
                          Site confirmed
                        </>
                      ) : (
                        'Confirm site'
                      )}
                    </button>
                  </div>
                  <label className="row between">
                    Design
                    <select
                      aria-label="Design"
                      className="small"
                      value={plan.revision}
                      onChange={(e) => revision(e.target.value)}
                    >
                      {!layers.works?.length && <option value="A">No drawing</option>}
                      {plan.disturbance && <option value="DRAWN">Drawn</option>}
                      {Object.keys(p.layers)
                        .filter((k) => k.startsWith('works_'))
                        .map((k) => (
                          <option key={k} value={k.slice(-1).toUpperCase()}>
                            Revision {k.slice(-1).toUpperCase()}
                          </option>
                        ))}
                    </select>
                  </label>
                </section>
                {review && original && (
                  <div className="note" role="status">
                    Recheck {review.figure} · Set {p.runs.indexOf(original) + 1} · Design{' '}
                    {original.plan.revision} · {surveyName(original.plan)}. Check the current inputs and
                    select the revised design or survey before generating a new set.
                  </div>
                )}
                {note && (
                  <div className="note" role="status">
                    {note}
                  </div>
                )}
                <section className="figureBlock">
                  <div className="row between">
                    <h3>Figures</h3>
                    <span className="tiny">{plan.figures.length} selected</span>
                  </div>
                  <FigureList a={a} plan={plan} update={update} />
                  {standardControl}
                  {!plan.figures.length && <p>Select at least one figure.</p>}
                  {fault && <p className="reason">{fault}</p>}
                </section>
                {a && (
                  <section className="measures">
                    <div className="row between">
                      <h3>Area summary</h3>
                      <span className="tiny">
                        {plan.survey ? 'Survey ' + surveyName(plan) : 'No survey'}
                      </span>
                    </div>
                    {(
                      [
                        ['Site boundary', a.areas.siteM2],
                        ['Works footprint', a.areas.worksM2],
                        ['Native overlap', a.areas.overlapM2],
                        ...(a.areas.gapM2 ? [['Survey gap', a.areas.gapM2]] : []),
                      ] as [string, number | null][]
                    ).map(([s, v]) => (
                      <div className="row between" key={s}>
                        <span>{s}</span>
                        <strong>
                          {s === 'Native overlap' && a.status === 'not_requested'
                            ? 'Not requested'
                            : hectares(v)}
                        </strong>
                      </div>
                    ))}
                    {a.status === 'verified_zero' && (
                      <p className="note">Verified zero · Complete survey and inventory</p>
                    )}
                    {prev && a.changes.overlapM2 != null && a.changes.overlapM2 !== 0 && (
                      <div className="note">
                        Overlap change {a.changes.overlapM2 > 0 ? '+' : ''}
                        {hectares(a.changes.overlapM2)}
                      </div>
                    )}
                  </section>
                )}
              </div>
              <div className="sideFoot">
                {a && (
                  <div className="eligible">
                    <Status hold={!!a.held.length}>
                      {count} of {plan.figures.length} eligible
                    </Status>
                    <span>Internal draft</span>
                  </div>
                )}
                {button}
              </div>
            </>
          )}
        </aside>
      )}
      {modal === 'partial' && (
        <Dialog title="Generate a partial set?" close={() => open('')}>
          <p>The package will be marked incomplete. These figures will be omitted.</p>
          {a?.held.map((k) => (
            <p key={k}>
              {k} · {holds[a.holds[k]!]}
            </p>
          ))}
          <label className="row">
            <input type="checkbox" checked={part} onChange={(e) => setPart(e.target.checked)} />I
            understand the omissions
          </label>
          <div className="actions">
            <button className="primary" disabled={!part || submitting} onClick={generate}>
              Generate {count} ready drafts
            </button>
          </div>
        </Dialog>
      )}
      {modal === 'standard' && <Standards p={p} plan={plan} change={update} close={() => open('')} />}
      {modal === 'request' && (
        <Dialog title="Edit request" close={() => open('')}>
          <label className="row">
            <input
              type="checkbox"
              disabled={!p.layers.vegetation}
              checked={plan.survey}
              onChange={(e) => update({ survey: e.target.checked })}
            />
            Include survey {plan.surveyRevision ?? 'S1'} and field inventory
          </label>
          {p.layers.survey_extent_s2 && (
            <label>
              Survey version
              <select
                disabled={!plan.survey}
                value={plan.surveyRevision ?? 'S1'}
                onChange={(e) => update({ surveyRevision: e.target.value === 'S2' ? 'S2' : 'S1' })}
              >
                <option value="S1">S1 · Original</option>
                <option value="S2">S2 · Corrected survey and inventory</option>
              </select>
            </label>
          )}
          {waterControl}
          {editList}
          {standardControl}
          <p>
            Use the sliders for each figure’s print settings. Instructions propose a selection locally.
            Only Generate saves a new set.
          </p>
          <div className="actions">
            <button className="primary" onClick={() => open('')}>
              Review set
            </button>
          </div>
        </Dialog>
      )}
      {modal === 'basis' && (
        <Dialog title="Confirm site" close={() => open('')}>
          <p>
            {p.caseId === 'PW01'
              ? 'Lot 9103 and lot 9010 disagree. Confirm only the synthetic polygon. '
              : ''}
            Check the boundary against roads and source records. Test use only.
          </p>
          <label>
            Basis of confirmation
            <input value={basis} onChange={(e) => confirm(e.target.value)} />
          </label>
          <div className="actions">
            <button
              disabled={!basis.trim() || !layers.site}
              className="primary"
              onClick={async () => {
                try {
                  const updated = await command(p, 'plan', { plan: { ...plan, basis } })
                  setProject(updated)
                  set(updated.plan)
                  open('')
                } catch (e) {
                  error(e)
                }
              }}
            >
              Confirm site
            </button>
          </div>
        </Dialog>
      )}
      {ids.includes(modal as Figure) && (
        <Dialog title={'Edit ' + modal} close={() => open('')}>
          <LayoutFields
            detailed={p.caseId === 'WB07'}
            id={modal as Figure}
            value={layout}
            change={style}
          />
          <div className="actions">
            <button
              className="primary"
              onClick={() => {
                update({ layouts: { ...plan.layouts, [modal]: layout } })
                open('')
              }}
            >
              Apply to figure
            </button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
