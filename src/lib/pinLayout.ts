type Point = { x: number; y: number }

// Rotate around the true tip. Longer stems are needed only for dense groups.
export function pinLayout(points: Point[]) {
  const centers: Point[] = []
  return points.map(({ x, y }, i) => {
    const count = points.filter(p => Math.hypot(p.x - x, p.y - y) < 42).length
    const side = points.some((p, j) => j !== i && p.x < x && Math.hypot(p.x - x, p.y - y) < 42) ? 1 : -1
    const angles = count === 1 ? [0] : count === 2 ? [51 * side, -51 * side] :
      Array.from({ length: count }, (_, j) => (j - (count - 1) / 2) * 360 / count)
    const start = count <= 3 ? 27 : Math.ceil(21 / Math.sin(Math.PI / count))
    for (let radius = start; ; radius += 14) {
      for (const angle of [...angles, 0, 90, -90, 180]) {
        const radians = angle * Math.PI / 180
        const center = { x: x + radius * Math.sin(radians), y: y - radius * Math.cos(radians) }
        if (centers.some(p => Math.hypot(p.x - center.x, p.y - center.y) < 41)) continue
        centers.push(center)
        return { center, tilt: angle + 'deg', stem: radius - 20 }
      }
    }
  })
}
