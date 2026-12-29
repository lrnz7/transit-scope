import { Fragment, useState } from 'react'
import {
  rankAlternatives,
  sawCsv,
  slots,
  weights,
  type Alternative,
  type NearestGates,
} from './lib/saw'
import { metersText } from './lib/distance'
import { rating } from './lib/scoring'
import type { IndexTab } from './AccessIndex'

function pinLabel(index: number, label: string) {
  return label === 'Pin ' + slots[index] ? label : slots[index] + ' · ' + label
}

export function ArterialChip({ meters }: { meters: number | null }) {
  if (meters === null) return <span className="arterial">Data jalan belum tersedia</span>
  const band = meters <= 250 ? 'near' : meters <= 1000 ? 'middle' : 'far'
  return (
    <span className="arterial" data-band={band}>
      {band === 'near'
        ? 'Dekat jalan utama'
        : band === 'middle'
          ? 'Agak jauh dari jalan utama'
          : 'Jauh dari jalan utama'}
    </span>
  )
}

export function GateList({ row, gates }: { row: Alternative; gates: NearestGates[number] }) {
  const [lon, lat] = row.point
  if (!gates.length) return null
  return (
    <ol className="gate-list" aria-label={'Akses masuk tol terdekat, jarak garis lurus dari Pin ' + slots[row.index]}>
      {gates.map(({ name, meters, coordinates: [x, y] }, i) => (
        <li key={i}>
          <span>{name}</span>
          <span>{metersText(meters)}</span>
          <a
            target="_blank"
            rel="noopener noreferrer"
            aria-label={'Rute ke ' + name + ' dari Pin ' + slots[row.index] + ', pilihan ' + (i + 1)}
            href={`https://www.google.com/maps/dir/?api=1&origin=${lat},${lon}&destination=${y},${x}`}
          >
            Rute ↗
          </a>
        </li>
      ))}
    </ol>
  )
}

export function Ranking({
  rows,
  active,
  choose,
  remove,
  nearest,
  tab,
}: {
  rows: Alternative[]
  active: number
  choose: (i: number) => void
  remove: (i: number) => void
  nearest: NearestGates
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
                        Jalan utama {arterialMeters == null ? '–' : metersText(arterialMeters)}
                      </span>}
                    </div>
                    {tab !== 'Transit' && <GateList row={row} gates={nearest[index]} />}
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
      {rows.map(({ index, label, transit, toll, arterialMeters, result }) => (
        <section key={index}>
          <b>{pinLabel(index, label)}</b>
          <div>
            Kereta {transit ?? '–'} · Tol {toll ?? '–'}
          </div>
          <div>Skor dasar: {result?.rawSawScore.toLocaleString('id-ID') ?? '–'}</div>
          <div>
            Jarak garis lurus ke jalan utama:{' '}
            {arterialMeters == null
              ? 'tidak tersedia (tidak dipotong)'
              : metersText(arterialMeters)}
            {arterialMeters !== null &&
              result &&
              (arterialMeters <= 250
                ? ' (tidak dipotong)'
                : ' (−' +
                  result.correction.toLocaleString('id-ID') +
                  '% karena lokasi agak masuk ke dalam)')}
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
