import { ArrowUpRight } from '@phosphor-icons/react'
import { classifyCoverage } from './lib/coverage'
import { directions } from './lib/directions'
import { metersText } from './lib/distance'
import type { Report } from './lib/scoring'
import type { WalkingIndex } from './lib/isochrones'
import { reportWalking } from './lib/walkingStatus'

export function WalkingWarning({ report, zones }: { report: Report; zones?: WalkingIndex | null }) {
  const first = report.nearest[0]
  if (!first || first.meters > 800) return null
  const status = reportWalking(report, zones)
  if (!status.warning || status.kind === 'covered') return null
  return (
    <p role="status" className="access-warning">
      {status.kind === 'limited' && <><b>{status.estimate}</b><br /></>}
      {status.kind === 'detour' && 'Pin di luar zona jalan kaki 1,2 km. '}
      {status.warning}
    </p>
  )
}

export function WalkingReport({ report, zones, enabled, toggle, pin }: {
  report: Report
  zones: WalkingIndex | null | undefined
  enabled: boolean
  toggle: () => void
  pin: string
}) {
  if (classifyCoverage(report.point) === 'distant_land') return null
  const { station, meters } = report.nearest[0]
  const { name } = station.properties
  const walk = meters <= 2500
  const { estimate, warning, fallback } = reportWalking(report, zones)
  return (
    <section className="walk-report" aria-label="Perbandingan jarak jalan kaki">
      <h2>Pin {pin} ke {name}</h2>
      <dl aria-live="polite">
        <div><dt>Jarak garis lurus</dt><dd>{metersText(meters)}</dd></div>
        <div><dt>Zona jalan kaki</dt><dd>{estimate}</dd></div>
      </dl>
      <a className="directions" target="_blank" rel="noopener noreferrer"
        href={directions(report.point, station.geometry.coordinates, walk ? 'walking' : undefined)}>
        {walk ? 'Rute jalan kaki' : 'Lihat arah'} <ArrowUpRight aria-hidden />
      </a>
      <p>{!walk && 'Jarak lurus lebih dari 2,5 km. '}Tujuan di titik stasiun. Letak pintu masuk bisa berbeda.</p>
      {warning && <p>{warning}</p>}
      {fallback && <p>{fallback}</p>}
      {zones && <>
        <button role="switch" aria-checked={enabled} onClick={toggle}>
          Zona 3 stasiun terdekat
          <span className="switch" aria-hidden><i /></span>
        </button>
        <p>Zona dihitung dari jalan yang terpetakan. Portal atau tembok bisa menutup akses. Gang dan JPO kecil mungkin belum tercatat di peta.</p>
      </>}
    </section>
  )
}
