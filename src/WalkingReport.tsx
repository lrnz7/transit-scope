import type { Report } from './lib/scoring'
import type { WalkingIndex } from './lib/isochrones'

const labels = {
  400: '≤ 400 m (~5 mnt)',
  800: '401–800 m (~10 mnt)',
  1200: '801–1.200 m (~15 mnt)',
}

export function WalkingWarning({ report, zones }: { report: Report; zones?: WalkingIndex | null }) {
  const first = report.nearest[0]
  if (!first || first.meters > 800 || zones === undefined ||
      zones?.lookup(first.station.properties.id, report.point)) return null
  return (
    <p role="status" className="access-warning">
      {zones === null ? 'Zona jalan kaki gagal dimuat.' : 'Pin di luar zona jalan kaki 1.200 m.'}
      {' '}Jarak lurus yang dekat belum menjamin jalan kaki singkat.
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
  const { station, meters } = report.nearest[0]
  const { id, name } = station.properties
  const radius = zones?.lookup(id, report.point)
  const outer = zones?.rings(id).at(-1)?.properties
  const nearGap = outer && !radius && meters <= outer.snapMeters + 28 &&
    !zones?.lookup(id, station.geometry.coordinates)
  const limited = outer && (outer.snapMeters > 150 || outer.reachableNodes < 250 || outer.areaM2 < 400_000)
  const farther = zones && meters <= 1200 && (!radius || (radius > 400 && meters <= radius - 400))
  const estimate = zones === undefined ? 'Memuat zona…' : zones === null ? 'Belum tersedia'
    : radius ? labels[radius] : nearGap || limited ? 'Di luar zona terpetakan' : '> 1.200 m (di luar zona 15 mnt)'
  return (
    <section className="walk-report" aria-label="Perbandingan jarak jalan kaki">
      <h2>Pin {pin} ke {name}</h2>
      <dl aria-live="polite">
        <div><dt>Jarak garis lurus (Euclidean)</dt><dd>{meters.toLocaleString('id-ID')} m</dd></div>
        <div><dt>Zona jalan kaki (jaringan OSM)</dt><dd>{estimate}</dd></div>
      </dl>
      {outer?.fallbackSnap && <p>Ruas terdekat terputus di peta OSM. Zona dihitung dari ruas lain
        yang berjarak {Math.round(outer.snapMeters)} m dari titik stasiun.</p>}
      {nearGap && !outer.fallbackSnap && <p>Titik stasiun berjarak {Math.round(outer.snapMeters)} m dari jalan terdekat di OSM.
        Jarak jalan kaki dari pin ini belum bisa dipastikan.</p>}
      {limited ? <p><b>Periksa akses stasiun.</b> Koneksi jalan di OSM terbatas. Zona ini bisa terlalu kecil.</p>
        : !nearGap && farther && <p><b>Jalan kaki bisa lebih jauh.</b> Sungai, tol, atau tembok mungkin membuat Anda harus memutar.</p>}
      {zones && <>
        <button role="switch" aria-checked={enabled} onClick={toggle}>
          Zona 3 stasiun terdekat
          <span className="switch" aria-hidden><i /></span>
        </button>
        <p>Zona dihitung dari jalan yang terpetakan. Portal atau tembok bisa menutup akses. Gang dan JPO kecil mungkin belum tercatat di OSM.</p>
      </>}
    </section>
  )
}
