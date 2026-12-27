type Tile = { x: number; y: number; z: number; failed?: boolean }

export function viewportFailed(tiles: Iterable<Tile>, zoom: number,
  { left, top, right, bottom }: { left: number; top: number; right: number; bottom: number }) {
  let failed = false
  for (const tile of tiles) {
    if (tile.z !== zoom || tile.x >= right || tile.x + 1 <= left ||
        tile.y >= bottom || tile.y + 1 <= top) continue
    if (!tile.failed) return false
    failed = true
  }
  return failed
}
