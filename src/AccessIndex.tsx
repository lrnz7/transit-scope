import { ArrowUpRight, X } from '@phosphor-icons/react'
import { classifyCoverage } from './lib/coverage'
import { directions } from './lib/directions'
import { supportsPopover } from './lib/popover'
import { useRef, useState, type CSSProperties } from 'react'
import { presets, slots, weights, type Alternative, type NearestGates } from './lib/saw'
import { GateList } from './Ranking'
import type { GateGroup } from './lib/gateDisplay'
import { PeekRegion, PinHeader, PinLocation, RegionRetry } from './PinLocation'
import { metersText, arterialLabel } from './lib/distance'
import { rating } from './lib/scoring'

export type IndexTab = 'Transit' | 'Tol' | 'Gabungan'

type Props = {
  expandSheet: () => void
  percent: number
  setPercent: (percent: number) => void
  tab: 'Tol' | 'Gabungan'
  nearest: NearestGates
  gateGroups: GateGroup[][]
  loadingRoads: boolean
  gatesReady: boolean
  rows: Alternative[]
  comparing: boolean
  active: number
  removePin: (slot: number) => void
  choose: (slot: number) => void
  enableRail?: () => void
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
      <span className="weight-order">Kereta / Tol</span>
      <div id="priority-help" popover={native ? 'auto' : undefined} hidden={!native && !open}>
        <b>Cara menghitung skor</b>
        <p>Jarak ke jalan utama bisa mengurangi skor gabungan.</p>
        <p>
          <b>Fokus kereta</b> memberi bobot 70% pada kereta. <b>Seimbang</b> memberi
          masing-masing 50%. <b>Fokus mobil</b> memberi bobot 70% pada tol.
        </p>
        <button popoverTarget={native ? 'priority-help' : undefined}
          popoverTargetAction={native ? 'hide' : undefined} onClick={native ? undefined : close}>
          Tutup
        </button>
      </div>
    </div>
  )
}

function Components({ row }: { row: Alternative }) {
  return (
    <dl className="component-scores">
      <div><dt>Kereta</dt><dd>{row.transit ?? '–'}</dd></div>
      <div><dt>Tol</dt><dd>{row.toll ?? '–'}</dd></div>
    </dl>
  )
}

function Distances({ row, gate, loading }: {
  row: Alternative
  gate?: NearestGates[number][number]
  loading: boolean
}) {
  return (
    <div className="access-distances">
      {!loading && <span className="arterial">
        {row.arterialMeters == null ? 'Data jalan belum tersedia' : arterialLabel(row.point, row.arterialMeters)}
      </span>}
      {gate && <span>Akses tol {metersText(gate.meters)}
        {classifyCoverage(row.point) === 'distant_land' && ' garis lurus'}</span>}
    </div>
  )
}

