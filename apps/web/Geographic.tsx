import { useEffect, useRef, useState } from 'react'
import { Map as Libre, NavigationControl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import proj4 from 'proj4'
import { type Project, bounds } from '../../packages/contracts'
import { visible, palette } from '../../packages/contracts/layers'
export default function Geographic({ p }: { p: Project }) {
  const node = useRef<HTMLDivElement>(null)
  const [issue, fail] = useState('')
  useEffect(() => {
    let map: Libre | undefined
    try {
      const projection =
        '+proj=utm +zone=' + (p.srid === 7850 ? 50 : 49) + ' +south +ellps=GRS80 +units=m'
      const xy = (c: any): any =>
        typeof c[0] === 'number' ? proj4(projection, 'EPSG:4326', c) : c.map(xy)
      const layers = visible(p, p.plan)
      const area = layers.site || layers.works
      if (!area?.length) throw Error('Select a projected boundary before previewing.')
      const [w, s, e, n] = bounds(area.map((f) => f.geometry))
      map = new Libre({
        container: node.current!,
        style: {
          version: 8,
          sources: {},
          layers: [{ type: 'background', id: 'background', paint: { 'background-color': '#edf2eb' } }],
        },
        attributionControl: false,
        bounds: [xy([w, s]), xy([e, n])],
        fitBoundsOptions: { padding: 42 },
      })
      map.addControl(new NavigationControl())
      map.on('load', () => {
        for (const id of [
          'parcels',
          'roads',
          'wetlands',
          'drainage',
          'vegetation',
          'survey_extent',
          'works',
          'site',
        ]) {
          const rows = layers[id]
          if (!rows?.length) continue
          const [, stroke, fill] = palette[id]
          const features = rows.map((f) => ({
            type: 'Feature' as const,
            properties: {},
            geometry: { type: f.geometry.type, coordinates: xy(f.geometry.coordinates) } as any,
          }))
          map!.addSource(id, { type: 'geojson', data: { type: 'FeatureCollection', features } })
          if (fill !== 'none')
            map!.addLayer({
              id: id + '-fill',
              type: 'fill',
              source: id,
              paint: { 'fill-color': fill, 'fill-opacity': 0.5 },
            })
          map!.addLayer({
            id,
            type: 'line',
            source: id,
            paint: { 'line-color': stroke, 'line-width': id === 'site' ? 3 : 1.7 },
          })
        }
      })
    } catch (e: any) {
      fail(e.message)
    }
    return () => {
      map?.remove()
    }
  }, [p])
  return (
    <>
      <div className="compareMap" ref={node} />
      {issue && <p className="reason">{issue}</p>}
      <p>
        Synthetic {p.caseId} · MapLibre display only. Area calculations use EPSG:{p.srid}.
      </p>
    </>
  )
}
