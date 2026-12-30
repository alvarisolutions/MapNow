import { useState, useRef, useLayoutEffect, useId, type ReactNode } from 'react'
import {
  Maximize,
  Minus,
  Plus,
  MousePointer2,
  PenTool,
  Ruler,
  X,
  LocateFixed,
  PanelLeftOpen,
  SlidersHorizontal,
  Undo2,
} from 'lucide-react'
import {
  bounds,
  points,
  hectares,
  type Shape,
  type Project,
  type Assessment,
  type Plan,
  type Point,
  type Feature,
} from '../../packages/contracts'
import { palette, visible, titleCase, colors } from '../../packages/contracts/layers'
import { mapIllustration, mapName, lotSketch, redwood } from '../../packages/contracts/redwood'
import { Basemap } from './Basemap'
export type Camera = { x: number; y: number; z: number }
type Props = {
  p: Project
  plan: Plan
  a?: Assessment
  opacity?: Record<string, number>
  camera?: Camera
  move?: (c: Camera) => void
  children?: ReactNode
  edit?: Point[][]
  add?: (pt: Point) => void
  draw?: () => void
  panel?: () => void
  inspect?: () => void
  compact?: boolean
  overlay?: boolean
  extent?: Shape[]
  swipe?: 'prior' | 'current'
}

