import { metersText } from '../../distance.ts'
import type { AdminData } from '../../adminBoundaries.ts'
import { boundaryStyle } from '../../adminStyles.ts'
import type { Position } from 'geojson'
import { gateLabel, type Gate } from '../../saw.ts'
import { polygons } from '../../isochrones.ts'
import type { Candidate } from '../buildSummary.ts'
import { colors as c, font } from './themes.ts'
import { content, intersects, type Paint } from './layout.ts'

export const diagramHeight = 560
const cx = content / 2
const cy = diagramHeight / 2

export function project([lon, lat]: Position, [x, y]: Position, scale: number) {
  const rad = Math.PI / 180
  const unit = 6371008.8 * rad * scale
  return [cx + (x - lon) * unit * Math.cos(lat * rad), cy - (y - lat) * unit]
}

function drawBoundaries(ctx: CanvasRenderingContext2D, data: AdminData, xy: (point: Position) => number[]) {
  ctx.save()
  for (const level of ['regency_city', 'province'] as const) {
    const style = boundaryStyle(level, 12)
    ctx.strokeStyle = style.color
    ctx.globalAlpha = style.opacity
    ctx.lineWidth = style.weight
    ctx.setLineDash(style.dashArray.split(' ').map(Number))
    ctx.beginPath()
    for (const line of data[level].coordinates) {
      line.forEach((point, i) => {
        const [x, y] = xy(point)
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      })
    }
    ctx.stroke()
  }
  ctx.restore()
}

export function diagram(pin: Candidate, radii: number[], gates: Gate[], boundaries?: AdminData): Paint {
  const scale = (cy - 30) / Math.max(...radii)
  const xy = (point: Position) => project(pin.point, point, scale)
  return ctx => {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, content, diagramHeight)
    ctx.clip()
    ctx.fillStyle = c.soft
    ctx.fillRect(0, 0, content, diagramHeight)
    if (boundaries) drawBoundaries(ctx, boundaries, xy)
    ctx.fillStyle = c.blue + '0A'
    for (const radius of radii) {
      ctx.beginPath()
      ctx.arc(cx, cy, radius * scale, 0, 2 * Math.PI)
      ctx.fill()
    }
    if (pin.zone) {
      ctx.fillStyle = c.green + '21'
      ctx.strokeStyle = c.green + '99'
      ctx.lineWidth = 1.5
      for (const part of polygons(pin.zone.geometry)) {
        ctx.beginPath()
        for (const ring of part) {
          ring.forEach((point, i) => {
            const [x, y] = xy(point)
            if (!i) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
          })
          ctx.closePath()
        }
        ctx.fill('evenodd')
        ctx.stroke()
      }
    }
    ctx.lineWidth = 2
    ctx.strokeStyle = (pin.zone ? c.muted : c.amber) + '94'
    ctx.setLineDash([8, 7])
    for (const r of radii) {
      ctx.beginPath()
      ctx.arc(cx, cy, r * scale, 0, 2 * Math.PI)
      ctx.stroke()
    }
    ctx.lineWidth = 1.5
    ctx.setLineDash([5, 5])
    for (const place of [pin.nearest, pin.other]) {
      if (!place) continue
      const [x, y] = xy(place.point)
      ctx.strokeStyle = place === pin.nearest ? c.blue : c.body
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      ctx.lineTo(x, y)
      ctx.stroke()
    }
    ctx.setLineDash([])
    const markers = [
      { point: pin.nearest.point, name: pin.nearest.name, color: c.blue },
      ...(pin.other ? [{ point: pin.other.point, name: pin.other.name, color: c.body }] : []),
      ...gates.map(g => ({
        point: g.geometry.coordinates,
        name: gateLabel(g.properties.name, g.properties.highway_name),
        color: c.muted,
      })),
    ].map(marker => {
      const [x, y] = xy(marker.point)
      return { ...marker, x: Math.round(x), y: Math.round(y) }
    }).filter(m => m.x > 12 && m.x < content - 12 && m.y > 12 && m.y < diagramHeight - 12)

    const reserved = [
      { x: cx - 26, y: cy - 26, w: 52, h: 52 },
      { x: content - 88, y: 0, w: 88, h: 118 },
      { x: 0, y: diagramHeight - 95, w: 176, h: 95 },
    ]
    const occupied = [...reserved, ...markers.map(m => ({ x: m.x - 14, y: m.y - 14, w: 28, h: 28 }))]
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = font(18, 600)
    for (const radius of radii) {
      const label = metersText(radius)
      const half = Math.ceil(ctx.measureText(label).width / 2) + 6
      for (const angle of [0, -0.6, 0.6, Math.PI, -1.2, 1.2, 2.4, -2.4]) {
        const x = Math.round(cx + Math.sin(angle) * radius * scale)
        const y = Math.round(cy - Math.cos(angle) * radius * scale)
        const box = { x: x - half, y: y - 13, w: half * 2, h: 26 }
        if (occupied.some(other => intersects(box, other))) continue
        occupied.push(box)
        ctx.fillStyle = c.soft
        ctx.fillRect(box.x, box.y, box.w, box.h)
        ctx.fillStyle = c.body
        ctx.fillText(label, x, y)
        break
      }
    }
    ctx.font = font(21, 700)
    let labels = 0
    for (const { x, y, name, color } of markers) {
      if (reserved.slice(1).some(b => intersects(b, { x: x - 9, y: y - 9, w: 18, h: 18 }))) continue
      if (labels === 3) continue
      const w = Math.ceil(ctx.measureText(name).width) + 20
      const h = 36
      const choices = [[x + 22, y - 18], [x - w - 22, y - 18],
        [x - w / 2, y - 58], [x - w / 2, y + 22], [x + 36, y + 32], [x - w - 36, y - 68]]
      const box = choices.map(([left, top]) => ({ x: Math.round(left), y: top, w, h }))
        .find(b => b.x >= 8 && b.y >= 8 && b.x + w < content - 8 && b.y + h < diagramHeight - 8 &&
          !occupied.some(other => intersects(b, other)))
      if (!box) continue
      occupied.push(box)
      labels++
      ctx.fillStyle = color
      ctx.fillRect(x - 8, y - 8, 16, 16)
      ctx.strokeStyle = color
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(box.x + w / 2, box.y + h / 2)
      ctx.stroke()
      ctx.fillStyle = c.paper
      ctx.fillRect(box.x, box.y, w, h)
      ctx.fillStyle = color
      ctx.fillText(name, Math.round(box.x + w / 2), box.y + 18)
    }
    ctx.fillStyle = c.blue
    ctx.beginPath()
    ctx.arc(cx, cy, 20, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = c.paper
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.fillStyle = c.paper
    ctx.fillText(pin.slot, cx, cy + 1)
    ctx.fillStyle = c.ink
    ctx.fillText('N', content - 44, 36)
    ctx.beginPath()
    ctx.moveTo(content - 44, 54)
    ctx.lineTo(content - 57, 94)
    ctx.lineTo(content - 44, 86)
    ctx.lineTo(content - 31, 94)
    ctx.fill()
    const bar = Math.round(500 * scale)
    ctx.fillRect(32, diagramHeight - 32, bar, 4)
    for (const x of [32, 32 + bar]) ctx.fillRect(x, diagramHeight - 42, 3, 14)
    ctx.fillText('500 m', 32 + bar / 2, diagramHeight - 61)
    ctx.restore()
  }
}
