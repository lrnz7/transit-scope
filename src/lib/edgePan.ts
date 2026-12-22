import type L from 'leaflet'

function speed(position: number, length: number) {
  const distance = Math.min(position, length - position)
  if (distance > 32) return 0
  return (position < length / 2 ? -1 : 1) * (60 + 240 * (1 - distance / 32))
}

export function edgePan(map: L.Map) {
  const desktop = matchMedia('(min-width: 760px) and (hover: hover) and (pointer: fine)')
  if (navigator.maxTouchPoints) return
  const container = map.getContainer()
  let frame = 0
  let x = 0, y = 0, last = 0, dx = 0, dy = 0

  function stop() {
    if (!frame) return
    delete container.dataset.edgePan
    cancelAnimationFrame(frame)
    frame = dx = dy = 0
  }

  function pan(now: number) {
    const target = document.elementFromPoint(x, y)
    if (!desktop.matches || !target || !container.contains(target) ||
      target.closest('.leaflet-control, .leaflet-popup, button') || document.querySelector('dialog[open]'))
      return stop()
    const elapsed = Math.min(40, now - last) / 1000
    last = now
    dx += speed(x, innerWidth) * elapsed
    dy += speed(y, innerHeight) * elapsed
    const offset: L.PointTuple = [Math.trunc(dx), Math.trunc(dy)]
    dx -= offset[0]
    dy -= offset[1]
    if (offset[0] || offset[1]) {
      container.dataset.edgePan = 'true'
      map.panBy(offset, { animate: false })
    }
    frame = requestAnimationFrame(pan)
  }

  function move(e: PointerEvent) {
    x = e.clientX
    y = e.clientY
    if (e.pointerType !== 'mouse' || e.buttons || !desktop.matches ||
      (!speed(x, innerWidth) && !speed(y, innerHeight))) return stop()
    if (!frame) {
      last = performance.now()
      frame = requestAnimationFrame(pan)
    }
  }

  const controller = new AbortController()
  const { signal } = controller
  window.addEventListener('pointermove', move, { signal })
  window.addEventListener('pointerdown', stop, { signal })
  window.addEventListener('blur', stop, { signal })
  window.addEventListener('resize', stop, { signal })
  document.addEventListener('pointerleave', stop, { signal })
  document.addEventListener('visibilitychange', stop, { signal })
  return () => {
    controller.abort()
    stop()
  }
}
