type Rect = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>

const gap = 4

function fits(box: Rect, occupied: Rect[], width: number, height: number) {
  return box.left >= gap && box.top >= gap && box.right <= width - gap && box.bottom <= height - gap &&
    !occupied.some(r => r.right > r.left && r.bottom > r.top &&
      box.right + gap > r.left && box.left - gap < r.right &&
      box.bottom + gap > r.top && box.top - gap < r.bottom)
}

export function selectedPosition(x: number, y: number, label: Pick<DOMRect, 'width' | 'height'>,
  obstacles: Rect[], width: number, height: number) {
  if (x < 0 || y < 0 || x > width || y > height) return
  const halfW = label.width / 2
  const halfH = label.height / 2
  const dx = halfW + 20
  const dy = halfH + 20
  const offsets = [[dx, 0], [-dx, 0]]
  // Keep long names close to the dot even when controls block one side.
  for (const offset of [-dy, dy, -dy * 2, dy * 2]) {
    for (const shift of [0, -halfW, halfW, -dx, dx]) offsets.push([shift, offset])
  }
  for (const [right, down] of offsets) {
    const left = x + right - halfW
    const top = y + down - halfH
    const box = { left, top, right: left + label.width, bottom: top + label.height }
    if (fits(box, obstacles, width, height)) return box
  }
}

// Candidates are already ordered by priority. Only visible labels reserve space.
export function visibleLabels(labels: Rect[], obstacles: Rect[], width: number, height: number) {
  const occupied = [...obstacles]
  return labels.map(box => {
    if (!fits(box, occupied, width, height)) return false
    occupied.push(box)
    return true
  })
}
