import L from 'leaflet'

type Place = [number, number, string]
type Street = [number, number, number, number, string, string]
type Shape = { points: number[]; left: number; right: number; top: number; bottom: number }
const layers = [
  'parks',
  'water',
  'border',
  'stream',
  'river',
  'street',
  'tertiary',
  'secondary',
  'primary',
  'trunk',
  'motorway',
] as const
type Kind = (typeof layers)[number]

function decode(points: number[]): Shape {
  let x = 0,
    y = 0
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  for (let i = 0; i < points.length; i += 2) {
    x += points[i]
    y += points[i + 1]
    const pixel = L.CRS.EPSG3857.latLngToPoint(L.latLng(-6.2 + y / 1e5, 106.8 + x / 1e5), 14)
    points[i] = pixel.x
    points[i + 1] = pixel.y
    left = Math.min(left, pixel.x)
    right = Math.max(right, pixel.x)
    top = Math.min(top, pixel.y)
    bottom = Math.max(bottom, pixel.y)
  }
  return { points, left, right, top, bottom }
}

export async function loadBase() {
  const response = await fetch('/data/base.bin')
  if (!response.ok || !response.body) throw new Error('base')
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  const data = (await new Response(stream).json()) as Record<Kind, number[][]> & {
    roads: Street[]
    kel: Place[]
    kec: Place[]
  }
  const paths = new Map(layers.map((key) => [key, data[key].map(decode)]))
  return { paths, roads: data.roads, villages: data.kel, districts: data.kec }
}

export type Base = Awaited<ReturnType<typeof loadBase>>

export function attachBase(map: L.Map, data: Base) {
  const canvas = L.DomUtil.create('canvas', 'offline-map', map.getPane('tilePane'))
  const ctx = canvas.getContext('2d')!
  const redraw = () => {
    const zoom = map.getZoom()
    const scale = 2 ** (zoom - 14)
    const padding = 180
    const size = map.getSize().add([padding * 2, padding * 2])
    const origin = map.containerPointToLayerPoint([-padding, -padding])
    const world = origin.add(map.getPixelOrigin())
    const ratio = Math.min(devicePixelRatio, 2)
    L.DomUtil.setPosition(canvas, origin)
    canvas.width = size.x * ratio
    canvas.height = size.y * ratio
    canvas.style.width = size.x + 'px'
    canvas.style.height = size.y + 'px'
    ctx.scale(ratio, ratio)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    const paint = (kind: Kind, color: string, width = 0, edge = 0) => {
      ctx.beginPath()
      for (const { points, left, top, right, bottom } of data.paths.get(kind)!) {
        if (
          left * scale > world.x + size.x ||
          right * scale < world.x ||
          top * scale > world.y + size.y ||
          bottom * scale < world.y
        )
          continue
        ctx.moveTo(points[0] * scale - world.x, points[1] * scale - world.y)
        for (let i = 2; i < points.length; i += 2) {
          ctx.lineTo(points[i] * scale - world.x, points[i + 1] * scale - world.y)
        }
      }
      if (edge) {
        ctx.strokeStyle = '#cdd3d8'
        ctx.lineWidth = width + edge
        ctx.stroke()
      }
      if (width) {
        ctx.lineWidth = width
        ctx.strokeStyle = color
        ctx.stroke()
      } else {
        ctx.fillStyle = color
        ctx.fill()
      }
    }
    const weight = Math.pow(scale, 0.68)
    paint('parks', '#cde4d3')
    paint('water', '#aad5ef')
    if (zoom < 14) {
      ctx.setLineDash([4, 6])
      paint('border', '#b3bcc7', 1)
      ctx.setLineDash([])
    }
    paint('stream', '#aed6f0', Math.max(1.2, 2.5 * weight))
    paint('river', '#9bcbed', Math.max(2, 5 * weight))
    if (zoom >= 12) paint('street', '#fff', 1.8 * weight)
    if (zoom >= 11) paint('tertiary', '#fff', 3 * weight, 1.1)
    paint('secondary', '#fff', 4 * weight, 1.4)
    for (const k of ['primary', 'trunk', 'motorway'] as const) paint(k, '#fff', 5.6 * weight, 1.8)

    const used = Array.from(
      map.getContainer().querySelectorAll('.station-tag, .ring-label, .pin'),
      (item) => {
        const rect = item.getBoundingClientRect()
        return L.bounds(
          [rect.left + padding, rect.top + padding],
          [rect.right + padding, rect.bottom + padding],
        )
      },
    )
    const label = (pt: L.Point, name: string, angle: number, area: boolean) => {
      const w = ctx.measureText(name).width / 2 + 14
      const h = Math.abs(Math.sin(angle)) * w + 14
      const box = L.bounds(pt.subtract([w, h]), pt.add([w, h]))
      if (used.some((b) => b.intersects(box))) return
      used.push(box)
      ctx.save()
      ctx.translate(pt.x, pt.y)
      ctx.rotate(angle)
      ctx.strokeStyle = 'rgba(255,255,255,.95)'
      ctx.lineWidth = area ? 3 : 2.5
      ctx.strokeText(name, 0, 0)
      ctx.fillStyle = area ? '#596570' : '#606a73'
      ctx.fillText(name, 0, 0)
      ctx.restore()
    }
    const pixel = (x: number, y: number) => map.project([y, x]).subtract(world)
    const visible = (p: L.Point) => p.x > 0 && p.y > 0 && p.x < size.x && p.y < size.y
    ctx.textAlign = 'center'
    ctx.font = '650 12px "DM Sans Variable", sans-serif'
    ctx.letterSpacing = '1.3px'
    for (const [x, y, name] of zoom >= 14 ? data.villages : data.districts) {
      const pt = pixel(x, y)
      if (visible(pt)) label(pt, name.toUpperCase(), 0, true)
    }
    if (zoom < 13) return
    ctx.font = '500 11px "DM Sans Variable", sans-serif'
    ctx.letterSpacing = '0px'
    for (const [x, y, xx, yy, road, kind] of data.roads) {
      if (zoom < 15 && kind === 'tertiary') continue
      const pt = pixel(x, y)
      if (!visible(pt)) continue
      const d = pixel(xx, yy).subtract(pt)
      label(pt.add(d.divideBy(2)), road, Math.atan(d.y / (d.x || 0.001)), false)
    }
  }
  let frame = 0
  const schedule = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(redraw)
  }
  schedule()
  map.on('moveend', schedule)
  return () => {
    cancelAnimationFrame(frame)
    map.off('moveend', schedule)
    canvas.remove()
  }
}
