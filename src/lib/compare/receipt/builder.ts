import { metersText } from '../../distance.ts'
import { pinCoordinates } from '../../pinCoordinates.ts'
import type { AdminData } from '../../adminBoundaries.ts'
import type { Gate } from '../../saw.ts'
import type { Candidate, ComparisonSnapshot } from '../buildSummary.ts'
import { colors as c } from './themes.ts'
import { content, layout, margin, right, type Layout } from './layout.ts'
import { diagram, diagramHeight } from './diagram.ts'

function locationLines(doc: Layout, pin: Candidate, x: number, y: number, width: number, align: 'left' | 'right') {
  const bottom = doc.text(pinCoordinates(pin.point), x, y, width, 19, 500, c.body, align)
  return pin.region ? doc.text(pin.region, x, bottom + 2, width, 21, 550, c.body, align) : bottom
}

function single(doc: Layout, snapshot: ComparisonSnapshot, gates: Gate[], y: number, boundaries?: AdminData) {
  const { mode, pins: [pin] } = snapshot
  const tj = mode === 'tj'
  const { text, rule } = doc
  const labelBottom = text(pin.label, margin, y, 710, 30, 700, c.body)
  text('Skor akses', right, y, 210, 22, 600, c.body, 'right')
  const scoreBottom = text(pin.score + '/100', right, y + 36, 210, 46, 750, c.blue, 'right')
  const locationBottom = locationLines(doc, pin, margin, labelBottom + 4, 710, 'left')
  const verdictBottom = text(snapshot.verdict, margin, locationBottom + 12, 710, 42, 750)
  y = Math.max(verdictBottom, scoreBottom) + 26
  const radii = tj ? [800, 1000, 1200] : [400, 800, 1500]
  const top = y
  doc.add(ctx => {
    ctx.save()
    ctx.translate(margin, top)
    diagram(pin, radii, gates, boundaries)(ctx)
    ctx.restore()
  })
  y += diagramHeight + 14
  y = text('Jarak garis lurus dari A · ' + radii.map(metersText).join(' / '), margin, y, content, 20, 500, c.body)
  y = text(pin.walk,
    margin, y + 14, content, 26, 700, pin.zone ? c.green : c.amber)
  y += 28
  rule(y)
  const places = tj ? [pin.nearest, pin.other] : [pin.other, pin.nearest]
  return Math.max(...places.map((place, i) => {
    const x = margin + i * (content / 2 + 14)
    const w = content / 2 - 28
    text((i ? 'Kereta' : 'TransJakarta') + ' terdekat', x, y + 24, w, 22, 600, c.body)
    let bottom = text(place?.name ?? 'Data belum tersedia', x, y + 60, w, 26, 700)
    if (place) bottom = text(place.distance + ' garis lurus', x, bottom + 6, w, 24, 600, c.body)
    return bottom
  }))
}

function comparison(doc: Layout, snapshot: ComparisonSnapshot, y: number) {
  const { pins, rows, winners } = snapshot
  const { text, rect, rule } = doc
  y = text(snapshot.verdict, margin, y, content, 42, 750) + 42
  const labelWidth = 205
  const col = (content - labelWidth) / pins.length
  const edge = (i: number) => Math.round(margin + labelWidth + (i + 1) * col - 16)
  const top = y
  const background = doc.steps.length
  text('Lokasi', margin + 16, y + 24, labelWidth - 28, 22, 600, c.body)
  const bottom = pins.map((pin, i) => {
    text(pin.slot, edge(i), y + 18, col - 32, 30, 750, c.blue, 'right')
    const labelBottom = text(pin.label, edge(i), y + 62, col - 32, 23, 700, c.ink, 'right')
    return locationLines(doc, pin, edge(i), labelBottom + 6, col - 32, 'right')
  })
  y = Math.max(...bottom) + 22
  const band = y - top
  doc.steps.splice(background, 0, ctx => {
    ctx.fillStyle = c.band
    ctx.fillRect(margin, top, content, band)
  })
  for (const row of rows) {
    rule(y)
    const numeric = ['score', 'distance', 'options'].includes(row.key)
    const best = winners[row.key]
    const nameBottom = text(row.name, margin + 16, y + 34, labelWidth - 24, 22, 550, c.body)
    const values = row.values.map((value, i) => {
      const win = best && best.length < pins.length && best.includes(i)
      const color = row.key === 'walk' ? (pins[i].zone ? c.green : c.amber) : win ? c.blue : c.ink
      const end = text(value, edge(i), y + (numeric ? 28 : 34), col - 32,
        numeric ? 32 : 22, win ? 800 : 600, color, 'right')
      if (win) rect(edge(i) - 34, end + 6, 34, 3, c.blue)
      return end
    })
    y = Math.max(y + 108, nameBottom + 30, ...values.map(end => end + 30))
  }
  rule(y)
  const ranked = Object.values(winners).some(indices => indices.length < pins.length)
  return ranked ? text('Garis biru menandai nilai terbaik pada tiap baris.', margin, y + 22, content, 20, 550, c.body) : y
}

export function buildReceipt(ctx: CanvasRenderingContext2D, snapshot: ComparisonSnapshot, gates: Gate[],
  date: Date, boundaries?: AdminData) {
  const doc = layout(ctx)
  const { rule, text } = doc
  const count = snapshot.pins.length
  const heading = count === 1 ? 'Akses ' : 'Komparasi ' + count + ' lokasi · '
  const brand = 'Jangkau'
  text(brand, margin, 46, 235, 36, 800, c.blue)
  const offset = Math.ceil(ctx.measureText(brand).width) + 12
  const subtitleBottom = text('· Peta Akses Jabodetabek', margin + offset, 55, 500 - offset, 22, 550, c.body)
  const modeBottom = text(heading + snapshot.title, right, 54, content - 532, 24, 650, c.body, 'right')
  let y = Math.max(120, subtitleBottom + 28, modeBottom + 28)
  rule(y)
  y = count === 1 && (snapshot.mode === 'rel' || snapshot.mode === 'tj')
    ? single(doc, snapshot, gates, y + 36, boundaries) : comparison(doc, snapshot, y + 40)
  y = Math.max(1160, y + 38)
  rule(y)
  y += 22
  y = text(snapshot.caveats.join(' '), margin, y, content, 16, 500, c.body)
  const stamp = date.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
  y = text('Jangkau · ' + stamp + '     © OpenStreetMap contributors · ODbL 1.0', margin, y + 18, content, 16, 550, c.muted)
  return { steps: doc.steps, height: Math.max(1350, y + 48) }
}
