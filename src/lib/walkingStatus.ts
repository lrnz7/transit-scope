import { metersText } from './distance.ts'
import type { Radius, WalkingIndex, Zone } from './isochrones.ts'
import type { Report } from './scoring.ts'

type Input = {
  state: 'loading' | 'error' | 'ready'
  meters: number
  radius?: Radius
  stationRadius?: Radius
  outer?: Pick<Zone['properties'], 'snapMeters' | 'reachableNodes' | 'areaM2' | 'fallbackSnap'>
}

const labels = {
  400: '≤ 400 m (~5 menit)',
  800: '401–800 m (~10 menit)',
  1200: '801 m–1,2 km (~15 menit)',
}

export function walkingStatus({ state, meters, radius, stationRadius, outer }: Input) {
  if (state === 'loading') return {
    kind: 'loading', estimate: 'Memuat zona…', summary: 'Zona jalan kaki masih dimuat.',
  }
  if (state === 'error' || !outer) return {
    kind: 'error', estimate: 'Belum tersedia', summary: 'Zona jalan kaki gagal dimuat.',
    warning: 'Zona jalan kaki gagal dimuat. Jarak yang tertera memakai garis lurus.',
  }
  const fallback = outer.fallbackSnap
    ? 'Ruas terdekat terputus di peta. Zona dihitung dari ruas lain yang berjarak ' +
      metersText(outer.snapMeters) + ' dari titik stasiun.' : undefined
  if (outer.snapMeters > 150 || outer.reachableNodes < 250 || outer.areaM2 < 400_000) return {
    kind: 'limited', estimate: 'Data jalan kaki terbatas', fallback,
    warning: 'Jalur di sekitar stasiun ini belum terpetakan dengan baik. Waktu berjalan sebenarnya belum dapat dipastikan.',
    summary: 'Akses jalan kaki belum dapat dipastikan.\nData jaringan di sekitar stasiun terbatas.',
  }
  if (!radius && !stationRadius && meters <= outer.snapMeters + 28) {
    const gap = 'Titik stasiun berjarak ' + metersText(outer.snapMeters) + ' dari jalan yang dipakai untuk menghitung zona.'
    return {
      kind: 'gap', estimate: 'Di luar zona terpetakan', fallback,
      warning: gap + ' Jarak jalan kaki dari pin ini belum bisa dipastikan.',
      summary: 'Akses jalan kaki belum dapat dipastikan.\n' + gap,
    }
  }
  const detour = meters <= 800 && (!radius || (radius > 400 && meters <= radius - 400))
  const warning = detour ? 'Sungai, tol, atau tembok mungkin membuat Anda harus memutar.' : undefined
  const summary = radius ? 'Masuk zona jalan kaki ≤' + metersText(radius) : 'Di luar zona jalan kaki 1,2 km.'
  return {
    kind: radius ? 'covered' : detour ? 'detour' : 'outside', fallback, warning,
    estimate: radius ? labels[radius] : '> 1,2 km (di luar zona 15 menit)',
    summary: summary + (!radius && detour ? '\nJalan kaki bisa lebih jauh.' : ''),
  }
}

export function reportWalking(report: Report, zones?: WalkingIndex | null) {
  const { station, meters } = report.nearest[0]
  const { id } = station.properties
  const outer = zones?.rings(id).at(-1)?.properties
  const radius = zones?.lookup(id, report.point)
  const stationRadius = !radius ? zones?.lookup(id, station.geometry.coordinates) : undefined
  const status = walkingStatus({
    state: zones === undefined ? 'loading' : zones === null ? 'error' : 'ready',
    meters, radius, stationRadius, outer,
  })
  return { ...status, radius }
}
