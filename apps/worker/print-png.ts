// A3 at 300 dpi is over 17 million pixels. Use an adaptive, non-dithered
// palette to keep the five-sheet exercise within the hosted archive budget.
// All analytical edges, text and hatching are rasterised at print resolution.
import { Resvg } from '@resvg/resvg-js'
import { deflateSync, crc32 } from 'node:zlib'
import { Buffer } from 'node:buffer'

function block(type: string, body: Buffer) {
  const chunk = Buffer.alloc(body.length + 12)
  chunk.writeUInt32BE(body.length)
  chunk.write(type, 4, 'ascii')
  body.copy(chunk, 8)
  chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), body.length + 8)
  return chunk
}

export function logoPng(pixels: string, size: number) {
  const bytes = Buffer.from(pixels, 'base64')
  if (bytes.length !== size * size * 3) throw Error('Invalid logo dimensions')
  const info = Buffer.alloc(13)
  info.writeUInt32BE(size)
  info.writeUInt32BE(size, 4)
  info[8] = 8
  info[9] = 2
  const stride = size * 3
  const raw = Buffer.alloc((stride + 1) * size)
  for (let row = 0; row < size; row++)
    bytes.copy(raw, (stride + 1) * row + 1, row * stride, (row + 1) * stride)
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    block('IHDR', info),
    block('IDAT', deflateSync(raw)),
    block('IEND', Buffer.alloc(0)),
  ])
}
type Bin = { count: number; rgb: number[]; key: number }
function box(colours: Bin[]) {
  let total = 0
  const low = [255, 255, 255],
    high = [0, 0, 0]
  for (const { count, rgb } of colours) {
    total += count
    for (let k = 0; k < 3; k++) {
      if (rgb[k] < low[k]) low[k] = rgb[k]
      if (rgb[k] > high[k]) high[k] = rgb[k]
    }
  }
  const ranges = high.map((v, i) => v - low[i])
  const span = Math.max(...ranges)
  return { colours, channel: ranges.indexOf(span), score: span * Math.log2(total + 1) }
}

function palette(pixels: Buffer, limit: number) {
  // Bin to 5 bits per channel, but retain the original mean in each bin.
  const count = new Uint32Array(32768),
    red = new Uint32Array(32768),
    green = new Uint32Array(32768),
    blue = new Uint32Array(32768)
  const keys = new Uint16Array(pixels.length / 4)
  for (let i = 0, j = 0; i < pixels.length; i += 4, j++) {
    const r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2]
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
    count[key]++
    red[key] += r
    green[key] += g
    blue[key] += b
    keys[j] = key
  }
  const colours: Bin[] = []
  for (let i = 0; i < count.length; i++)
    if (count[i])
      colours.push({
        key: i,
        count: count[i],
        rgb: [red[i] / count[i], green[i] / count[i], blue[i] / count[i]],
      })
  const boxes = [box(colours)]
  while (boxes.length < limit) {
    let selected = 0
    for (let i = 1; i < boxes.length; i++) if (boxes[i].score > boxes[selected].score) selected = i
    const { colours: items, channel: c, score } = boxes[selected]
    if (!score) break
    items.sort((a, b) => a.rgb[c] - b.rgb[c])
    const mid = (items[0].rgb[c] + items[items.length - 1].rgb[c]) / 2
    const at = items.findIndex((v) => v.rgb[c] > mid)
    boxes[selected] = box(items.slice(0, at))
    boxes.push(box(items.slice(at)))
  }
  const lut = new Uint8Array(32768)
  const rgb = Buffer.alloc(boxes.length * 3)
  boxes.forEach(({ colours: items }, id) => {
    const mean = [0, 0, 0]
    let weight = 0
    for (const entry of items) {
      lut[entry.key] = id
      weight += entry.count
      for (let j = 0; j < 3; j++) mean[j] += entry.rgb[j] * entry.count
    }
    for (let j = 0; j < 3; j++) rgb[id * 3 + j] = Math.round(mean[j] / weight)
  })
  return { lut, keys, rgb }
}

export function printPng(
  svg: string,
  mm: number,
  fontFiles: string[],
  compact: boolean,
  detailed = false,
) {
  const dpi = 300
  const rendered = new Resvg(svg, {
    fitTo: { mode: 'width', value: Math.round((mm * dpi) / 25.4) },
    imageRendering: compact ? 1 : 0,
    font: { defaultFontFamily: 'Inter', loadSystemFonts: false, fontFiles },
  }).render()
  const { width, height } = rendered
  const { lut, keys, rgb } = palette(rendered.pixels, compact && detailed ? 128 : 256)
  const stride = width + 1
  const pixels = Buffer.alloc(stride * height)
  const previous = new Uint8Array(width)
  for (let y = 0, i = 0; y < height; y++) {
    const row = y * stride
    pixels[row] = 2 // Up filter. Allows DEFLATE to collapse repeated aerial rows.
    for (let x = 0; x < width; x++, i++) {
      const index = lut[keys[i]]
      pixels[row + x + 1] = index - previous[x]
      previous[x] = index
    }
  }
  const info = Buffer.alloc(13)
  info.writeUInt32BE(width)
  info.writeUInt32BE(height, 4)
  info[8] = 8
  info[9] = 3
  const phys = Buffer.alloc(9)
  phys.writeUInt32BE(Math.round(dpi / 0.0254))
  phys.writeUInt32BE(Math.round(dpi / 0.0254), 4)
  phys[8] = 1
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    block('IHDR', info),
    block('sRGB', Buffer.from([0])),
    block('pHYs', phys),
    block('PLTE', rgb),
    block('IDAT', deflateSync(pixels, { level: detailed && compact ? 7 : 5 })),
    block('IEND', Buffer.alloc(0)),
  ])
}
