import type { FitBoundsOptions, LatLngBounds, Map } from 'leaflet'

export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const fadeDuration = 200

export function frameRoute(map: Map, bounds: LatLngBounds, padding: () => FitBoundsOptions) {
  map.stop()
  function move() {
    const options = { ...padding(), maxZoom: 16 }
    if (reduceMotion()) {
      map.fitBounds(bounds, { ...options, animate: false })
    } else if (map.getBounds().pad(0.1).intersects(bounds)) {
      map.fitBounds(bounds, { ...options, animate: true, duration: 0.45 })
    } else {
      map.flyToBounds(bounds, { ...options, animate: true, duration: 0.65, easeLinearity: 0.35 })
    }
  }
  // Leaflet's CSS zoom ignores replacement views until zoomend, even after stop().
  function ready() {
    if (map.getPane('mapPane')?.classList.contains('leaflet-zoom-anim')) map.once('zoomend', move)
    else move()
  }
  let frame: number | undefined
  if (reduceMotion()) ready()
  else frame = requestAnimationFrame(ready)
  return () => {
    if (frame !== undefined) cancelAnimationFrame(frame)
    map.off('zoomend', move)
  }
}

export function fadeRoute(draw: (progress: number) => void) {
  if (reduceMotion()) {
    draw(1)
    return
  }
  const start = performance.now()
  let frame: number
  function tick(now: number) {
    const t = Math.min(1, Math.max(0, now - start) / fadeDuration)
    draw(t)
    if (t < 1) frame = requestAnimationFrame(tick)
  }
  draw(0)
  frame = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(frame)
}
