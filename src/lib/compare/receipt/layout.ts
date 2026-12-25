import { colors, font } from './themes.ts'

export const width = 1080
export const margin = 52
export const content = width - margin * 2
export const right = width - margin

type Measure = (s: string) => number

export function wrapText(text: string, limit: number, measure: Measure) {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const word of paragraph.trim().split(/\s+/)) {
      const next = line ? line + ' ' + word : word
      if (measure(next) <= limit) {
        line = next
        continue
      }
      if (line) lines.push(line)
      line = ''
      for (const char of word) {
        if (line && measure(line + char) > limit) {
          lines.push(line)
          line = ''
        }
        line += char
      }
    }
    lines.push(line)
  }
  return lines
}

type Box = { x: number; y: number; w: number; h: number }
export function intersects(a: Box, b: Box) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

export type Paint = (ctx: CanvasRenderingContext2D) => void
export function layout(measure: CanvasRenderingContext2D) {
  // Measure first. Changing canvas.height clears all pixels and resets the drawing state.
  const steps: Paint[] = []
  const add = (draw: Paint) => steps.push(draw)
  function rect(x: number, y: number, w: number, h: number, color: string) {
    add(ctx => {
      ctx.fillStyle = color
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
    })
  }
  const rule = (y: number) => rect(margin, y, content, 1, colors.rule)
  function text(value: string, x: number, y: number, max: number, size: number,
    weight = 500, color = colors.ink, align: 'left' | 'right' = 'left') {
    const face = font(size, weight)
    measure.font = face
    const lines = wrapText(value, max, s => measure.measureText(s).width)
    const line = Math.ceil(size * 1.28)
    add(ctx => {
      ctx.font = face
      ctx.fillStyle = color
      ctx.textAlign = align
      ctx.textBaseline = 'middle'
      lines.forEach((s, i) => ctx.fillText(s, Math.round(x), Math.round(y + line * (i + 0.5))))
    })
    return y + lines.length * line
  }
  return { add, rule, rect, text, steps }
}

export type Layout = ReturnType<typeof layout>
