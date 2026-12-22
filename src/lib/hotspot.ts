import { distanceScore } from './scoring.ts'

// Stop the gradient at the last whole metre with a positive distance score.
let limit = 3000
while (limit > 0 && !distanceScore(limit)) limit--
export const radiusMeters = limit

export function paintStation(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, score: number) {
  if (score <= 0) return
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(0, `rgb(51 78 172 / ${score * 0.005})`)
  gradient.addColorStop(0.5, `rgb(51 78 172 / ${score * 0.0015})`)
  gradient.addColorStop(1, '#334EAC00')
  ctx.fillStyle = gradient
  ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
}
