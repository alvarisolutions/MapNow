import { useState, useEffect, useRef, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import {
  Map as MapIcon,
  Layers3,
  Files,
  ArrowLeftRight,
  ClipboardCheck,
  FlaskConical,
  CirclePlay,
  LogOut,
  Inbox,
  Settings,
  ChevronDown,
  FolderOpen,
  Folder,
  Plus,
  Search,
  ArrowRight,
  Upload,
  Archive,
  RotateCcw,
  PenTool,
  MapPin,
  Box,
  X,
  ChevronRight,
} from 'lucide-react'
import { EnquiryAlert } from './EnquiryAlert'
import { Workspace } from './Workspace'
import { Training } from './Training'
const Enquiries =
  import.meta.env.VITE_MAPNOW_PILOT === 'enabled'
    ? lazy(async () => ({ default: (await import('./Enquiries')).Enquiries }))
    : null
const Studio =
  import.meta.env.VITE_MAPNOW_PILOT === 'enabled'
    ? null
    : lazy(async () => ({ default: (await import('./Studio')).Studio }))
import { Outputs, Compare } from './Outputs'

import { api, go, pilot, command, link, Status, error, Dialog, type Props } from './common'
import {
  date,
  hectares,
  holds,
  surveyName,
  type Project,
  type Source,
  type Shape,
} from '../../packages/contracts'
import { titleCase } from '../../packages/contracts/layers'
import './style.css'
import projectStyles from './Projects.module.css'
const Geographic = lazy(() => import('./Geographic'))
type Data = {
  engine: string
  inbox?: boolean
  pending?: number
  projects: Project[]
  cases: { id: string; name: string; objective: string }[]
}
function Projects({ data }: { data: Data }) {
  const [q, filter] = useState(''),
    [archived, toggle] = useState(false)
  const matches = data.projects.filter(
    (p) =>
      p.archived === archived &&
      (p.name + ' ' + p.code + ' ' + p.lead).toLowerCase().includes(q.trim().toLowerCase()),
  )
  return (
    <main className="page">
      <div className="row between wrap">
        <h1>Projects</h1>
        <div className="row wrap">
          {pilot && data.inbox && (
            <button className="outline" onClick={() => go('/enquiries')}>
              <Inbox />
              Demo enquiries {data.pending !== undefined && '· ' + data.pending + ' new'}
            </button>
          )}
          {!pilot && (
            <button className="outline" onClick={() => go('/projects/new?sample')}>
              Open sample
            </button>
          )}
          <button className="primary" onClick={() => go('/projects/new')}>
            <Plus />
            {pilot ? 'Open sample' : 'New project'}
          </button>
        </div>
      </div>
      <div className={'row ' + projectStyles.filters}>
        <input
          aria-label="Search projects"
          placeholder="Search by code, name or lead"
          value={q}
          onChange={(e) => filter(e.target.value)}
        />
        <button className="outline" onClick={() => toggle(!archived)}>
          <Archive />
          {archived ? 'View active' : 'View archived'}
        </button>
      </div>
      <div className={'card tableWrap ' + projectStyles.list}>
        <table aria-label={archived ? 'Archived projects' : 'Active projects'} role="table">
          <thead role="rowgroup">
            <tr role="row">
              {['Project', 'Lead', 'Revision', 'Last activity', 'Ready / held', ''].map((k) => (
                <th role="columnheader" scope="col" key={k} aria-label={k || 'Actions'}>
                  {k}
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {matches.map((p) => {
              const r = p.runs.at(-1)
              return (
                <tr role="row" key={p.id} className={projectStyles.project}>
                  <td role="cell">
                    <button className="link" disabled={p.archived} onClick={() => go(link(p))}>
                      <Folder />
                      {p.code} · {p.name}
                    </button>
                  </td>
                  <td role="cell">
                    <span aria-hidden="true" className={projectStyles.label}>
                      Lead
                    </span>
                    {p.lead}
                  </td>
                  <td role="cell">
                    <span aria-hidden="true" className={projectStyles.label}>
                      Revision
                    </span>
                    {p.plan.revision}
                  </td>
                  <td role="cell">
                    <span aria-hidden="true" className={projectStyles.label}>
                      Last activity
                    </span>
                    {date(p.date)}
                  </td>
                  <td role="cell">
                    <span aria-hidden="true" className={projectStyles.label}>
                      Ready / held
                    </span>
                    {r ? r.ready.length + ' / ' + r.held.length : 'No drafts'}
                  </td>
                  <td role="cell">
                    <button
                      title={archived ? 'Restore' : 'Archive'}
                      onClick={() =>
                        command(p, 'archive')
                          .then(() => go('/projects'))
                          .catch(error)
                      }
                    >
                      {archived ? <RotateCcw /> : <Archive />}
                    </button>
                  </td>
                </tr>
              )
            })}
            {!matches.length && (
              <tr role="row">
                <td role="cell" colSpan={6}>
                  {q.trim()
                    ? 'No matches. Check the code, name or lead.'
                    : archived
                      ? 'No archived projects.'
                      : 'No active projects. Open a sample to make your first draft set.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="row between wrap">
        <p>This workspace is for synthetic examples only. Client intake is disabled.</p>
        <button className="link" onClick={() => go('/training')}>
          <CirclePlay />
          Watch the walkthrough
        </button>
      </div>
    </main>
  )
}
function NewProject({ data }: { data: Data }) {
  const [mode, select] = useState(pilot || location.search ? 'Open sample' : 'Find a site'),
    [name, set] = useState(''),
    [code, identifier] = useState(''),
    [lead, owner] = useState(pilot ? 'Pilot consultant' : 'Local consultant')
  const [q, query] = useState(''),
    [results, display] = useState<any[]>(),
    [chosen, pick] = useState<any[]>([])
  const [busy, wait] = useState(false)
  async function create(caseId: string) {
    wait(true)
    try {
      const p = await api('/projects', {
        caseId,
        name: name || undefined,
        code: code || undefined,
        lead,
        parcelIds: mode === 'Find a site' ? chosen.map((c) => c.id) : undefined,
      })
      go(
        link(
          p,
          mode === 'Upload files' ? 'sources?upload' : mode === 'Draw boundary' ? 'map?draw' : 'map',
        ),
      )
    } catch (e) {
      error(e)
    } finally {
      wait(false)
    }
  }
  return (
    <main className="page">
      <h1>New project</h1>
      <div className="card stack">
        <div className="two">
          <label>
            Project name
            <input
              maxLength={pilot ? 72 : 80}
              value={name}
              onChange={(e) => set(e.target.value)}
              placeholder={pilot ? 'Use the sample name' : 'Project name'}
            />
          </label>
          <label>
            Project code
            <input
              value={code}
              maxLength={20}
              onChange={(e) => identifier(e.target.value)}
              placeholder="Letter or number code"
            />
          </label>
        </div>
        <label>
          Project lead
          <input value={lead} maxLength={50} onChange={(e) => owner(e.target.value)} />
        </label>
        <div className="row wrap">
          {pilot ? (
            <p>Choose a fictional project. Do not enter client details.</p>
          ) : (
            ['Find a site', 'Draw boundary', 'Upload files', 'Open sample'].map((s, i) => {
              const I = [MapPin, PenTool, Upload, Box][i]
              return (
                <button
                  key={s}
                  className={s === mode ? 'active outline' : 'outline'}
                  onClick={() => select(s)}
                >
                  <I />
                  {s}
                </button>
              )
            })
          )}
        </div>
        {mode === 'Open sample' ? (
          data.cases.map((c) => (
            <button className="sample" key={c.id} disabled={busy} onClick={() => create(c.id)}>
              <strong>
                {c.id} · {c.name}
              </strong>
              <p>{c.objective}</p>
              <ArrowRight />
            </button>
          ))
        ) : (
          <>
            {mode === 'Find a site' && (
              <>
                <p>
                  Search the fictional directory by address, locality or lot and plan. Live WA lookup
                  requires approved access.
                </p>
                <form
                  className="row"
                  onSubmit={(e) => {
                    e.preventDefault()
                    pick([])
                    api('/search', { text: q }).then(display).catch(error)
                  }}
                >
                  <input
                    placeholder="10 Redwood Road or Lot 1 T100"
                    value={q}
                    onChange={(e) => query(e.target.value)}
                  />
                  <button className="outline">
                    <Search />
                    Search
                  </button>
                </form>
                {results?.map((c) => (
                  <label key={c.id} className="row">
                    <input
                      type="checkbox"
                      checked={chosen.includes(c)}
                      onChange={() =>
                        pick(chosen.includes(c) ? chosen.filter((v) => v !== c) : [...chosen, c])
                      }
                    />
                    {c.address}, {c.locality} · Lot {c.lot} {c.plan} · 24 Dec 2026
                  </label>
                ))}
                {results?.length === 0 && <p>No test address matched.</p>}
              </>
            )}
            <button
              className="primary"
              disabled={busy || !name || !code || !lead || (mode === 'Find a site' && !chosen.length)}
              onClick={() => create(mode === 'Find a site' ? chosen[0].caseId : 'CUSTOM')}
            >
              Create test project
              <ArrowRight />
            </button>
          </>
        )}
      </div>
    </main>
  )
}
function Sources({ p, setProject }: Props) {
  const [busy, wait] = useState(false),
    [source, select] = useState<Source>(),
    [key, layer] = useState('')
  const upload = useRef<HTMLInputElement>(null)
  const [preview, view] = useState(false)
  const replacement = source?.info.replacement
  const correction = source?.info.correctedSurvey === 'S2'
  const reviewId = new URLSearchParams(location.search).get('review')
  async function bindSource(action: 'useWorks' | 'useSurvey') {
    if (!source || busy) return
    wait(true)
    try {
      const updated = await command(p, action, { sourceId: source.id })
      setProject(updated)
      go(link(p, reviewId ? 'map?review=' + encodeURIComponent(reviewId) : 'map'))
    } catch (e) {
      error(e)
    } finally {
      wait(false)
    }
  }
  async function inspect(file: File) {
    wait(true)
    try {
      const updated = await api(
        '/p/' + p.id + '/upload?version=' + p.version + '&name=' + encodeURIComponent(file.name),
        file,
      )
      setProject(updated)
      select(updated.sources.at(-1))
      layer('')
    } catch (e) {
      error(e)
    } finally {
      wait(false)
    }
  }
  async function apply(site: boolean) {
    const geometries = source!.info.layers[key].map((v: any) => v.geometry)
    const geometry =
      geometries.length === 1
        ? geometries[0]
        : {
            type: 'MultiPolygon',
            coordinates: geometries.flatMap((g: Shape) =>
              g.type === 'Polygon' ? [g.coordinates] : g.coordinates,
            ),
          }
    const plan = {
      ...p.plan,
      ...(site
        ? { site: geometry, basis: '' }
        : { disturbance: geometry, source: 'drawing', revision: 'IMPORT' }),
      concept: true,
    }
    try {
      const updated = await command(p, 'plan', { plan })
      setProject(updated)
      go(link(p))
    } catch (e) {
      error(e)
    }
  }
  return (
    <main className="page">
      <div className="row between wrap">
        <h1>Sources</h1>
        {pilot && p.caseId === 'WB07' ? (
          <p>Survey S1 · WB07 · Fictional inputs only</p>
        ) : pilot ? (
          <button
            className="primary"
            disabled={busy}
            onClick={async () => {
              const existing = p.sources.find((s) => s.info.correctedSurvey === 'S2')
              if (existing) {
                select(existing)
                return
              }
              wait(true)
              try {
                const updated = await command(p, 'trainingSurvey')
                setProject(updated)
                select(updated.sources.at(-1))
                layer('')
              } catch (e) {
                error(e)
              } finally {
                wait(false)
              }
            }}
          >
            Inspect training survey S2
          </button>
        ) : (
          <>
            <input
              ref={upload}
              hidden
              type="file"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) inspect(f)
                e.target.value = ''
              }}
            />
            <button
              className="primary"
              disabled={busy || p.studio}
              onClick={() => upload.current?.click()}
            >
              <Upload />
              {busy ? 'Inspecting…' : 'Upload file'}
            </button>
          </>
        )}
      </div>
      <p>
        {pilot ? (
          p.caseId === 'WB07' ? (
            'Compare designs A, B and C against survey S1. Refer the gap on design C to an ecologist.'
          ) : (
            'Only the supplied training survey is available. Check the revision before using it.'
          )
        ) : (
          <>
            Trusted synthetic files only · 12 MB per source. Inspect the revision, role and coordinate
            system before selecting a replacement. Concept drawings require review.
          </>
        )}
      </p>
      <div className="card">
        {!pilot && p.caseId === 'WB07' && (
          <p className="note">
            <a href={'/api/p/' + p.id + '/trainingDrawing'} download>
              Download the fictional revision D drawing (DXF)
            </a>{' '}
            then upload it to check the footprint, both park exclusions and three grid controls.
          </p>
        )}
        <h3>Source versions</h3>
        {[...p.sources].reverse().map((s) => (
          <button
            className="sample"
            key={s.id}
            onClick={() => {
              select(s)
              layer('')
            }}
          >
            <strong>{s.name}</strong>
            <p>
              {date(s.info.sourceDate || s.info.replacement?.sourceDate || s.date)} ·{' '}
              {s.info.srid ? 'EPSG:' + s.info.srid : 'Check CRS'} ·{' '}
              {s.info.notice ||
                (s.info.reason
                  ? holds[s.info.reason]
                  : s.info.replacement
                    ? 'Works · Revision ' + s.info.replacement.revision
                    : s.info.correctedSurvey
                      ? 'Survey S2 and inventory'
                      : 'Synthetic use')}
            </p>
            <ChevronRight />
          </button>
        ))}
        {!p.sources.length && (
          <p>Upload a GeoPackage, shapefile ZIP, KML, KMZ, GeoJSON, GeoTIFF, PDF, CAD or CSV file.</p>
        )}
      </div>
      {preview && (
        <Dialog title="Geographic preview" close={() => view(false)}>
          <Suspense fallback={<p>Loading geographic view…</p>}>
            <Geographic p={p} />
          </Suspense>
        </Dialog>
      )}
      <div className="card">
        <div className="row between">
          <h3>
            Map layers · Design {p.plan.revision} · Survey {surveyName(p.plan)}
          </h3>
          <button className="link" onClick={() => view(true)}>
            <MapIcon />
            Geographic preview
          </button>
        </div>
        <div className="tableWrap">
          <table>
            <thead>
              <tr>
                <th>Layer</th>
                <th>Features</th>
                <th>Type</th>
                <th>Selected role</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(p.layers).map(([k, v]) => (
                <tr key={k}>
                  <td>{k}</td>
                  <td>{v.length}</td>
                  <td>{v[0]?.geometry.type}</td>
                  <td>
                    {k === p.plan.source
                      ? 'Disturbance'
                      : k.startsWith('works')
                        ? 'Alternate design'
                        : ['vegetation', 'survey_extent', 'vegetation_s2', 'survey_extent_s2'].includes(
                              k,
                            )
                          ? (k.endsWith('_s2') ? 'S2' : 'S1') +
                            (p.plan.survey && k.endsWith('_s2') === (p.plan.surveyRevision === 'S2')
                              ? ' · Selected'
                              : ' · Inactive')
                          : titleCase(k)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {source && (
        <Dialog title={source.name} close={() => select(undefined)}>
          <p className="tiny">
            {source.info.sourceDate ? 'Source' : 'Recorded'} ·{' '}
            {date(source.info.sourceDate || source.date)} ·{' '}
            {source.info.srid ? 'EPSG:' + source.info.srid : 'Check CRS'}
          </p>
          {source.info.verifiedFixture && (
            <p className="note">
              Verified {source.info.verifiedFixture} test kit. Layers are mapped. Confirm the site on the
              map.
            </p>
          )}
          {source.info.reason && <p className="reason">{holds[source.info.reason]}</p>}
          {source.info.notice && <p className="reason">{source.info.notice}</p>}
          {replacement && !source.info.reason && (
            <div className="stack">
              <h3>Replacement works · Revision {replacement.revision}</h3>
              {source.info.registeredDrawing && (
                <p className="note">
                  WB-214 · Three grid controls matched. Two parks excluded. Registered fictional DXF
                  only.
                </p>
              )}
              <p>
                {replacement.layer} · {hectares(replacement.areaM2)} · {replacement.units} · Source{' '}
                {date(replacement.sourceDate)}
              </p>
              <p>
                Keep the confirmed site and inventory. Check this outline against the survey on Map
                before generating a new set.
              </p>
              <button disabled={busy} className="primary" onClick={() => bindSource('useWorks')}>
                Use as Revision {replacement.revision}
              </button>
            </div>
          )}
          {correction && !source.info.reason && (
            <div className="stack">
              <h3>Corrected survey and complete inventory · S2</h3>
              <p>
                Keep the works and site. Previous sets stay linked to their own surveys. A change of
                survey prevents a design-only comparison.
              </p>
              <button disabled={busy} className="primary" onClick={() => bindSource('useSurvey')}>
                Use survey S2
              </button>
            </div>
          )}
          <details>
            <summary>Source details and checksum</summary>
            <p>SHA-256 · {source.hash}</p>
            <pre>
              {JSON.stringify(
                {
                  ...source.info,
                  layers: Array.isArray(source.info.layers) ? source.info.layers : undefined,
                },
                null,
                2,
              )}
            </pre>
          </details>
          {source.info.counts &&
            !source.info.registeredDrawing &&
            !replacement &&
            !correction &&
            !source.info.verifiedFixture && (
              <>
                <label>
                  Map a polygon layer
                  <select value={key} onChange={(e) => layer(e.target.value)}>
                    <option value="">Choose layer</option>
                    {Object.keys(source.info.counts).map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
                {key && source.info.srid === p.srid && (
                  <div className="actions">
                    <button className="outline" onClick={() => apply(true)}>
                      Use as concept site
                    </button>
                    <button className="primary" onClick={() => apply(false)}>
                      Use as concept works
                    </button>
                  </div>
                )}
              </>
            )}
        </Dialog>
      )}
    </main>
  )
}
function Reviews({ data, onSaved }: { data: Data; onSaved: (item: Project) => void }) {
  const [saving, setSaving] = useState(false)
  const inFlight = useRef(false)
  const [text, write] = useState(''),
    [active, open] = useState('')
  const tasks = data.projects.flatMap((p) => p.tasks.map((t) => ({ t, p })))
  return (
    <main className="page">
      <h1>Reviews</h1>
      <p>Review tasks stay in this workspace. No external messages are sent.</p>
      {!tasks.length && (
        <div className="card">
          No reviews requested. Open a generated draft to request a specialist check.
        </div>
      )}
      {tasks.map(({ p, t }) => {
        const r = p.runs.find((r) => r.id === t.runId)!
        async function submit(back: boolean) {
          if (inFlight.current || !text.trim()) return
          inFlight.current = true
          setSaving(true)
          try {
            const saved: Project = await command(p, 'comment', {
              task: t.id,
              message: text,
              return: back,
            })
            // Publish the server's new version in the same render as closing the response.
            onSaved(saved)
            open('')
            write('')
          } catch (e) {
            error(e)
          } finally {
            inFlight.current = false
            setSaving(false)
          }
        }
        return (
          <div className="card stack" key={t.id}>
            <div className="row between">
              <strong>
                {p.name} · {t.figure} · {titleCase(t.discipline)}
              </strong>
              <Status hold={t.state !== 'Rechecked'}>{t.state}</Status>
            </div>
            <small>
              Set {p.runs.indexOf(r) + 1} · Design {r.plan.revision} · Survey {surveyName(r.plan)} · Run{' '}
              {r.id}
            </small>
            <p>
              {date(t.date)} · {t.question}
            </p>
            {r.holds[t.figure] && <p className="reason">Original hold · {holds[r.holds[t.figure]!]}</p>}
            {t.events.map((v, index) => (
              <small key={index}>{v}</small>
            ))}
            <div className="row wrap">
              <button
                className="outline"
                onClick={() => go(link(p, 'runs/' + r.id + '?figure=' + t.figure))}
              >
                View evidence
              </button>
              {t.rerunId && (
                <button onClick={() => go(link(p, 'runs/' + t.rerunId + '?figure=' + t.figure))}>
                  View rerun
                </button>
              )}
              {t.state !== 'Rechecked' && (
                <>
                  <button
                    disabled={saving || active === t.id}
                    onClick={() => {
                      write('')
                      open(t.id)
                    }}
                  >
                    Respond
                  </button>
                  <button disabled={saving} onClick={() => go(link(p, 'sources?review=' + t.id))}>
                    Attach source
                  </button>
                  {t.state === 'Returned for rerun' && (
                    <button
                      disabled={saving}
                      className="primary"
                      onClick={() => go(link(p, 'map?review=' + t.id))}
                    >
                      Prepare rerun
                    </button>
                  )}
                </>
              )}
            </div>
            {active === t.id && (
              <>
                <textarea
                  aria-label="Review response"
                  disabled={saving}
                  maxLength={500}
                  value={text}
                  onChange={(e) => write(e.target.value)}
                />
                <div className="row wrap">
                  <button disabled={saving || !text.trim()} onClick={() => submit(false)}>
                    Add comment
                  </button>
                  <button
                    className="primary"
                    disabled={saving || !text.trim()}
                    onClick={() => submit(true)}
                  >
                    Return for rerun
                  </button>
                  <button
                    className="link"
                    disabled={saving}
                    onClick={() => {
                      open('')
                      write('')
                    }}
                  >
                    Cancel
                  </button>
                  {saving && <small role="status">Saving response…</small>}
                </div>
              </>
            )}
          </div>
        )
      })}
    </main>
  )
}
function Admin({ data }: { data: Data }) {
  return (
    <main className="page">
      <h1>Workspace settings</h1>
      <div className="card stack">
        <h3>{pilot ? 'Invited pilot' : 'Local test workspace'}</h3>
        <p>
          {pilot ? 'Pilot consultant' : 'Local consultant'} · {data.engine} with PostGIS · Synthetic data
          only · Australia/Perth
        </p>
        <p>
          Test profile v1 · A3 landscape · Grid north · Internal drafts only.{' '}
          {pilot
            ? 'Fictional work is stored in your own pilot account.'
            : 'Local files remain on this computer until removed.'}
        </p>
      </div>
      <div className="card">
        <h3>Integration checks</h3>
        {[
          ...(!pilot
            ? [['Invitations, MFA and roles', 'Workspace administrator · Auth configuration required']]
            : []),
          ['WA addresses, lots and imagery', 'Data steward · Provider credentials and rights required'],
          ['DBCA wetlands and DWER drainage', 'Data steward · Commercial use approval required'],
          [
            'DWG conversion and registration',
            'Cartographer · Converter and representative files required',
          ],
          [
            'QGIS layouts and GIS handover',
            'Cartographer · Approved templates and vector rights required',
          ],
          ['External AI', 'Workspace administrator · Provider approval required'],
        ].map(([k, v]) => (
          <div className="row between record" key={k}>
            <div>
              <strong>{k}</strong>
              <p>{v}</p>
            </div>
            <Status hold>Blocked</Status>
          </div>
        ))}
      </div>
      <div className="card">
        <h3>Workspace activity</h3>
        {data.projects.map((p) => (
          <details key={p.id}>
            <summary>{p.name}</summary>
            {p.events.map((e) => (
              <p key={e.at}>
                {date(e.at)} · {e.message}
              </p>
            ))}
          </details>
        ))}
      </div>
    </main>
  )
}
function App() {
  const [route, navigate] = useState(location.pathname + location.search),
    [data, refresh] = useState<Data>(),
    [p, set] = useState<Project>(),
    [menu, open] = useState(false),
    [notice, warn] = useState(''),
    [loadFailure, reportFailure] = useState('')
  const path = route.split('?')[0],
    parts = path.split('/'),
    tab = parts[3] || 'map'
  const [counter, count] = useState(0)
  useEffect(() => {
    const pop = () => {
      navigate(location.pathname + location.search)
      count((x) => x + 1)
      open(false)
    }
    const notify = (e: any) => warn(e.detail)
    addEventListener('notice', notify)
    addEventListener('popstate', pop)
    return () => {
      removeEventListener('notice', notify)
      removeEventListener('popstate', pop)
    }
  }, [])
  useEffect(() => {
    let live = true
    reportFailure('')
    if (path === '/training' && !pilot) return
    // Reviews can save a newer project version outside its workspace.
    // Reopen the project before enabling source uploads or another rerun.
    if (parts[1] !== 'p') set(undefined)
    async function load() {
      const data: Data = await api('/projects')
      if (!live) return
      // A slow list response can predate a confirmed review. Never put an older
      // version back, and never retain a project missing from the server's list.
      refresh((current) => {
        if (!current) return data
        const known = new Map(current.projects.map((item) => [item.id, item]))
        return {
          ...data,
          projects: data.projects.map((item) => {
            const prior = known.get(item.id)
            return prior && prior.version > item.version ? prior : item
          }),
        }
      })
      if (path === '/') {
        const first = data.projects.find((p) => !p.archived)
        history.replaceState({}, '', first ? link(first) : '/projects')
        navigate(location.pathname)
        return
      }
      if (parts[1] === 'p') {
        const item = await api<Project>('/p/' + parts[2])
        if (live)
          set((current) => (current?.id === item.id && current.version > item.version ? current : item))
      }
    }
    load().catch((e) => {
      if (live) reportFailure(e.message)
    })
    return () => {
      live = false
    }
  }, [route, counter])
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => warn(''), 6500)
      return () => clearTimeout(t)
    }
  }, [notice])
  const project = parts[1] === 'p' && p?.id === parts[2] ? p : undefined
  const props = project && { p: project, setProject: set }
  return (
    <div className="app">
      <header>
        <button className="brand" aria-label="MapNow projects" onClick={() => go('/projects')}>
          <img width="34" height="34" src="/mark.svg" alt="" />
          MapNow
        </button>
        <button className="project" onClick={() => open(!menu)} aria-expanded={menu}>
          <FolderOpen />
          <span>{project?.name || 'Workspace'}</span>
          <ChevronDown />
        </button>
        {project && <span className="tag">{project.studio ? 'Test Studio' : 'Synthetic'}</span>}
        <nav>
          {project &&
            [
              ['map', 'Map', MapIcon],
              ['sources', 'Sources', Layers3],
              ['runs', 'Drafts', Files],
              ['compare', 'Compare', ArrowLeftRight],
            ].map(([k, t, I]: any) => (
              <button
                key={k}
                className={tab === k ? 'selected' : ''}
                onClick={() => go(link(project, k))}
              >
                <I />
                {t}
              </button>
            ))}
        </nav>
        <div className="rightNav">
          {pilot && data?.inbox && (
            <EnquiryAlert
              count={data.pending}
              change={(n) =>
                refresh((current) =>
                  current?.inbox
                    ? n === null
                      ? { ...current, inbox: false, pending: undefined }
                      : current.pending === n
                        ? current
                        : { ...current, pending: n }
                    : current,
                )
              }
            />
          )}
          {!pilot && (
            <button
              className={path === '/test-studio' ? 'active' : ''}
              title="Test Studio"
              onClick={() => go('/test-studio')}
            >
              <FlaskConical />
              <span>Test Studio</span>
            </button>
          )}
          <button aria-label="Reviews" title="Reviews" onClick={() => go('/reviews')}>
            <ClipboardCheck />
          </button>
          <button
            aria-label="Workspace settings"
            title="Workspace settings"
            onClick={() => go('/settings')}
          >
            <Settings />
          </button>
          <button
            className="avatar"
            title="Workspace menu"
            aria-label="Workspace menu"
            aria-expanded={menu}
            onClick={() => open(!menu)}
          >
            {pilot ? 'PC' : 'LC'}
          </button>
        </div>
        {menu && (
          <>
            <div className="dismiss" onClick={() => open(false)} />
            <div className="navMenu">
              <button onClick={() => go('/projects')}>
                <Folder />
                All projects
              </button>
              <button onClick={() => go('/projects/new')}>
                <Plus />
                New project
              </button>
              {!pilot && (
                <button onClick={() => go('/test-studio')}>
                  <FlaskConical />
                  Test Studio
                </button>
              )}
              {pilot && data?.inbox && (
                <button onClick={() => go('/enquiries')}>
                  <Inbox />
                  Demo enquiries
                </button>
              )}
              <button onClick={() => go('/reviews')}>
                <ClipboardCheck />
                Reviews
              </button>
              <button onClick={() => go('/settings')}>
                <Settings />
                Settings
              </button>
              <button onClick={() => go('/training')}>
                <CirclePlay />
                Training
              </button>
              {pilot && (
                <button
                  onClick={async () => {
                    try {
                      const receipt = await api<{ signedOut: boolean; revoked: boolean }>(
                        '/session/sign-out',
                        {},
                      )
                      for (const key of Object.keys(sessionStorage))
                        if (key.startsWith('draft-')) sessionStorage.removeItem(key)
                      location.replace(receipt.revoked ? '/' : '/sign-in?closed=local')
                    } catch (e) {
                      error(e)
                    }
                  }}
                >
                  <LogOut />
                  Sign out
                </button>
              )}
              <small>{pilot ? 'Invited pilot' : 'Local consultant'} · Synthetic only</small>
            </div>
          </>
        )}
      </header>
      {notice && (
        <div role="alert" className="toast">
          {notice}
          <button title="Dismiss" onClick={() => warn('')}>
            <X />
          </button>
        </div>
      )}
      {path === '/training' && (!pilot || data) ? (
        <Training />
      ) : loadFailure ? (
        <main className="empty">
          <h1>We couldn’t open {parts[1] === 'p' ? 'this project' : 'the workspace'}.</h1>
          <p role="alert">{loadFailure}</p>
          <div className="row wrap">
            <button className="primary" onClick={() => count((x) => x + 1)}>
              <RotateCcw />
              Try again
            </button>
            {parts[1] === 'p' && (
              <button className="outline" onClick={() => go('/projects')}>
                All projects
              </button>
            )}
            <button className="link" onClick={() => go('/training')}>
              Training
            </button>
          </div>
        </main>
      ) : !data ? (
        <div className="empty">Opening workspace…</div>
      ) : path === '/projects' ? (
        <Projects data={data} />
      ) : path === '/projects/new' ? (
        <NewProject data={data} />
      ) : path === '/enquiries' && Enquiries && data.inbox ? (
        <Suspense fallback={<div className="empty">Opening demo enquiries…</div>}>
          <Enquiries />
        </Suspense>
      ) : path === '/settings' ? (
        <Admin data={data} />
      ) : path === '/test-studio' && Studio ? (
        <Suspense fallback={<div className="empty">Opening Test Studio…</div>}>
          <Studio engine={data.engine} />
        </Suspense>
      ) : path === '/reviews' ? (
        <Reviews
          data={data}
          onSaved={(saved) =>
            refresh(
              (current) =>
                current && {
                  ...current,
                  projects: current.projects.map((item) =>
                    item.id === saved.id && item.version < saved.version ? saved : item,
                  ),
                },
            )
          }
        />
      ) : path === '/sign-in' ? (
        <div className="empty">
          <img width="64" height="64" src="/mark.svg" alt="" />
          <h1>MapNow</h1>
          <p>Invitation-only access is unavailable until Supabase Auth is configured.</p>
          <button className="primary" onClick={() => go('/projects')}>
            Open local examples
          </button>
        </div>
      ) : props ? (
        <div className="route" key={props.p.id}>
          {tab === 'sources' ? (
            <Sources {...props} />
          ) : tab === 'runs' ? (
            <Outputs key={route} {...props} id={parts[4]} />
          ) : tab === 'compare' ? (
            <Compare {...props} />
          ) : (
            <Workspace {...props} />
          )}
        </div>
      ) : parts[1] === 'p' && parts[2] ? (
        <div className="empty">Opening project…</div>
      ) : (
        <main className="empty">
          <h1>Page unavailable</h1>
          <button className="primary" onClick={() => go('/projects')}>
            All projects
          </button>
        </main>
      )}
    </div>
  )
}
const SignIn =
  import.meta.env.VITE_MAPNOW_PILOT === 'enabled'
    ? lazy(async () => ({ default: (await import('./SignIn')).SignIn }))
    : null
createRoot(document.getElementById('root')!).render(
  SignIn && location.pathname === '/sign-in' ? (
    <Suspense fallback={<div className="empty">Opening sign-in…</div>}>
      <SignIn />
    </Suspense>
  ) : (
    <App />
  ),
)
