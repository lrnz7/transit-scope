import { CheckCircle, MapPin, PersonSimpleWalk } from '@phosphor-icons/react'
import { classifyCoverage } from './lib/coverage'
import { compare, type Report, type Reports, type Slot } from './lib/scoring'
import { metersText } from './lib/distance'
import { PinLocation, RegionRetry } from './PinLocation'

interface Props {
  labels: string[]
  reports: Reports
  active: Slot
  choose: (slot: Slot) => void
  swap: () => void
}

export function Comparison({ labels, reports, active, choose, swap }: Props) {
  const result = compare(reports)
  const slots = ['A', 'B'] as const
  const rows = [
    {
      title: 'Stasiun terdekat',
      value: (r: Report) => {
        const { station, meters, minutes } = r.nearest[0]
        return (
          <>
            <b>{station.properties.name}</b>
            <small>
              {metersText(meters)} garis lurus
              {classifyCoverage(r.point) !== 'distant_land' && <>
                {' · '}<PersonSimpleWalk aria-hidden /> sekitar {minutes} menit jika jalurnya langsung
              </>}
            </small>
          </>
        )
      },
    },
    {
      title: 'Moda dalam 1,5 km',
      value: (r: Report) => (
        <>
          <b>{r.reachableModes.length} moda</b>
          <small>{r.reachableModes.join(' · ')}</small>
        </>
      ),
    },
    {
      title: 'Stasiun transit dalam 1,5 km',
      value: (r: Report) => (
        <>
          <b>{r.hub ? 'Ada' : 'Tidak ada'}</b>
          {r.hub && <small>{r.hub.properties.name}</small>}
        </>
      ),
    },
  ]
  const missing = !reports.A ? 'A' : 'B'
  return (
    <section className="comparison" aria-label="Perbandingan akses">
      <h2 className="sr-only">Skor Akses Transit</h2>
      <div role="group" aria-label="Pin aktif" className="slot-pair">
        {slots.map((slot, index) => (
          <div key={slot} className="slot-column">
            <button
              data-slot={slot}
              aria-pressed={active === slot}
              aria-label={'Pin ' + slot}
              aria-describedby={'score-' + slot + (reports[slot] ? ' location-' + index : '')}
              onClick={() => choose(slot)}
            >
              <span>
                <MapPin weight="fill" aria-hidden />{' '}
                {labels[index]?.trim() || 'Pin ' + slot}
              </span>
              {reports[slot] ? (
                <strong id={'score-' + slot}>
                  {reports[slot].score}
                  <small>/100</small>
                </strong>
              ) : (
                <b id={'score-' + slot}>Belum dipilih</b>
              )}
              {active === slot && <CheckCircle weight="fill" aria-hidden />}
            </button>
            {reports[slot] && <PinLocation point={reports[slot].point} index={index} paired />}
          </div>
        ))}
      </div>
      <RegionRetry />
      <div className="verdict" role="status">
        {result ? (
          <>
            <b data-slot={result.winner ?? ''}>
              {result.winner ? 'Pin ' + result.winner + ' unggul' : 'Seri'}
            </b>
            <span>Selisih {result.difference} poin</span>
          </>
        ) : active === missing || !reports[active] ? (
          'Pilih lokasi ' + active + ' di peta.'
        ) : (
          'Aktifkan Pin ' + missing + ' untuk memilih lokasinya.'
        )}
      </div>
      <div className="comparison-details">
        <dl>
          {rows.map((row) => (
            <div key={row.title}>
              <dt>{row.title}</dt>
              {slots.map((slot) => (
                <dd key={slot}>
                  <span className="sr-only">Pin {slot}</span>
                  {reports[slot] ? row.value(reports[slot]) : <small>Belum dipilih</small>}
                </dd>
              ))}
            </div>
          ))}
        </dl>
        <div className="compare-actions">
          <button disabled={!result} onClick={swap}>
            Tukar A ↔ B
          </button>
        </div>
      </div>
    </section>
  )
}
