import { useEffect, useMemo, useState } from 'react'
import type { Position } from 'geojson'
import type { AdminRegion } from './lib/adminBoundaries'
import { boundaryStyles } from './lib/adminStyles'

async function loadBoundaries(signal: AbortSignal) {
  const [module, input] = await Promise.all([
    import('./lib/adminBoundaries'),
    fetch('/data/admin-boundaries.topojson', { signal }).then(response => {
      if (!response.ok) throw new Error('HTTP ' + response.status)
      return response.json()
    }),
  ])
  signal.throwIfAborted()
  return module.parseAdminBoundaries(input)
}

const loadCanvas = () => import('./AdminLayer')

function useResource<T>(enabled: boolean, load: (signal: AbortSignal) => Promise<T>) {
  const [cached, setCached] = useState<T>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!enabled || cached) return
    const controller = new AbortController()
    setFailed(false)
    const timer = window.setTimeout(() => {
      controller.abort()
      setFailed(true)
    }, 15000)
    load(controller.signal).then(result => {
      if (!controller.signal.aborted) setCached(result)
    }).catch(() => {
      if (controller.signal.aborted) return
      controller.abort()
      setFailed(true)
    }).finally(() => clearTimeout(timer))
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [enabled, load, cached, attempt])
  return { cached, failed: enabled && failed, retry: () => setAttempt(n => n + 1) }
}

export function useAdminLayer(enabled: boolean, points: (Position | null)[]) {
  const [searching, setSearching] = useState(false)
  const [highlight, setHighlight] = useState<AdminRegion | null>(null)
  const draw = enabled || !!highlight
  const lookup = useResource(draw || searching || points.some(Boolean), loadBoundaries)
  const canvas = useResource(draw, loadCanvas)
  const data = lookup.cached
  const districts = useMemo(() => points.map(point =>
    point ? data?.lookupAdminBoundary(point[1], point[0]) : undefined), [data, points])
  const regions = useMemo(() => districts.map(region =>
    region === undefined ? undefined : data?.formatRegion(region)), [data, districts])
  const failed = lookup.failed || canvas.failed
  return {
    enabled,
    regions,
    districts,
    choices: data?.districts,
    setSearching,
    highlight,
    setHighlight,
    highlightFailed: !!highlight && canvas.failed,
    lookupFailed: lookup.failed,
    outlines: enabled ? data : undefined,
    layer: draw && data && canvas.cached ? { data, enabled, highlight, Layer: canvas.cached.AdminLayer } : undefined,
    loading: enabled && (!data || !canvas.cached) && !failed,
    failed: enabled && failed,
    retry: () => {
      if (lookup.failed) lookup.retry()
      if (canvas.failed) canvas.retry()
    },
  }
}

export type LoadedAdminLayer = NonNullable<ReturnType<typeof useAdminLayer>['layer']>

export function AdminControl({ admin, toggle }: {
  admin: ReturnType<typeof useAdminLayer>
  toggle: () => void
}) {
  return (
    <div className="admin-control">
      <button role="switch" aria-checked={admin.enabled} aria-describedby="admin-note" onClick={toggle}>
        Batas wilayah
        <span className="switch" aria-hidden><i /></span>
      </button>
      <div className="admin-legend">
        {(['province', 'regency_city'] as const).map(level => (
          <span key={level}>
            <svg width="28" height="8" aria-hidden>
              <line x1="0" x2="28" y1="4" y2="4" stroke={boundaryStyles[level].color}
                strokeWidth={level === 'province' ? 2 : 1.8} strokeDasharray={boundaryStyles[level].dashArray} />
            </svg>
            {level === 'province' ? 'Provinsi' : 'Kab./Kota'}
          </span>
        ))}
      </div>
      <p className="bus-note" id="admin-note">Indikatif dari OSM untuk orientasi, bukan rujukan hukum.</p>
      {admin.loading && <p role="status" className="bus-note">Memuat batas wilayah…</p>}
      {admin.failed && (
        <p role="alert" className="bus-note">
          Batas wilayah gagal dimuat.
          <button onClick={admin.retry}>Coba lagi</button>
        </p>
      )}
    </div>
  )
}
