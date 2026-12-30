import { useEffect, useState } from 'react'
import { boundaryStyles } from './lib/adminStyles'

async function loadAdminLayer(signal: AbortSignal) {
  const [module, input] = await Promise.all([
    import('./AdminLayer'),
    fetch('/data/admin-boundaries.topojson', { signal }).then(response => {
      if (!response.ok) throw new Error('HTTP ' + response.status)
      return response.json()
    }),
  ])
  signal.throwIfAborted()
  return module.prepareAdminLayer(input)
}

export type LoadedAdminLayer = Awaited<ReturnType<typeof loadAdminLayer>>

export function useAdminLayer(enabled: boolean) {
  const [cached, setCached] = useState<LoadedAdminLayer>()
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
    loadAdminLayer(controller.signal).then(result => {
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
  }, [enabled, cached, attempt])
  return {
    enabled,
    layer: enabled ? cached : undefined,
    loading: enabled && !cached && !failed,
    failed: enabled && failed,
    retry: () => setAttempt(n => n + 1),
  }
}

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
                strokeWidth={level === 'province' ? 2 : 1.2} strokeDasharray={boundaryStyles[level].dashArray} />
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
