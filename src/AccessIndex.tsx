import { useMemo, useState } from 'react'
import { nearestGate, presets, saw, weights, type Gate } from './lib/saw'
import type { Reports, Slot } from './lib/scoring'
import { metersText } from './MapView'

export type IndexTab = 'Transit' | 'Tol' | 'SAW'

type Props = {
  percent: number
  setPercent: (percent: number) => void
  tab: 'Tol' | 'SAW'
  gates?: Gate[] | null
  reports: Reports
  comparing: boolean
  active: Slot
  choose: (slot: Slot) => void
  transitEnabled: boolean
  focus: boolean
  toggleFocus: () => void
}

export function AccessIndex({
  percent,
  setPercent,
  tab,
  gates,
  reports,
  comparing,
  active,
  choose,
  transitEnabled,
  focus,
  toggleFocus,
}: Props) {
  const [manual, setManual] = useState(false)
  const w = weights(percent)
  const nearest = useMemo(
    () => ({
      A: reports.A && nearestGate(reports.A.point, gates),
      B: reports.B && nearestGate(reports.B.point, gates),
    }),
    [reports, gates],
  )
  const slots: Slot[] = comparing ? ['A', 'B'] : ['A']
  const combined = tab === 'SAW'
  return (
    <section
      className="access-index"
      aria-label={combined ? 'Simple Additive Weighting' : 'Akses gerbang tol'}
    >
      {!gates && (
        <p role="status">
          {gates === null ? 'Data gerbang tol belum tersedia.' : 'Memuat gerbang tol…'}
        </p>
      )}
      {combined && !transitEnabled && <p>Aktifkan moda rel untuk menghitung SAW.</p>}
      <div className="index-pins" aria-live="polite">
        {slots.map((slot) => {
          const gate = nearest[slot]
          const transit = transitEnabled ? (reports[slot]?.score ?? null) : null
          const result = saw(transit, gate?.score ?? null, percent)
          const score = combined ? result?.score : gate?.score
          return (
            <div key={slot} data-slot={slot}>
              {comparing ? (
                <button aria-pressed={active === slot} onClick={() => choose(slot)}>
                  Pin {slot}
                </button>
              ) : (
                <b>Pin A</b>
              )}
              {!reports[slot] ? (
                <p>Pilih titik di peta.</p>
              ) : (
                <>
                  <strong>{score == null ? '—' : score + '/100'}</strong>
                  {combined ? (
                    <>
                      <b>{result?.label}</b>
                      <p>
                        Transit {transit ?? '—'} · Tol {gate?.score ?? '—'}
                      </p>
                    </>
                  ) : (
                    gate && (
                      <p>
                        {gate.name} · {metersText(gate.meters)}
                      </p>
                    )
                  )}
                </>
              )}
            </div>
          )
        })}
      </div>
      {combined ? (
        <>
          <h3>Bobot Transit / Tol</h3>
          {presets.map((p) => (
            <button
              key={p.name}
              aria-pressed={percent === p.transit}
              onClick={() => setPercent(p.transit)}
            >
              {p.name}
              <span>
                {p.transit}% / {p.toll}%
              </span>
            </button>
          ))}
          <button aria-expanded={manual} onClick={() => setManual(!manual)}>
            Sesuaikan bobot <span>{manual ? '−' : '+'}</span>
          </button>
          {(manual || !presets.some((p) => p.transit === percent)) && (
            <p>
              Transit {w.transit}% · Tol {w.toll}%
            </p>
          )}
          {manual && (
            <input
              type="range"
              min="0"
              max="100"
              aria-label="Bobot Transit"
              value={percent}
              onChange={(e) => setPercent(e.target.valueAsNumber)}
            />
          )}
        </>
      ) : (
        gates && (
          <button aria-pressed={focus} onClick={toggleFocus}>
            {focus ? 'Pulihkan lapisan peta' : 'Fokus gerbang tol'}
          </button>
        )
      )}
    </section>
  )
}
