import { rating } from '../scoring.ts'
import { requireCoverage } from '../coverage.ts'
import { pinCoordinates } from '../pinCoordinates.ts'
import type { ComparisonSnapshot } from './buildSummary.ts'

export function formatWhatsapp(snapshot: ComparisonSnapshot, url: string) {
  requireCoverage(snapshot.pins)
  const { title, verdict, pins, mode, caveats } = snapshot
  const other = mode === 'tj' ? 'Kereta' : 'TransJakarta'
  return [
    '*Jangkau · ' + title + '*', verdict, '',
    ...pins.flatMap((pin, i) => [
      pin.slot + '. ' + pin.label + ' · ' + pin.score + '/100' + (mode === 'gabungan' ? ' · ' + rating(pin.score) : ''),
      pinCoordinates(pin.point),
      ...(pin.region ? [pin.region] : []),
      ...(mode === 'tol' || mode === 'gabungan'
        ? snapshot.rows.slice(1).map(row => row.name + ' · ' + row.values[i])
        : [...(pins.length > 1 ? [pin.nearest.name + ' · ' + pin.nearest.distance + ' garis lurus'] : []), pin.walk]),
      ...(pin.other ? [other + ' terdekat · ' + pin.other.name + ' (' + pin.other.distance + ' garis lurus)'] : []),
      '',
    ]),
    ...caveats, '', url,
  ].join('\n')
}
