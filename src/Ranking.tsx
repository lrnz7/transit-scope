import { Fragment, useState } from 'react'
import { ArrowUpRight } from '@phosphor-icons/react'
import {
  rankAlternatives,
  sawCsv,
  slots,
  weights,
  type Alternative,
} from './lib/saw'
import type { GateGroup } from './lib/gateDisplay'
import { arterialDetail, metersText, arterialLabel } from './lib/distance'
import { rating, type Report } from './lib/scoring'
import { requireCoverage } from './lib/coverage'
import { directions } from './lib/directions'
import type { IndexTab } from './AccessIndex'

function pinLabel(index: number, label: string) {
  return label === 'Pin ' + slots[index] ? label : slots[index] + ' · ' + label
}

export function GateList({ row, groups }: { row: Alternative; groups: GateGroup[] }) {
  if (!groups.length) return null
  return (
    <ol className="gate-list" aria-label={'Akses masuk tol terdekat, jarak garis lurus dari Pin ' + slots[row.index]}>
      {groups.map(({ name, road, separation, start, accesses }) => (
        <li key={start} className={road ? 'gate-road' : undefined}>
          {road && <div>
            <b>{name}</b>
            <small>{road}{separation && ' · Jarak antarakses ' + separation}</small>
          </div>}
          {accesses.map(({ meters, coordinates }, i) => (
            <div className="gate-route" key={i}>
              <span>{road ? 'Akses ' + (start + i + 1) : name}</span>
              <span>{metersText(meters)}</span>
              <a
                target="_blank"
                rel="noopener noreferrer"
                aria-label={'Rute ke ' + name + (road ? ' ' + road : '') + ' dari Pin ' + slots[row.index] +
                  ', pilihan ' + (start + i + 1)}
                href={directions(row.point, coordinates, 'driving')}
              >
                Rute berkendara <ArrowUpRight className="inline" aria-hidden />
              </a>
            </div>
          ))}
        </li>
      ))}
    </ol>
  )
}

export function Ranking({
  rows,
  reports,
  active,
  choose,
  remove,
  gateGroups,
  tab,
}: {
  rows: Alternative[]
  reports: (Report | null)[]
  active: number
  choose: (i: number) => void
  remove: (i: number) => void
  gateGroups: GateGroup[][]
  tab: IndexTab
}) {
  const [expanded, setExpanded] = useState<number | null>(null)
  return (
    <table className="ranking" aria-label="Peringkat lokasi">
      <thead>
        <tr>
          <th>#</th>
          <th>Label</th>
          <th>Skor</th>
          <th>×</th>
        </tr>
      </thead>
      <tbody>
        {rankAlternatives(rows).map((row, rank) => {
          const { index, label, score, transit, toll, arterialMeters } = row
          const rail = reports[index]?.nearest[0]
          const gate = gateGroups[index]?.[0]
          const destination = tab === 'Tol' || !rail ? gate?.name : rail.station.properties.name
          const meters = tab === 'Tol' || !rail ? gate?.accesses[0].meters : rail.meters
          const open = active === index && expanded === index
          const toggle = () => {
            choose(index)
            setExpanded(open ? null : index)
          }
          return (
            <Fragment key={index}>
              <tr data-active={index === active} onClick={toggle}>
                <td>{rank + 1}</td>
                <td>
                  <button aria-expanded={open}>
                    <span className="rank-label">{pinLabel(index, label)}</span>
                    {destination && meters != null && (
                      <span className="rank-detail">
                        <span>{destination}</span> · {metersText(meters)}
                      </span>
                    )}
                    <span className="rank-summary">Pin {slots[index]} · Peringkat {rank + 1} dari {rows.length}</span>
                  </button>
                </td>
                <td><span>{score ?? '–'}</span>{tab === 'Gabungan' && score !== null && <small>{rating(score)}</small>}</td>
                <td>
                  <button
                    aria-label={'Hapus Pin ' + slots[index]}
                    onClick={(event) => {
                      event.stopPropagation()
                      setExpanded(null)
                      remove(index)
                    }}
                  >
                    ×
                  </button>
                </td>
              </tr>
              {open && (
                <tr>
                  <td colSpan={4}>
                    <div className="indicators" role="group" aria-label={pinLabel(index, label)}>
                      {tab !== 'Tol' && <span>Kereta {transit ?? '–'}</span>}
                      {tab !== 'Transit' && <span>Tol {toll ?? '–'}</span>}
                      {tab === 'Gabungan' && <span>
                        {arterialMeters == null ? 'Jalan utama –' : arterialLabel(row.point, arterialMeters)}
                      </span>}
                    </div>
                    {tab !== 'Transit' && <GateList row={row} groups={gateGroups[index]} />}
                  </td>
                </tr>
              )}
            </Fragment>
          )
        })}
      </tbody>
    </table>
  )
}

export function Calculation({
  rows,
  percent,
  loading,
}: {
  rows: Alternative[]
  percent: number
  loading: boolean
}) {
  const w = weights(percent)
  function download() {
    requireCoverage(rows)
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
      new Blob([sawCsv(rows, percent)], { type: 'text/csv;charset=utf-8' }),
    )
    link.download = 'Jangkau-SAW.csv'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  return (
    <details className="calculation">
      <summary>Rincian hitungan</summary>
      <p>
        Bobot kereta {w.transit}% · Tol {w.toll}%
      </p>
      {rows.map(({ index, label, point, transit, toll, arterialMeters, result }) => (
        <section key={index}>
          <b>{pinLabel(index, label)}</b>
          <div>
            Kereta {transit ?? '–'} · Tol {toll ?? '–'}
          </div>
          <div>Skor dasar: {result?.rawSawScore.toLocaleString('id-ID') ?? '–'}</div>
          <div>
            {arterialMeters == null
              ? 'Jalan utama tidak tersedia (tidak dipotong)'
              : result ? arterialDetail(point, arterialMeters, result) : arterialLabel(point, arterialMeters)}
          </div>
          <strong>{result?.provisional ? 'Skor sementara' : 'Skor akhir'}: {result?.score ?? '–'}</strong>
          {result && <div>{result.label}</div>}
        </section>
      ))}
      {loading && <p role="status">Memuat data jalan…</p>}
      <button disabled={loading || rows.some(row => row.result?.provisional)} onClick={download}>
        Unduh CSV
      </button>
    </details>
  )
}
