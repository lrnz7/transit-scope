import { MapPin, X } from '@phosphor-icons/react'
import { supportsPopover } from './lib/popover'
import { useRef, useState, type CSSProperties } from 'react'
import { presets, slots, weights, type Alternative, type NearestGates } from './lib/saw'
import { ArterialChip, GateList } from './Ranking'
import { metersText } from './MapView'

export type IndexTab = 'Transit' | 'Tol' | 'Gabungan'

type Props = {
  percent: number
  setPercent: (percent: number) => void
  tab: 'Tol' | 'Gabungan'
  nearest: NearestGates
  loadingRoads: boolean
  gateStatus: 'loading' | 'ready' | 'missing'
  rows: Alternative[]
  comparing: boolean
  active: number
  removePin: (slot: number) => void
  choose: (slot: number) => void
  transitEnabled: boolean
  focus: boolean
  toggleFocus: () => void
}

function PriorityHelp() {
  const native = supportsPopover()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  function close() {
    setOpen(false)
    trigger.current?.focus()
  }
  return (
    <div className="priority" onKeyDown={event => {
      if (open && event.key === 'Escape') {
        event.stopPropagation()
        close()
      }
    }}>
      <h3>Fokus penilaian</h3>
      <button ref={trigger} popoverTarget={native ? 'priority-help' : undefined}
        aria-expanded={native ? undefined : open} aria-controls="priority-help"
        onClick={native ? undefined : () => setOpen(!open)} aria-label="Tentang fokus penilaian">
        <span aria-hidden>?</span>
      </button>
      <span className="weight-order">Transit / Tol</span>
      <div id="priority-help" popover={native ? 'auto' : undefined} hidden={!native && !open}>
        <b>Cara menghitung skor</b>
        <p>Jarak ke jalan utama bisa mengurangi skor gabungan.</p>
        <p>
          <b>Naik transportasi umum</b> memberi bobot 70% pada rel. <b>Seimbang</b> memberi
          masing-masing 50%. <b>Prioritas akses tol</b> memberi bobot 70% pada tol.
        </p>
        <button popoverTarget={native ? 'priority-help' : undefined}
          popoverTargetAction={native ? 'hide' : undefined} onClick={native ? undefined : close}>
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
  loadingRoads,
  gateStatus,
  rows,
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
      {combined && loadingRoads && <p role="status">Memuat jalan arteri. Skor sementara tanpa koreksi arteri.</p>}
      {combined && !transitEnabled && <p>Aktifkan moda rel untuk melihat skor gabungan.</p>}
      {rows.length <= 2 && (
        <div className="index-pins" aria-live="polite">
          {Array.from({ length: comparing ? 2 : 1 }, (_, index) => {
            const row = rows.find((item) => item.index === index)
            const gate = nearest[index]?.[0]
            const slot = slots[index]
            return (
              <div key={slot} data-slot={slot}>
                <div className="row access-pin">
                  {comparing ? (
                    <button aria-pressed={active === index} onClick={() => choose(index)}>
                      {row?.label ?? 'Pin ' + slot}
                    </button>
                  ) : (
                    <>
                      <MapPin size={21} weight="fill" aria-hidden />
                      <b>Pin A</b>
                    </>
                  )}
                  {row && (
                    <button
                      className="remove-pin"
                      aria-label={'Hapus Pin ' + slot}
                      onClick={() => removePin(index)}
                    >
                      <X />
                    </button>
                  )}
                </div>
                {!row ? (
                  <p>Pilih titik di peta.</p>
                ) : (
                  <>
                    <div className="index-score">
                      <strong>{row.score == null ? '–' : row.score + '/100'}</strong>
                      {!combined && gate && <span>{metersText(gate.meters)}</span>}
                    </div>
                    {combined && !loadingRoads && <ArterialChip meters={row.arterialMeters} />}
                  </>
                )}
              </div>
            )
          })}
        </div>
      )}
      {!combined &&
        rows.length <= 2 &&
        rows.map((row) => (
          <div className="gate-group" key={row.index}>
            {comparing && <b>{row.label}</b>}
            <GateList row={row} gates={nearest[row.index]} />
          </div>
        ))}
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
                {p.transit}% / <span className="toll-weight">{p.toll}%</span>
              </span>
            </button>
          ))}
          <button aria-expanded={manual} onClick={() => setManual(!manual)}>
            Atur perbandingan <span>{manual ? '−' : '+'}</span>
          </button>
          {manual && <p>Geser untuk atur porsi transportasi umum vs akses tol.</p>}
          {(manual || !presets.some((p) => p.transit === percent)) && (
            <p className="weight-labels">
              <span className="toll-weight">Tol {w.toll}%</span>
              <span>Transit {w.transit}%</span>
            </p>
          )}
          {manual && (
            <input
              type="range"
              min="0"
              max="100"
              aria-label="Bobot Transit"
              aria-valuetext={w.transit === 50 ? 'Seimbang, Transit 50%, Tol 50%' : `Transit ${w.transit}%, Tol ${w.toll}%`}
              data-priority={w.transit === 50 ? 'balanced' : w.transit > 50 ? 'transit' : 'toll'}
              style={{ '--transit': w.transit / 100 } as CSSProperties}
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
