import { MapPin, X } from '@phosphor-icons/react'
import { useState } from 'react'
import { presets, saw, weights, type NearestGates } from './lib/saw'
import type { Reports, Slot } from './lib/scoring'
import { metersText } from './MapView'

export type IndexTab = 'Transit' | 'Tol' | 'Gabungan'

type Props = {
  percent: number
  setPercent: (percent: number) => void
  tab: 'Tol' | 'Gabungan'
  nearest: NearestGates
  gateStatus: 'loading' | 'ready' | 'missing'
  reports: Reports
  comparing: boolean
  active: Slot
  removePin: (slot: Slot) => void
  choose: (slot: Slot) => void
  transitEnabled: boolean
  focus: boolean
  toggleFocus: () => void
}

const descriptions = {
  'Transit-Oriented': 'Akses rel unggul.',
  'Akses Seimbang': 'Rel dan tol seimbang.',
  'Bergantung Mobil': 'Akses tol unggul.',
  Terisolasi: 'Akses keduanya minim.',
}

function ScoreBar({ label, value }: { label: string; value: number | null }) {
  return (
    <label className="score-bar">
      {label}
      <span>{value ?? '—'}</span>
      {value !== null && <progress max={100} value={value} />}
    </label>
  )
}

function PriorityHelp() {
  return (
    <div className="priority">
      <h3>Prioritas perhitungan</h3>
      <button popoverTarget="priority-help" aria-label="Tentang prioritas perhitungan">
        <span aria-hidden>?</span>
      </button>
      <span className="weight-order">Transit / Tol</span>
      <div id="priority-help" popover="auto">
        <b>Metode SAW</b>
        <p>
          Skor gabungan menjumlahkan skor Transit dan Tol setelah masing-masing dikalikan bobotnya.
        </p>
        <p>
          <b>Pro-Transit</b> memberi bobot 70% pada rel. <b>Seimbang</b> memberi masing-masing 50%.{' '}
          <b>Fokus Akses Tol</b> memberi bobot 70% pada tol.
        </p>
        <button popoverTarget="priority-help" popoverTargetAction="hide">
          Tutup
        </button>
      </div>
    </div>
  )
}

export function AccessIndex({
  percent,
  setPercent,
  tab,
  nearest,
  gateStatus,
  reports,
  comparing,
  active,
  choose,
  removePin,
  transitEnabled,
  focus,
  toggleFocus,
}: Props) {
  const [manual, setManual] = useState(false)
  const w = weights(percent)
  const slots: Slot[] = comparing ? ['A', 'B'] : ['A']
  const combined = tab === 'Gabungan'
  return (
    <section
      className="access-index"
      aria-label={combined ? 'Simple Additive Weighting' : 'Akses gerbang tol'}
    >
      {gateStatus !== 'ready' && (
        <p role="status">
          {gateStatus === 'missing' ? 'Data gerbang tol belum tersedia.' : 'Memuat gerbang tol…'}
        </p>
      )}
      {combined && !transitEnabled && <p>Aktifkan moda rel untuk menghitung SAW.</p>}
      <div className="index-pins" aria-live="polite">
        {slots.map((slot) => {
          const gate = nearest[slot][0]
          const transit = transitEnabled ? (reports[slot]?.score ?? null) : null
          const result = saw(transit, gate?.score ?? null, percent)
          const score = combined ? result?.score : gate?.score
          return (
            <div key={slot} data-slot={slot}>
              <div className="row access-pin">
                {comparing ? (
                  <button aria-pressed={active === slot} onClick={() => choose(slot)}>
                    Pin {slot}
                  </button>
                ) : (
                  <>
                    <MapPin size={21} weight="fill" aria-hidden />
                    <b>Pin A</b>
                  </>
                )}
                {reports[slot] && (
                  <button
                    className="remove-pin"
                    aria-label={'Hapus Pin ' + slot}
                    onClick={() => removePin(slot)}
                  >
                    <X />
                  </button>
                )}
              </div>
              {!reports[slot] ? (
                <p>Pilih titik di peta.</p>
              ) : (
                <>
                  <div className="index-score">
                    <strong>{score == null ? '—' : score + '/100'}</strong>
                    {!combined && gate && <span>· {metersText(gate.meters)}</span>}
                  </div>
                  {combined ? (
                    <>
                      {result && (
                        <p className="access-summary" title={result.label}>
                          {descriptions[result.label]}
                        </p>
                      )}
                      <ScoreBar label="Transit" value={transit} />
                      <ScoreBar label="Tol" value={gate?.score ?? null} />
                    </>
                  ) : (
                    gate && (
                      <ol className="gate-list" aria-label={'Gerbang terdekat Pin ' + slot}>
                        {nearest[slot].map((item, i) => (
                          <li key={i}>
                            <span>{item.name}</span>
                            <span>{metersText(item.meters)}</span>
                          </li>
                        ))}
                      </ol>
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
          <PriorityHelp />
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
        gateStatus === 'ready' && (
          <button aria-pressed={focus} onClick={toggleFocus}>
            {focus ? 'Pulihkan lapisan peta' : 'Fokus gerbang tol'}
          </button>
        )
      )}
    </section>
  )
}
