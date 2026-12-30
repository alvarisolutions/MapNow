// Millimetres, top-left origin. One scene for both files. PDF text and paths
// remain native objects, including even-odd holes and clipped polygon hatches.
import { readFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { Resvg } from '@resvg/resvg-js'
import { PDFDocument, PDFName, PDFString, type PDFRef } from 'pdf-lib'
import metrics from '../../packages/brand/print/metrics.json'
import { markSvg } from '../../packages/brand/mark'
import { redwood } from '../../packages/contracts/redwood'
import type { Point } from '../../packages/contracts'
import { check, hash } from './data'
import { requestWorkspace } from './db'
import { logoSize, standardMark, type Standard } from '../../packages/contracts/standards'
import { printPng, logoPng } from './print-png'

const dir = process.env.MAPNOW_PILOT_FONTS || 'packages/brand/print'
const faces = ['R', 'B'] as const
type Face = (typeof faces)[number]
const fontFiles = faces.map((key) => dir + '/' + key + '.ttf')
const glyphs = faces.map((key) => new Map(metrics[key].glyphs.map((row) => [row[0], row])))
const encode = (num: number) => num.toString(16).toUpperCase().padStart(4, '0')
const n = (v: number) => String(Math.round(v * 1000) / 1000)
const rgb = (c: string) => [1, 3, 5].map((i) => n(parseInt(c.slice(i, i + 2), 16) / 255)).join(' ')
const escapeXml = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const paperScale = 72 / 25.4
const brand = new Resvg(markSvg(), { fitTo: { mode: 'width', value: 324 } }).render().asPng()
const load = (name: string, digest: string) => {
  const bytes = readFileSync(dir + '/' + name)
  check(hash(bytes) === digest, 'Print asset has changed. Check the installed version and try again.')
  return bytes
}
const fonts = faces.map((key) => load(key + '.ttf', metrics[key].sha256))
// Only the hosted PNG uses a compact illustration. Bound the amount on
// the sheet, including manually zoomed-out layouts. Layer geometry, type and
// the PDF plate use the same source and print scale in both environments.
const cache = new Map<string, string>()
const plates = new Map<string, Buffer>()
function loadPlate(plate: typeof redwood) {
  const cached = plates.get(plate.sha256)
  if (cached) return cached
  const img = load(plate.asset + '.jpg', plate.sha256)
  plates.set(plate.sha256, img)
  return img
}
function background(mm: number, plate: typeof redwood) {
  const pixels = requestWorkspace.getStore()
    ? Math.max(72, Math.min(864, Math.round((mm * (plate.asset === 'wattlebend' ? 0.81 : 1.4)) / 3) * 3))
    : 0
  const id = plate.asset + '-' + pixels
  const saved = cache.get(id)
  if (saved) return saved
  const embedded = 'jpeg;base64,' + loadPlate(plate).toString('base64')
  if (!pixels) return embedded
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1536" height="1024"><image width="1536" height="1024" xlink:href="data:image/' +
    embedded +
    '"/></svg>'
  const data = new Resvg(svg, { fitTo: { mode: 'width', value: pixels } }).render().asPng()
  const result = 'png;base64,' + data.toString('base64')
  cache.set(id, result)
  return result
}
function embedInter(doc: PDFDocument, key: Face, index: number) {
  const m = metrics[key],
    bytes = fonts[index]
  const { context: c } = doc
  const file = c.register(c.stream(deflateSync(bytes), { Filter: 'FlateDecode', Length1: bytes.length }))
  const descriptor = c.register(
    c.obj({
      Type: 'FontDescriptor',
      FontName: m.name,
      Flags: 32,
      FontBBox: m.bbox,
      ItalicAngle: 0,
      Ascent: m.ascent,
      Descent: m.descent,
      CapHeight: m.cap,
      StemV: index ? 130 : 82,
      FontFile2: file,
    }),
  )
  const widths = new Array(Math.max(...m.glyphs.map((g) => g[1])) + 1).fill(0)
  const codes = new Map<number, number>()
  for (const [u, gid, w] of m.glyphs) {
    widths[gid] = w
    if (!codes.has(gid)) codes.set(gid, u)
  }
  const descendant = c.register(
    c.obj({
      Type: 'Font',
      Subtype: 'CIDFontType2',
      BaseFont: m.name,
      CIDSystemInfo: {
        Registry: PDFString.of('Adobe'),
        Ordering: PDFString.of('Identity'),
        Supplement: 0,
      },
      FontDescriptor: descriptor,
      CIDToGIDMap: 'Identity',
      W: [0, widths],
    }),
  )
  const lines = [...codes].map(([id, u]) => '<' + encode(id) + '> <' + encode(u) + '>')
  const cmap = [
    '/CIDInit /ProcSet findresource begin',
    '12 dict begin',
    'begincmap',
    '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
    '/CMapName /Adobe-Identity-UCS def',
    '/CMapType 2 def',
    '1 begincodespacerange',
    '<0000> <FFFF>',
    'endcodespacerange',
  ]
  while (lines.length) {
    const block = lines.splice(0, 100)
    cmap.push(block.length + ' beginbfchar', ...block, 'endbfchar')
  }
  cmap.push('endcmap', 'CMapName currentdict /CMap defineresource pop', 'end', 'end')
  return c.register(
    c.obj({
      Type: 'Font',
      Subtype: 'Type0',
      BaseFont: m.name,
      Encoding: 'Identity-H',
      DescendantFonts: [descendant],
      ToUnicode: c.register(c.flateStream(cmap.join('\n'))),
    }),
  )
}

type Style = { fill?: string; stroke?: string; width?: number; dash?: string; alpha?: number }
type TextStyle = {
  bold?: boolean
  colour?: string
  align?: 'right' | 'centre'
  angle?: number
  halo?: number
  max?: number
}
const rect = (x: number, y: number, w: number, h: number): Point[][] => [
  [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ],
]
const code = (lines: Point[][], closed: boolean, svg: boolean) =>
  lines
    .filter((a) => a.length)
    .map(
      (line) =>
        line
          .map(([x, y], i) =>
            svg ? (i ? 'L' : 'M') + n(x) + ' ' + n(y) : n(x) + ' ' + n(y) + (i ? ' l' : ' m'),
          )
          .join(' ') + (closed ? (svg ? ' Z' : ' h') : ''),
    )
    .join(' ')

export class PrintPage {
  private svg: string[] = []
  private pdf: string[] = []
  private opacity = new Set<number>()
  private clipNo = 0
  private hasImage = false
  private hasMark = false
  private mark = brand
  identity(profile: Standard) {
    this.mark = profile.pixels
      ? logoPng(profile.pixels, logoSize)
      : new Resvg(standardMark(profile), { fitTo: { mode: 'width', value: 288 } }).render().asPng()
  }
  private useFont = new Set<Face>()
  constructor(
    readonly w: number,
    readonly h: number,
    private plate?: typeof redwood,
  ) {
    this.pdf.push('q ' + paperScale + ' 0 0 -' + paperScale + ' 0 ' + h * paperScale + ' cm 1 j 1 J')
    this.rect(0, 0, w, h, { fill: '#ffffff' })
  }
  private alpha(a = 1) {
    if (a === 1) return ''
    const pct = Math.round(a * 100)
    this.opacity.add(pct)
    return '/A' + pct + ' gs '
  }
  rect(x: number, y: number, w: number, h: number, s: Style) {
    this.path(rect(x, y, w, h), true, s)
  }
  line(a: number, b: number, c: number, d: number, colour: string, width = 0.25, dash?: string) {
    this.path(
      [
        [
          [a, b],
          [c, d],
        ],
      ],
      false,
      { stroke: colour, width, dash },
    )
  }
  path(lines: Point[][], closed: boolean, { fill, stroke, width = 0.3, dash, alpha = 1 }: Style) {
    if (!fill && !stroke) return
    this.svg.push(
      `<path d="${code(lines, closed, true)}" fill-rule="evenodd" fill="${fill || 'none'}" stroke="${stroke || 'none'}" stroke-width="${width}" stroke-dasharray="${dash || 'none'}" opacity="${alpha}"/>`,
    )
    this.pdf.push(
      'q ' +
        this.alpha(alpha) +
        (fill ? rgb(fill) + ' rg ' : '') +
        (stroke ? rgb(stroke) + ' RG ' + width + ' w ' + (dash ? '[' + dash + '] 0 d ' : '') : '') +
        code(lines, closed, false) +
        (fill ? (stroke ? ' B*' : ' f*') : ' S') +
        ' Q',
    )
  }
  clip(lines: Point[][], draw: () => void) {
    const id = 'clip' + this.clipNo++
    this.svg.push(
      `<defs><clipPath id="${id}"><path d="${code(lines, true, true)}" clip-rule="evenodd"/></clipPath></defs><g clip-path="url(#${id})">`,
    )
    this.pdf.push('q ' + code(lines, true, false) + ' W* n')
    draw()
    this.svg.push('</g>')
    this.pdf.push('Q')
  }
  crop(x: number, y: number, w: number, h: number, draw: () => void) {
    this.clip(rect(x, y, w, h), draw)
  }
  hatch(paths: Point[][], colour: string, step = 3.4, width = 0.45, reverse = false) {
    if (!paths.some((p) => p.length)) return
    let x = this.w,
      y = this.h,
      r = 0,
      b = 0
    for (const row of paths)
      for (const [u, v] of row) {
        x = Math.min(x, u)
        y = Math.min(y, v)
        r = Math.max(r, u)
        b = Math.max(b, v)
      }
    x = Math.max(0, x)
    y = Math.max(0, y)
    r = Math.min(this.w, r)
    b = Math.min(this.h, b)
    const lines: Point[][] = []
    for (let a = x - (b - y); a < r; a += step)
      lines.push([
        [a, reverse ? y : b],
        [a + b - y, reverse ? b : y],
      ])
    if (lines.length) this.clip(paths, () => this.path(lines, false, { stroke: colour, width }))
  }
  label(x: number, y: number, text: string, size: number, style: TextStyle = {}) {
    const face = style.bold ? 'B' : 'R',
      chars = glyphs[style.bold ? 1 : 0]
    this.useFont.add(face)
    const clean = text.normalize('NFC').replace(/\s+/g, ' ').trim()
    if (!clean) return
    // Unmapped author text retains its Unicode value through ActualText.
    const letters = Array.from(clean, (c) => chars.get(c.codePointAt(0)!) || chars.get(63)!)
    const em = letters.reduce((sum, l) => sum + l[2], 0) / 1000
    const fontSize = Math.min(size, (style.max ?? this.w) / Math.max(em, 0.01))
    const offset =
      style.align === 'right' ? -em * fontSize : style.align === 'centre' ? (-em * fontSize) / 2 : 0
    const angle = style.angle || 0,
      rad = (angle * Math.PI) / 180,
      co = Math.cos(rad),
      si = Math.sin(rad)
    const colour = style.colour || '#112d30',
      halo = style.halo || 0
    const encoded = letters.map((l) => encode(l[1])).join('')
    const value = String.fromCodePoint(...letters.map((l) => l[0]))
    const tag = `<text transform="translate(${n(x)} ${n(y)}) rotate(${n(angle)})" x="${n(offset)}" y="0" font-size="${n(fontSize)}" font-weight="${style.bold ? 700 : 400}" fill="${colour}"`
    const content = '>' + escapeXml(value) + '</text>'
    if (halo) this.svg.push(tag + ` stroke="#ffffff" stroke-width="${halo}"` + content)
    this.svg.push(tag + content)
    const move = [co, si, si, -co, x + offset * co, y + offset * si].map(n).join(' ') + ' Tm '
    const show = '<' + encoded + '> Tj '
    const actual =
      value === clean
        ? ''
        : '/Span << /ActualText <FEFF' +
          clean
            .split('')
            .map((c) => encode(c.charCodeAt(0)))
            .join('') +
          '> >> BDC '
    this.pdf.push(
      'q ' +
        actual +
        rgb(colour) +
        ' rg ' +
        (halo ? '1 1 1 RG ' + halo + ' w ' : '') +
        'BT /' +
        face +
        ' ' +
        n(fontSize) +
        ' Tf ' +
        move +
        (halo ? '/Span << /ActualText <> >> BDC 1 Tr ' + show + ' EMC ' + move + '0 Tr ' : '') +
        show +
        'ET ' +
        (actual ? 'EMC ' : '') +
        'Q',
    )
  }
  image(x: number, y: number, w: number, h: number, kind: 'Aerial' | 'Mark', alpha = 1) {
    const plate = kind === 'Aerial'
    if (plate) this.hasImage = true
    else this.hasMark = true
    const src =
      plate && this.plate ? background(w, this.plate) : 'png;base64,' + this.mark.toString('base64')
    this.svg.push(
      `<image x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none" opacity="${alpha}" xlink:href="data:image/${src}"/>`,
    )
    this.pdf.push(
      'q ' + this.alpha(alpha) + [w, 0, 0, -h, x, y + h].map(n).join(' ') + ' cm /' + kind + ' Do Q',
    )
  }
  async finish(title: string, date: string) {
    const doc = await PDFDocument.create(),
      page = doc.addPage([this.w * paperScale, this.h * paperScale])
    doc.setTitle(title)
    doc.setCreator('MapNow')
    doc.setCreationDate(new Date(date))
    doc.setModificationDate(new Date(date))
    const c = doc.context,
      objects: Record<string, PDFRef> = {},
      alpha: Record<string, PDFRef> = {},
      font: Record<string, PDFRef> = {}
    if (this.hasImage && this.plate) objects.Aerial = (await doc.embedJpg(loadPlate(this.plate))).ref
    if (this.hasMark) objects.Mark = (await doc.embedPng(this.mark)).ref
    for (const value of this.opacity)
      alpha['A' + value] = c.register(c.obj({ Type: 'ExtGState', ca: value / 100, CA: value / 100 }))
    for (const key of this.useFont) font[key] = embedInter(doc, key, faces.indexOf(key))
    page.node.set(PDFName.of('Resources'), c.obj({ Font: font, ExtGState: alpha, XObject: objects }))
    page.node.addContentStream(c.register(c.flateStream(this.pdf.join('\n') + '\nQ')))
    const pdf = await doc.save()
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${this.w} ${this.h}" width="${this.w}" height="${this.h}" font-family="Inter" stroke-linecap="round" stroke-linejoin="round">${this.svg.join('')}</svg>`
    const png = printPng(
      svg,
      this.w,
      fontFiles,
      !!requestWorkspace.getStore(),
      this.plate?.asset === 'wattlebend',
    )
    return { pdf, png }
  }
}