export function MapCanvas({
  p,
  plan,
  a,
  opacity = {},
  children,
  edit,
  add,
  draw,
  panel,
  inspect,
  camera,
  move,
  compact = false,
  overlay = false,
  extent,
  swipe,
}: Props) {
  const svg = useRef<SVGSVGElement>(null),
    uid = useId().replaceAll(':', '')
  const [size, resize] = useState([900, 700]),
    [w, h] = size
  const [local, setLocal] = useState<Camera>()
  const [hover, setHover] = useState<Point>()
  const [info, show] = useState<{ f: Feature; k: string }>()
  const [measure, setMeasure] = useState<Point[]>()
  const drag = useRef<{ x: number; y: number; c: Camera; distance: number } | null>(null)
  const l = visible(p, plan, a)
  const base = l.site?.[0]?.geometry || p.layers.parcels?.[0]?.geometry
  const [west, south, east, north] = extent?.length
    ? bounds(extent)
    : base
      ? bounds([base])
      : [389970, 6459970, 390330, 6460190]
  const cx = (west + east) / 2,
    cy = (north + south) / 2
  // Keep the complete survey inside the view with room for the request bar.
  // Only the fictional subdivision has this inset and survey extent.
  const subdivision = p.caseId === 'WB07' && !plan.site && !extent?.length && !compact
  const fitScale = Math.min(
    (w * (compact ? 0.73 : subdivision ? 0.765 : 0.66)) / (east - west),
    (h * (compact ? 0.68 : subdivision && h >= 790 ? 0.675 : subdivision && h >= 670 ? 0.625 : 0.57)) /
      (north - south),
  )
  const c = camera || local || { x: cx, y: cy - (compact ? 0 : 10), z: 1 }
  const scale = fitScale * c.z
  const update = (value: Camera) => {
    value.z = Math.min(50, Math.max(0.12, value.z))
    ;(move || setLocal)(value)
  }
  const pos = ([x, y]: Point) => [(x - c.x) * scale + w / 2, (c.y - y) * scale + h / 2]
  const ground = (x: number, y: number): Point => {
    const b = svg.current!.getBoundingClientRect()
    return [(x - b.left - w / 2) / scale + c.x, c.y - (y - b.top - h / 2) / scale]
  }
  function zoom(f: number, pt?: Point) {
    const z = Math.min(50, Math.max(0.12, c.z * f)),
      m = 1 - c.z / z
    update({ z, x: pt ? c.x + (pt[0] - c.x) * m : c.x, y: pt ? c.y + (pt[1] - c.y) * m : c.y })
  }
  useLayoutEffect(() => {
    const obs = new ResizeObserver(([{ contentRect: r }]) => {
      if (r.width && r.height) resize([r.width, r.height])
    })
    obs.observe(svg.current!)
    return () => obs.disconnect()
  }, [])
  const path = (g: Shape) => {
    const line = (ps: Point[]) => (ps.length ? 'M' + ps.map((pt) => pos(pt).join(',')).join('L') : '')
    const polygon = (rs: Point[][]) => rs.map((r) => line(r) + 'Z').join('')
    return g.type === 'Polygon'
      ? polygon(g.coordinates)
      : g.type === 'MultiPolygon'
        ? g.coordinates.map(polygon).join('')
        : g.type === 'LineString'
          ? line(g.coordinates)
          : g.type === 'MultiLineString'
            ? g.coordinates.map(line).join('')
            : ''
  }
  const shown = [
    'parcels',
    ...(p.caseId === 'WB07' ? [] : ['roads']),
    'wetlands',
    'drainage',
    'vegetation',
    ...(p.caseId === 'WB07' ? ['roads'] : []),
    'survey_extent',
    'retention',
    'earthworks',
    'envelope',
    'works',
    ...(!overlay && !compact ? ['streets', 'lots', 'open_space', 'trees', 'quadrats'] : []),
    ...(!compact ? ['overlap'] : []),
    ...(overlay ? ['added', 'removed'] : []),
    'site',
    'gap',
  ]
  const length = (measure || []).reduce(
    (s, pt, i, arr) => s + (i ? Math.hypot(pt[0] - arr[i - 1][0], pt[1] - arr[i - 1][1]) : 0),
    0,
  )
  const bar = [5000, 2000, 1000, 500, 200, 100, 50, 25, 10, 5, 2, 1].find((n) => n * scale < 115) || 1
  const plate = mapIllustration(p)
  const [bx, by] = pos([plate?.e ?? redwood.e, plate?.n ?? redwood.n])
  const aerial = plate && opacity.context !== 0
  const sketch = lotSketch(p, plan)
  return (
    <div className={'canvas ' + (compact ? 'compact' : '')}>
      <svg
        ref={svg}
        width="100%"
        height="100%"
        role="application"
        aria-label="Projected test map. Arrow keys pan, plus and minus zoom."
        tabIndex={0}
        style={{ cursor: edit || measure ? 'crosshair' : 'grab' }}
        onKeyDown={(e) => {
          const d = 40 / scale
          if (e.key === '+' || e.key === '=') zoom(1.3)
          if (e.key === '-') zoom(0.77)
          if (e.key.startsWith('Arrow')) {
            e.preventDefault()
            update({
              ...c,
              x: c.x + (e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0),
              y: c.y + (e.key === 'ArrowUp' ? d : e.key === 'ArrowDown' ? -d : 0),
            })
          }
        }}
        onWheel={(e) => zoom(e.deltaY > 0 ? 0.85 : 1.18, ground(e.clientX, e.clientY))}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          drag.current = { x: e.clientX, y: e.clientY, c, distance: 0 }
          svg.current!.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const pt = ground(e.clientX, e.clientY)
          setHover(pt)
          const v = drag.current
          if (v) {
            v.distance = Math.hypot(e.clientX - v.x, e.clientY - v.y)
            if (v.distance > 3)
              update({
                ...v.c,
                x: v.c.x - (e.clientX - v.x) / scale,
                y: v.c.y + (e.clientY - v.y) / scale,
              })
          }
        }}
        onPointerCancel={() => (drag.current = null)}
        onPointerUp={(e) => {
          const d = drag.current
          drag.current = null
          if (!d || d.distance > 3 || swipe) return
          const pt = ground(e.clientX, e.clientY)
          if (edit) add?.(pt)
          else if (measure) setMeasure([...measure, pt])
          else {
            const el = document
              .elementFromPoint(e.clientX, e.clientY)
              ?.closest('[data-layer]') as SVGElement | null
            const key = el?.dataset.layer
            show(key ? { k: key, f: l[key][Number(el!.dataset.i)] } : undefined)
          }
        }}
      >
        <defs>
          <pattern
            id={uid + 'grid'}
            width={50 * scale}
            height={50 * scale}
            x={bx}
            y={by}
            patternUnits="userSpaceOnUse"
          >
            <path
              d={`M0 0H${50 * scale}M0 0V${50 * scale}`}
              stroke="#bacbbf"
              fill="none"
              strokeWidth="1"
            />
          </pattern>
          {['works', 'gap', 'retention', 'removed', 'added', 'overlap'].map((k) => (
            <pattern
              key={k}
              id={uid + k}
              width="9"
              height="9"
              patternUnits="userSpaceOnUse"
              patternTransform={k === 'overlap' || k === 'added' ? 'rotate(-32)' : 'rotate(32)'}
            >
              <rect width="9" height="9" fill={palette[k][2]} opacity={k === 'added' ? 0.58 : 0.18} />
              <path
                d={k === 'gap' ? 'M1 0V9M0 1H9' : 'M1 0V9'}
                stroke={k === 'works' && plan.standard ? plan.standard.works : palette[k][1]}
                opacity=".64"
                strokeWidth="1.4"
              />
            </pattern>
          ))}
        </defs>
        {aerial ? (
          <g transform={`translate(${bx} ${by}) scale(${scale})`} opacity={opacity.context ?? 1}>
            <Basemap layer={plate} />
          </g>
        ) : (
          <rect width={w} height={h} fill={'url(#' + uid + 'grid)'} />
        )}
        {shown.map((k) => (
          <g key={k} opacity={opacity[k] ?? 1} display={opacity[k] === 0 ? 'none' : undefined}>
            {l[k]?.map((f, i) => {
              const [, baseStroke, fill, dash] = palette[k],
                stroke =
                  (k === 'works'
                    ? plan.standard?.works
                    : k === 'site'
                      ? plan.standard?.boundary
                      : undefined) || baseStroke,
                d = path(f.geometry)
              const cls = f.properties.class_code
              const isBoundary = ['site', 'survey_extent', 'works', 'added', 'removed', 'gap'].includes(
                k,
              )
              const isRoad = k === 'roads',
                isLine = k === 'drainage' || isRoad
              const color =
                (p.caseId === 'WB07' && cls === 'completely_degraded' ? '#e3c6a6' : colors[cls]) || fill
              const sw = isBoundary
                ? 2.9
                : isRoad
                  ? Math.max(3.3, scale * 7.5)
                  : k === 'drainage'
                    ? 2.6
                    : 1.2
              const wbRoad = k === 'roads' && p.caseId === 'WB07'
              const anchor = wbRoad ? (i === 0 ? 2 : 6) : 0
              const [x, y] = pos(points(f.geometry)[anchor] || [0, 0])
              if (f.geometry.type === 'Point') {
                const quad = k === 'quadrats'
                return (
                  <g key={i} data-layer={k} data-i={i} transform={`translate(${x},${y})`}>
                    {quad ? (
                      <rect
                        x="-4"
                        y="-4"
                        width="8"
                        height="8"
                        stroke={stroke}
                        strokeWidth="2"
                        fill={fill}
                      />
                    ) : (
                      <circle r="4.4" stroke={stroke} strokeWidth="2" fill={fill} />
                    )}
                    <title>
                      {palette[k][0]} · {f.properties.label}
                    </title>
                    {scale > 1.1 && (
                      <text
                        className="roadText"
                        x={6}
                        y={k === 'quadrats' ? 10 : -4}
                        pointerEvents="none"
                      >
                        {f.properties.label}
                      </text>
                    )}
                  </g>
                )
              }
              const vertical = isRoad && points(f.geometry)[1][0] === points(f.geometry)[0][0]
              const [x1, y1] = isRoad ? pos(points(f.geometry)[anchor + 1]) : [x, y]
              return (
                <g key={i} data-layer={k} data-i={i}>
                  {(isRoad || isBoundary) && (
                    <path
                      d={d}
                      fill="none"
                      stroke={isRoad ? '#c6cabd' : '#fff'}
                      strokeWidth={sw + 2.3}
                      opacity={isRoad && aerial ? 0.28 : 0.92}
                    />
                  )}
                  <path
                    d={d}
                    fillRule="evenodd"
                    strokeLinejoin="round"
                    stroke={stroke}
                    strokeOpacity={isRoad && aerial ? 0.32 : 1}
                    strokeWidth={sw}
                    strokeDasharray={
                      k === 'works' && plan.standard?.symbol === 'dashed'
                        ? '9 5'
                        : dash || (k === 'parcels' ? '4 3' : undefined)
                    }
                    fill={
                      ['works', 'gap', 'retention', 'removed', 'added', 'overlap'].includes(k)
                        ? 'url(#' + uid + k + ')'
                        : k === 'site'
                          ? '#007046'
                          : color
                    }
                    fillOpacity={k === 'site' ? 0.045 : k === 'vegetation' ? 0.85 : 0.72}
                    pointerEvents={
                      isLine
                        ? 'stroke'
                        : k === 'site' || k === 'survey_extent'
                          ? 'stroke'
                          : 'visiblePainted'
                    }
                  />
                  {k === 'works' && i === 0 && !compact && !overlay && !!sketch.length && (
                    <path
                      d={path({ type: 'MultiLineString', coordinates: sketch })}
                      fill="none"
                      stroke="#34332d"
                      strokeWidth={0.95}
                      opacity={0.74}
                      pointerEvents="none"
                    >
                      <title>Illustrative lot layout · excluded from calculations</title>
                    </path>
                  )}
                  {k === 'open_space' &&
                    scale > 0.9 &&
                    (() => {
                      const [w, s, e, n] = bounds([f.geometry])
                      const [u, v] = pos([(w + e) / 2, (s + n) / 2])
                      const marker =
                        opacity.quadrats !== 0 &&
                        l.quadrats?.some((q) => {
                          const [qx, qy] = pos(q.geometry.coordinates)
                          return Math.abs(qx - u) < 56 && Math.abs(qy - v) < 23
                        })
                      return (
                        <text
                          className="roadText"
                          textAnchor="middle"
                          x={u}
                          y={v + (marker ? -14 : 3)}
                          pointerEvents="none"
                        >
                          {f.properties.label}
                        </text>
                      )
                    })()}
                  {isRoad &&
                    f.properties.label &&
                    scale > 0.59 &&
                    (!wbRoad ||
                      (i === 1
                        ? (x + x1) / 2 < w - 20 && (x + x1) / 2 > 20
                        : (x + x1) / 2 < w - 52 && (x + x1) / 2 > 52)) && (
                      <text
                        className="roadText"
                        textAnchor="middle"
                        transform={`translate(${(x + x1) / 2} ${(y + y1) / 2}) rotate(${wbRoad && i === 1 ? 73.8 : vertical ? -90 : 0})`}
                        dy="4"
                      >
                        {mapName(p.caseId, f.properties.label)}
                      </text>
                    )}
                </g>
              )
            })}
          </g>
        ))}
        {base && opacity.site !== 0 && !compact && scale > 0.55 && (
          <g
            transform={`translate(${pos([cx, north])[0]} ${pos([cx, north])[1] - 14 - (subdivision && opacity.survey_extent !== 0 && h >= 720 ? 35 * scale : 0)})`}
            pointerEvents="none"
          >
            <rect x="-68" y="-26" width="136" height="28" rx="6" fill="#144c3c" />
            <path d="M-6 1H6L0 7Z" fill="#144c3c" />
            <text fill="white" fontWeight="600" fontSize="12" y="-8" textAnchor="middle">
              {p.code.slice(0, 8)}
              {a?.areas.siteM2 ? ' · ' + hectares(a.areas.siteM2) : ''}
            </text>
          </g>
        )}
        {p.caseId === 'MN00' &&
          opacity.works !== 0 &&
          !plan.disturbance &&
          l.works.length > 0 &&
          scale > 1 &&
          !compact && (
            <g
              pointerEvents="none"
              transform={`translate(${pos(points(l.works[0].geometry).reduce(([a, b], [x, y]) => [Math.min(a, x), Math.min(b, y)], [Infinity, Infinity] as Point))[0] + 12} ${pos([cx, 6460050])[1]})`}
            >
              <rect y="-12" width="82" height="25" rx="4" fill="#fffbf2" stroke="#d99062" />
              <text x="41" y="4.5" textAnchor="middle" fill="#8c4218" fontWeight="650" fontSize="12">
                Design {plan.revision}
              </text>
            </g>
          )}
        {(edit || (measure ? [measure] : [])).map((r, i) => (
          <g key={i}>
            <polyline
              points={r.map((pt) => pos(pt).join(',')).join(' ')}
              stroke="#1d5e97"
              strokeWidth="2.4"
              fill={edit ? '#1d5e9722' : 'none'}
            />
            {r.map((pt, j) => (
              <circle
                key={j}
                cx={pos(pt)[0]}
                cy={pos(pt)[1]}
                r="4.5"
                fill="white"
                stroke="#1d5e97"
                strokeWidth="2"
              />
            ))}
          </g>
        ))}
      </svg>
      {!swipe && (
        <div className="mapTop">
          <div className="toolStrip">
            {panel && (
              <button title="Show layers" onClick={panel}>
                <PanelLeftOpen />
              </button>
            )}
            {draw && (
              <>
                <button
                  title="Inspect and pan"
                  className={!measure && !edit ? 'active' : ''}
                  onClick={() => {
                    show(undefined)
                    setMeasure(undefined)
                    if (edit) draw()
                  }}
                >
                  <MousePointer2 />
                </button>
                <button
                  title="Draw boundary"
                  className={edit ? 'active' : ''}
                  onClick={() => {
                    setMeasure(undefined)
                    draw()
                  }}
                >
                  <PenTool />
                </button>
              </>
            )}
            {!edit && (
              <button
                className={measure ? 'active' : ''}
                title="Measure distance"
                onClick={() => setMeasure(measure ? undefined : [])}
              >
                <Ruler />
              </button>
            )}
            <button
              title="Fit to site"
              onClick={() => update({ x: cx, y: cy - (compact ? 0 : 10), z: 1 })}
            >
              <Maximize />
            </button>
            {inspect && (
              <button title="Draft request" onClick={inspect}>
                <SlidersHorizontal />
              </button>
            )}
          </div>
          {measure && (
            <div className="toolStrip">
              <strong>{measure.length < 2 ? 'Select two points' : length.toFixed(1) + ' m'}</strong>
              <button title="Undo point" onClick={() => setMeasure(measure.slice(0, -1))}>
                <Undo2 />
              </button>
              <button title="Finish measurement" onClick={() => setMeasure(undefined)}>
                <X />
              </button>
            </div>
          )}
        </div>
      )}
      {swipe !== 'prior' && (
        <div className="zoomer">
          <div className="north">
            N
            <svg width="19" height="22" viewBox="0 0 20 24">
              <path fill="#153d34" d="M10 0 19 23 10 18 1 23Z" />
              <path fill="#91ac9f" d="M10 0 19 23 10 18Z" />
            </svg>
          </div>
          <div className="toolStrip">
            <button title="Zoom in" onClick={() => zoom(1.4)}>
              <Plus />
            </button>
            <button title="Zoom out" onClick={() => zoom(1 / 1.4)}>
              <Minus />
            </button>
            <button title="Reset view" onClick={() => update({ x: cx, y: cy - 10, z: 1 })}>
              <LocateFixed />
            </button>
          </div>
        </div>
      )}
      {info && (
        <div className="feature">
          <button className="icon" title="Close details" onClick={() => show(undefined)}>
            <X />
          </button>
          <strong>{palette[info.k][0]}</strong>
          {Object.entries(info.f.properties)
            .filter(([, v]) => v != null)
            .map(([k, v]) => (
              <div key={k}>
                {titleCase(k)} · {k === 'label' ? mapName(p.caseId, String(v)) : String(v)}
              </div>
            ))}
        </div>
      )}
      <div className="mapFoot">
        <span className="bar" style={{ width: bar * scale }}>
          {bar} m
        </span>
        {!compact && (
          <span className="coords">
            {(hover?.[0] ?? c.x).toFixed(0)} E &nbsp; {(hover?.[1] ?? c.y).toFixed(0)} N &nbsp; · &nbsp;
            EPSG:{p.srid}
          </span>
        )}
        <span>
          {aerial
            ? compact
              ? 'Fictional AI aerial'
              : 'Fictional site · AI aerial'
            : 'Synthetic ' + p.caseId + ' · MapNow'}
        </span>
      </div>
      {children}
    </div>
  )
}
