import { planModes, type PlanFilters } from './lib/planned'

function revealOptions(options: HTMLDivElement | null) {
  const scroll = options?.closest('.layer-scroll')
  const master = options?.previousElementSibling
  if (scroll && master) {
    scroll.scrollTop += master.getBoundingClientRect().top - scroll.getBoundingClientRect().top
  }
}

export default function JutpiOptions({ planned, setPlanned, planError }: {
  planned: PlanFilters
  setPlanned: (value: PlanFilters) => void
  planError: boolean
}) {
  return (
    <div className="jutpi-options" role="group" aria-label="Jaringan Rel 2045" ref={revealOptions}>
      {planError && <small role="alert">Data gagal dimuat. Matikan dan nyalakan kembali layer.</small>}
      <div className="jutpi-modes" role="group" aria-label="Moda dan legenda 2045">
        {planModes.map(({ id, label, dash, weight }) => (
          <button key={id} role="switch" aria-checked={planned.modes[id]}
            onClick={() => setPlanned({
              ...planned, modes: { ...planned.modes, [id]: !planned.modes[id] },
            })}>
            <span>
              {label}
              <svg width="62" height="8" aria-hidden="true">
                <path d="M0 4H62" stroke="currentColor" strokeWidth={weight} strokeDasharray={dash} />
              </svg>
            </span>
            <span className="switch" aria-hidden><i /></span>
          </button>
        ))}
      </div>
      {([
        ['tier1', 'Tier 1 · Sambungan & Infill'],
        ['tier2', 'Tier 2 · Jalur Baru / Tutup Gap'],
        ['tier3', 'Tier 3 · Overlap / Jangka Panjang'],
        ['partial', 'Tampilkan data Cek / Parsial'],
      ] as const).map(([key, label]) => (
        <button key={key} role="switch" aria-checked={planned[key]} className="planned-toggle"
          onClick={() => setPlanned({ ...planned, [key]: !planned[key] })}>
          {label}
          <span className="switch" aria-hidden><i /></span>
        </button>
      ))}
    </div>
  )
}