export function AccessIndex({
  expandSheet,
  percent,
  setPercent,
  tab,
  nearest,
  gateGroups,
  loadingRoads,
  gatesReady,
  rows,
  comparing,
  active,
  choose,
  removePin,
  enableRail,
  focus,
  toggleFocus,
}: Props) {
  const [manual, setManual] = useState(false)
  const profiles = useRef<HTMLDivElement>(null)
  function openProfiles() {
    expandSheet()
    requestAnimationFrame(() => {
      const group = profiles.current
      if (!group) return
      const target = group.querySelector<HTMLButtonElement>('button[aria-pressed="true"]') ?? group.querySelector('button')
      target?.focus({ preventScroll: true })
      group.scrollIntoView({ block: 'nearest' })
    })
  }
  const w = weights(percent)
  const combined = tab === 'Gabungan'
  const activeRow = rows.find(row => row.index === active)
  const current = activeRow ?? rows[0]
  const closestGate = current && nearest[current.index]?.[0]
  const ranked = rows.length > 2 && activeRow
  const preset = presets.find(p => p.transit === w.transit)
  const slotWidth = 100 / presets.length
  const slotIndex = preset ? presets.indexOf(preset) : 0
  const clip = `inset(0 ${(presets.length - 1 - slotIndex) * slotWidth}% 0 ${slotIndex * slotWidth}% round 999px)`
  const labels = presets.map(p => (
    <span className="pill-label" key={p.name}>
      {p.name}
      <span>{p.transit}/{p.toll}</span>
    </span>
  ))
  const profile = combined && (
    <span className="active-profile">
      {preset?.name ?? 'Custom'} {w.transit}/{w.toll}
    </span>
  )
  return (
    <section
      className="access-index"
      aria-label={combined ? 'Skor kereta dan tol' : 'Akses masuk tol'}
    >
      {combined && enableRail && (
        <div className="tj-error" role="status">
          <span>Semua jenis kereta nonaktif.</span>
          <button onClick={enableRail}>Aktifkan kereta</button>
        </div>
      )}
      {comparing && profile}
      {combined && ranked && (
        <>
          <Components row={ranked} />
          <Distances row={ranked} gate={nearest[active]?.[0]} loading={loadingRoads} />
        </>
      )}
      {rows.length <= 2 && (
        <div className="index-pins" aria-live="polite">
          {Array.from({ length: comparing ? 2 : 1 }, (_, index) => {
            const row = rows.find((item) => item.index === index)
            const gate = nearest[index]?.[0]
            const slot = slots[index]
            return (
              <div key={slot} data-slot={slot}>
                {comparing ? (
                  <div className="row access-pin">
                    <button aria-pressed={active === index} onClick={() => choose(index)}>
                      {row?.label ?? 'Pin ' + slot}
                    </button>
                    {row && <button className="remove-pin" aria-label={'Hapus Pin ' + slot}
                      onClick={() => removePin(index)}><X /></button>}
                  </div>
                ) : (
                  <PinHeader access index={index} point={row?.point} remove={() => removePin(index)}>
                    {profile && <button className="profile-link" onClick={openProfiles}>{profile}</button>}
                  </PinHeader>
                )}
                {!row ? (
                  <p>Pilih titik di peta.</p>
                ) : (
                  <>
                    {comparing && <PinLocation point={row.point} index={index} paired />}
                    <div className={combined ? 'score-line' : undefined}>
                      <div className="index-score">
                        <strong>{row.score == null ? '–' : row.score + '/100'}</strong>
                        {combined && row.score !== null && <span>{rating(row.score)}</span>}
                        {!combined && gate && <span>{metersText(gate.meters)} garis lurus</span>}
                      </div>
                      {combined && <Components row={row} />}
                    </div>
                    {combined && <Distances row={row} gate={gate} loading={loadingRoads} />}
                    {!comparing && <PeekRegion />}
                  </>
                )}
              </div>
            )
          })}
        </div>
      )}
      {comparing && rows.length <= 2 && <RegionRetry />}
      {!combined && gatesReady && (
        <p className="gate-note">Akses masuk tol dimulai dari jalan umum, bisa sebelum gardu pembayaran.</p>
      )}
      {!combined &&
        rows.length <= 2 &&
        rows.map((row) => (
          <div className="gate-group" key={row.index}>
            {comparing && <b>{row.label}</b>}
            <GateList row={row} groups={gateGroups[row.index]} />
          </div>
        ))}
      {combined ? (
        <>
          {closestGate && (
            <a className="directions" target="_blank" rel="noopener noreferrer"
              title={'Ke ' + closestGate.name}
              href={directions(current.point, closestGate.coordinates, 'driving')}>
              Rute berkendara <ArrowUpRight aria-hidden />
            </a>
          )}
          <PriorityHelp />
          <div ref={profiles} className="profiles pill-switch" role="group" aria-label="Profil penilaian">
            <div className="pill-inner">
              {presets.map((p, i) => (
                <button key={p.name} aria-pressed={preset === p} onClick={() => setPercent(p.transit)}>
                  {labels[i]}
                </button>
              ))}
              {preset && (
                <>
                  <span className="pill-thumb" aria-hidden style={{ width: slotWidth + '%', transform: `translateX(${slotIndex * 100}%)` }} />
                  <div className="pill-overlay" aria-hidden style={{ clipPath: clip, WebkitClipPath: clip }}>{labels}</div>
                </>
              )}
            </div>
          </div>
          <button aria-expanded={manual} onClick={() => setManual(!manual)}>
            Atur bobot sendiri <span aria-hidden>{manual ? '−' : '+'}</span>
          </button>
          {!manual && !preset && <p>Kereta {w.transit}% · Tol {w.toll}%</p>}
          {manual && <p id="weight-help">Geser batas ke kanan untuk bobot kereta, ke kiri untuk tol.</p>}
          {manual && (
            <p className="weight-labels">
              <span>Kereta {w.transit}%</span>
              <span className="toll-weight">Tol {w.toll}%</span>
            </p>
          )}
          {manual && (
            <input
              type="range"
              min="0"
              max="100"
              aria-label="Bobot kereta"
              aria-describedby="weight-help"
              aria-valuetext={w.transit === 50 ? 'Seimbang, Kereta 50%, Tol 50%' : `Kereta ${w.transit}%, Tol ${w.toll}%`}
              style={{ '--rail-share': w.transit + '%' } as CSSProperties}
              value={w.transit}
              onChange={(e) => setPercent(e.target.valueAsNumber)}
            />
          )}
        </>
      ) : (
        gatesReady && (
          <button aria-pressed={focus} onClick={toggleFocus}>
            {focus ? 'Pulihkan lapisan peta' : 'Fokus akses masuk tol'}
          </button>
        )
      )}
    </section>
  )
}
