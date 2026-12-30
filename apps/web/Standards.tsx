import { useEffect, useRef, useState } from 'react'
import { Download, Save, Trash2, Upload } from 'lucide-react'
import type { Plan, Project } from '../../packages/contracts'
import {
  applyStandard,
  examples,
  figureNumber,
  isExample,
  matchingExample,
  logoSize,
  standardMark,
  standardSchema,
  type Standard,
} from '../../packages/contracts/standards'
import { Dialog, pilot } from './common'
import s from './Standards.module.css'

const storage = 'mapnow.print.v1'
function stored(): Standard[] {
  if (pilot) return []
  try {
    const saved = JSON.parse(localStorage.getItem(storage) || '[]')
    return Array.isArray(saved) ? saved.slice(0, 12).map((value) => standardSchema.parse(value)) : []
  } catch {
    return []
  }
}
async function pixels(file: File) {
  if (file.size > 1600000 || file.size < 33) throw Error('Choose a PNG up to 1.6 MB.')
  const data = new DataView(await file.slice(0, 24).arrayBuffer())
  if (
    data.getUint32(0) !== 0x89504e47 ||
    data.getUint32(4) !== 0x0d0a1a0a ||
    data.getUint32(12) !== 0x49484452 ||
    data.getUint32(16) > 2048 ||
    data.getUint32(20) > 2048
  )
    throw Error('Choose a PNG up to 2048 pixels wide and high.')
  const image = await createImageBitmap(file)
  try {
    const c = document.createElement('canvas')
    c.width = c.height = logoSize
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, logoSize, logoSize)
    ctx.imageSmoothingQuality = 'high'
    const scale = logoSize / Math.max(image.width, image.height)
    const w = image.width * scale,
      h = image.height * scale
    ctx.drawImage(image, (logoSize - w) / 2, (logoSize - h) / 2, w, h)
    const rgb = ctx.getImageData(0, 0, logoSize, logoSize).data
    let compact = '',
      coloured = 0
    for (let i = 0; i < rgb.length; i += 4) {
      compact += String.fromCharCode(rgb[i], rgb[i + 1], rgb[i + 2])
      if (Math.min(rgb[i], rgb[i + 1], rgb[i + 2]) < 200) coloured++
    }
    if (coloured < 60) throw Error('This mark is too light on white. Choose a darker logo.')
    return btoa(compact)
  } finally {
    image.close()
  }
}
function Mark({ standard }: { standard: Standard }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!standard.pixels || !canvas.current) return
    const ctx = canvas.current.getContext('2d')!
    const image = ctx.createImageData(logoSize, logoSize),
      raw = atob(standard.pixels)
    for (let i = 0, j = 0; i < image.data.length; i++)
      image.data[i] = i % 4 === 3 ? 255 : raw.charCodeAt(j++)
    ctx.putImageData(image, 0, 0)
  }, [standard.pixels])
  return standard.pixels ? (
    <canvas ref={canvas} width={logoSize} height={logoSize} aria-label="Company mark" />
  ) : (
    <img src={'data:image/svg+xml,' + encodeURIComponent(standardMark(standard))} alt="" />
  )
}
export function Standards({
  p,
  plan,
  change,
  close,
}: {
  p: Project
  plan: Plan
  change: (v: Partial<Plan>) => void
  close: () => void
}) {
  const [library, save] = useState(stored)
  const [value, set] = useState<Standard>(plan.standard ?? examples[0])
  const [note, inform] = useState('')
  const [failure, fail] = useState('')
  const [busy, wait] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const logo = useRef<HTMLInputElement>(null)
  const [selected, pick] = useState(() => {
    if (!plan.standard) return '0'
    const index = matchingExample(plan.standard)
    return index < 0 ? 'custom' : String(index)
  })
  const choices = [...examples, ...library]
  const valid = standardSchema.safeParse(value)
  const approved =
    value.datasets.some((id) => id === p.caseId) &&
    (!plan.survey || value.surveys.includes(plan.surveyRevision ?? 'S1'))
  function reset() {
    inform('')
    fail('')
  }
  function update(v: Partial<Standard>) {
    reset()
    set({ ...value, ...v })
    pick('custom')
  }
  function write(next: Standard[]) {
    if (next.length > 12)
      throw Error('This browser already has twelve standards. Export one before removing it.')
    localStorage.setItem(storage, JSON.stringify(next))
    save(next)
  }
  async function task(action: () => Promise<void>) {
    wait(true)
    reset()
    try {
      await action()
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Could not read this file.')
    } finally {
      wait(false)
    }
  }
  const problem = !valid.success
    ? valid.error.issues[0].message
    : !approved
      ? 'Select a standard that permits the current dataset and survey.'
      : ''
  return (
    <Dialog title="Consultancy standard" close={close}>
      <div className={'stack ' + s.editor}>
        <p>
          Preview how a design sheet would look. Applying a standard sets the layout and automatic scale
          on all five figures. Your edited titles and earlier drafts stay intact.
        </p>
        <label>
          Print standard
          <select
            value={selected}
            onChange={(e) => {
              reset()
              pick(e.target.value)
              set(choices[+e.target.value])
            }}
          >
            {choices.map((v, i) => (
              <option key={i} value={i}>
                {v.company}
                {i < 2 ? ' · Fictional' : ' · Saved'}
              </option>
            ))}
            {selected === 'custom' && (
              <option value="custom" disabled>
                Custom settings
              </option>
            )}
          </select>
        </label>
        <div className={s.preview}>
          <Mark standard={value} />
          <div>
            <strong>{value.company}</strong>
            <small>Internal draft</small>
          </div>
          <div className={s.work}>
            <b style={{ borderColor: value.boundary }} />
            Site
            <b style={{ borderColor: value.works, borderStyle: value.symbol }} />
            Works
          </div>
          <div className={s.index} style={{ backgroundColor: value.header }}>
            Figure<strong>{figureNumber(value, 'F02')}</strong>
          </div>
        </div>
        <p className="tiny">
          {value.paper} · {value.portrait ? 'Portrait' : 'Landscape'} ·{' '}
          {value.legend === 'left' ? 'Left' : 'Right'} key ·{' '}
          {value.waterWorks ? 'Works on F03' : 'Water only on F03'}
        </p>
        {pilot ? (
          <p>
            Only fictional standards and the supplied training datasets are available in this workspace.
          </p>
        ) : (
          <>
            <details>
              <summary>Configure logo, colours and layout</summary>
              <div className="stack">
                <label>
                  Practice name
                  <input
                    maxLength={32}
                    value={value.company}
                    onChange={(e) => update({ company: e.target.value })}
                  />
                </label>
                <div className="row wrap">
                  <button className="outline" onClick={() => logo.current?.click()} disabled={busy}>
                    <Upload />
                    Choose PNG mark
                  </button>
                  <button
                    className="link"
                    onClick={() =>
                      update({
                        mark: value.mark === 'estuary' ? 'canopy' : 'estuary',
                        pixels: undefined,
                      })
                    }
                  >
                    Use {value.mark === 'estuary' ? 'tree' : 'estuary'} mark
                  </button>
                </div>
                <input
                  type="file"
                  ref={logo}
                  hidden
                  accept=".png,image/png"
                  aria-label="Logo file"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (f) void task(async () => update({ pixels: await pixels(f), mark: 'custom' }))
                  }}
                />
                <p className="tiny">
                  Use a fictional mark you can share. A square copy is included in local project records
                  and exports. PNG up to 1.6 MB and 2048 pixels per side.
                </p>
                <div className={s.colours}>
                  {(['header', 'boundary', 'works'] as const).map((k) => (
                    <label key={k}>
                      {k === 'header' ? 'Title block' : k === 'boundary' ? 'Site' : 'Works'}
                      <input
                        type="color"
                        value={value[k]}
                        onChange={(e) => update({ [k]: e.target.value })}
                      />
                      {value[k]}
                    </label>
                  ))}
                </div>
                <div className="two">
                  <label>
                    Number prefix
                    <input
                      value={value.series}
                      maxLength={3}
                      onChange={(e) => update({ series: e.target.value })}
                    />
                  </label>
                  <label>
                    First figure
                    <input
                      type="number"
                      min={1}
                      max={95}
                      value={value.first || ''}
                      onChange={(e) => update({ first: Number(e.target.value) })}
                    />
                  </label>
                  <label>
                    Default paper
                    <select
                      value={value.paper}
                      onChange={(e) => update({ paper: e.target.value === 'A3' ? 'A3' : 'A4' })}
                    >
                      <option>A3</option>
                      <option>A4</option>
                    </select>
                  </label>
                  <label>
                    Page orientation
                    <select
                      value={value.portrait ? 'Portrait' : 'Landscape'}
                      onChange={(e) => update({ portrait: e.target.value === 'Portrait' })}
                    >
                      <option>Landscape</option>
                      <option>Portrait</option>
                    </select>
                  </label>
                  <label>
                    Key position
                    <select
                      value={value.legend}
                      onChange={(e) => update({ legend: e.target.value === 'left' ? 'left' : 'right' })}
                    >
                      <option value="left">Left</option>
                      <option value="right">Right</option>
                    </select>
                  </label>
                  <label>
                    Works line
                    <select
                      value={value.symbol}
                      onChange={(e) =>
                        update({ symbol: e.target.value === 'solid' ? 'solid' : 'dashed' })
                      }
                    >
                      <option value="solid">Solid</option>
                      <option value="dashed">Dashed</option>
                    </select>
                  </label>
                </div>
                <label className="row">
                  <input
                    type="checkbox"
                    checked={value.waterWorks}
                    onChange={(e) => update({ waterWorks: e.target.checked })}
                  />{' '}
                  Include the works outline on F03
                </label>
              </div>
            </details>
            <details>
              <summary>Approved training datasets and surveys</summary>
              <div className="stack">
                <p>
                  Restrict this standard to checked source packages. MapNow verifies the selected files
                  before generation.
                </p>
                {(['MN00', 'WB07'] as const).map((id) => (
                  <label key={id} className="row">
                    <input
                      type="checkbox"
                      checked={value.datasets.includes(id)}
                      onChange={(e) =>
                        update({
                          datasets: e.target.checked
                            ? [...value.datasets, id]
                            : value.datasets.filter((v) => v !== id),
                        })
                      }
                    />
                    {id === 'MN00' ? 'MN00 · Redwood Road' : 'WB07 · Wattlebend'}
                  </label>
                ))}
                {(['S1', 'S2'] as const).map((id) => (
                  <label key={id} className="row">
                    <input
                      type="checkbox"
                      checked={value.surveys.includes(id)}
                      onChange={(e) =>
                        update({
                          surveys: e.target.checked
                            ? [...value.surveys, id]
                            : value.surveys.filter((v) => v !== id),
                        })
                      }
                    />
                    {id === 'S1' ? 'S1 · Original field inventory' : 'S2 · Redwood Road correction'}
                  </label>
                ))}
              </div>
            </details>
            <div className="row wrap">
              <button
                className="outline"
                disabled={busy || !valid.success || isExample(value)}
                onClick={() =>
                  void task(async () => {
                    const ready = standardSchema.parse(value)
                    if (library.some((v) => v.company === ready.company))
                      throw Error(
                        'A saved standard has this name. Use another name or remove the earlier copy.',
                      )
                    write([...library, ready])
                    pick(String(2 + library.length))
                    inform('Saved in this browser.')
                  })
                }
              >
                <Save />
                Save copy
              </button>
              <button
                className="link"
                disabled={busy || !valid.success}
                onClick={() => {
                  const url = URL.createObjectURL(
                    new Blob([JSON.stringify(standardSchema.parse(value), null, 2)], {
                      type: 'application/json',
                    }),
                  )
                  const a = document.createElement('a')
                  a.download = 'MapNow-standard.json'
                  a.href = url
                  a.click()
                  setTimeout(() => URL.revokeObjectURL(url), 3000)
                }}
              >
                <Download />
                Export
              </button>
              <button className="link" disabled={busy} onClick={() => file.current?.click()}>
                <Upload />
                Import
              </button>
              <input
                type="file"
                ref={file}
                hidden
                aria-label="Print standard file"
                accept=".json"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (f)
                    void task(async () => {
                      if (f.size > 100000) throw Error('Select a standard under 100 kB.')
                      const parsed = standardSchema.safeParse(JSON.parse(await f.text()))
                      if (!parsed.success)
                        throw Error('This file is not a version 1 MapNow print standard.')
                      update(parsed.data)
                      inform('Imported for preview. Save a copy to keep it in this browser.')
                    })
                }}
              />
              {Number(selected) >= 2 && (
                <button
                  className="link"
                  onClick={() =>
                    void task(async () => {
                      write(library.filter((_, i) => i !== Number(selected) - 2))
                      pick('custom')
                      inform(
                        'Removed from this browser. The current preview and earlier drafts are unchanged.',
                      )
                    })
                  }
                >
                  <Trash2 />
                  Remove saved copy
                </button>
              )}
            </div>
          </>
        )}
        {note && <p role="status">{note}</p>}
        {(failure || problem) && (
          <p role="alert" className="reason">
            {failure || problem}
          </p>
        )}
        <div className="actions">
          <button
            className="link"
            onClick={() => {
              change(applyStandard(plan, undefined, p.caseId === 'WB07'))
              close()
            }}
          >
            Reset to MapNow
          </button>
          <button
            className="primary"
            disabled={busy || !valid.success || !approved}
            onClick={() => {
              change(applyStandard(plan, standardSchema.parse(value)))
              close()
            }}
          >
            Apply standard
          </button>
        </div>
      </div>
    </Dialog>
  )
}
