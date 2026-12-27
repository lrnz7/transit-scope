export function spatialGrid<T>(size: number) {
  const cells = new Map<string, Set<T>>()
  const overflow = new Set<T>()
  function visit(x: number, y: number, x2: number, y2: number, run: (key: string) => void) {
    if (![x, y, x2, y2].every(n => Number.isSafeInteger(Math.floor(n / size)))) return
    for (let i = Math.floor(x / size); i <= Math.floor(x2 / size); i++)
      for (let j = Math.floor(y / size); j <= Math.floor(y2 / size); j++) run(i + ':' + j)
  }
  return {
    add(item: T, x: number, y: number, x2 = x, y2 = y) {
      // Keep long routes out of thousands of cells at high zoom.
      if ((2 + Math.abs(x2 - x) / size) * (2 + Math.abs(y2 - y) / size) > 256) {
        overflow.add(item)
        return
      }
      visit(Math.min(x, x2), Math.min(y, y2), Math.max(x, x2), Math.max(y, y2), key => {
        let cell = cells.get(key)
        if (!cell) cells.set(key, cell = new Set())
        cell.add(item)
      })
    },
    near(x: number, y: number, radius: number) {
      const result = new Set(overflow)
      visit(x - radius, y - radius, x + radius, y + radius, key => {
        cells.get(key)?.forEach(item => result.add(item))
      })
      return result
    },
  }
}

export function memoPoints<T>(compute: (point: number[]) => T) {
  const cache = new Map<string, T>()
  return (point: number[]) => {
    const key = point[0] + ',' + point[1]
    const value = cache.has(key) ? cache.get(key)! : compute(point)
    cache.delete(key)
    if (cache.size >= 32) cache.delete(cache.keys().next().value!)
    cache.set(key, value)
    return value
  }
}
