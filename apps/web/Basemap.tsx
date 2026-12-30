import { memo } from 'react'
import { redwood } from '../../packages/contracts/redwood'
import coast from '../../packages/brand/print/coast.jpg'
import reserve from '../../packages/brand/print/reserve.jpg'
import plate from '../../packages/brand/print/redwood.jpg'

// A fictional context illustration, anchored relative to its training grid.
// Do not repeat the image or imply coverage beyond its bounds.
import wattlebend from '../../packages/brand/print/wattlebend.jpg'
const assets: Record<string, string> = { redwood: plate, coast, reserve, wattlebend }
export const Basemap = memo(function Basemap({ layer }: { layer: typeof redwood }) {
  return (
    <g pointerEvents="none">
      <rect x="-5000" y="-5000" width="10000" height="10000" fill="#f2f4ee" />
      <rect x={layer.west} y={layer.top} width={layer.width} height={layer.height} fill="white" />
      <image
        href={assets[layer.asset]}
        x={layer.west}
        y={layer.top}
        width={layer.width}
        height={layer.height}
        opacity=".54"
      >
        <title>Fictional AI aerial for orientation only</title>
      </image>
    </g>
  )
})
