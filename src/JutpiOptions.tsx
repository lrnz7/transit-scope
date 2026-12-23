import { useRef, useState } from 'react'
import { lineTitle, planModes, type PlanFilters, type PlanState } from './lib/planned'
import { stopNames, tierLabel } from './lib/proposalDetails'

function Explorer({
  state,
  dismiss,
}: {
  state: Extract<PlanState, { status: 'ready' }>
  dismiss: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const results = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(0)
  const [limit, setLimit] = useState(90)
  const matches = !open
    ? []
    : state.items.filter(({ properties: p }) =>
        [lineTitle(p.line), stopNames(p), p.key, tierLabel(p)]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      )
  const items = matches.slice(0, limit)
  const active = Math.min(index, items.length - 1)
  function move(next: number) {
    if (!items.length) return
    const i = (next + items.length) % items.length
    setIndex(i)
    results.current?.querySelectorAll('button')[i]?.focus()
  }
  return (
    <>
      <button
        className="explore-plan"
        aria-haspopup="dialog"
        onClick={() => {
          setIndex(0)
          setOpen(true)
          setLimit(90)
          setQuery('')
          dialog.current?.showModal()
          dialog.current?.querySelector('input')?.focus()
          results.current?.scrollTo(0, 0)
        }}
      >
        Jelajahi jaringan 2045 ({state.visibleCount})
      </button>
      <dialog
        className="plan-explorer"
        aria-labelledby="explorer-title"
        ref={dialog}
        onClose={() => setOpen(false)}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            const search = e.target instanceof HTMLInputElement
            move(e.key === 'ArrowDown' ? (search ? 0 : active + 1) : search ? -1 : active - 1)
          }
        }}
      >
        <div className="row">
          <h2 id="explorer-title">Jaringan 2045</h2>
          <button aria-label="Tutup penjelajah" onClick={() => dialog.current?.close()}>
            ×
          </button>
        </div>
        <label>
          Cari stasiun atau jalur
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setLimit(90)
              setIndex(0)
              results.current?.scrollTo(0, 0)
            }}
          />
        </label>
        <p role="status">
          {items.length
            ? matches.length + ' hasil · Gunakan ↑ ↓ untuk memilih'
            : 'Tidak ada hasil dalam filter ini.'}
        </p>
        {open && <div ref={results} className="plan-results">
          {items.map(({ properties: p }, i) => (
            <button
              key={p.key}
              tabIndex={i === active ? 0 : -1}
              onFocus={() => setIndex(i)}
              onClick={() => {
                dialog.current?.close()
                dismiss()
                state.open(p.key)
              }}
            >
              <strong>{stopNames(p)}</strong>
              <span>
                {lineTitle(p.line)} · {tierLabel(p)}
              </span>
            </button>
          ))}
          {items.length < matches.length && (
            <button onClick={() => {
              setLimit(limit + 90)
              requestAnimationFrame(() => results.current?.querySelectorAll('button')[limit]?.focus())
            }}>Tampilkan lebih banyak</button>
          )}
        </div>}
      </dialog>
    </>
  )
}

function revealOptions(options: HTMLDivElement | null) {
  const scroll = options?.closest('.layer-scroll')
  const master = options?.previousElementSibling
  if (scroll && master) {
    scroll.scrollTop += master.getBoundingClientRect().top - scroll.getBoundingClientRect().top
  }
}

export default function JutpiOptions({
  planned,
  setPlanned,
  state,
  dismiss,
  retry,
}: {
  planned: PlanFilters
  setPlanned: (value: PlanFilters) => void
  state: PlanState
  dismiss: () => void
  retry: () => void
}) {
  return (
    <div className="jutpi-options" role="group" aria-label="Jaringan Rel 2045" ref={revealOptions}>
      {state.status === 'error' && (
        <button onClick={retry}>Jaringan 2045 gagal dimuat · Coba lagi</button>
      )}
      {state.status === 'ready' && state.visibleCount > 0 && (
        <Explorer state={state} dismiss={dismiss} />
      )}
      <div className="jutpi-modes" role="group" aria-label="Moda dan legenda 2045">
        {planModes.map(({ id, label, dash, weight }) => (
          <button
            key={id}
            role="switch"
            aria-checked={planned.modes[id]}
            onClick={() =>
              setPlanned({
                ...planned,
                modes: { ...planned.modes, [id]: !planned.modes[id] },
              })
            }
          >
            <span>
              {label}
              <svg width="62" height="8" aria-hidden="true">
                <path
                  d="M0 4H62"
                  stroke="currentColor"
                  strokeWidth={weight}
                  strokeDasharray={dash}
                />
              </svg>
            </span>
            <span className="switch" aria-hidden>
              <i />
            </span>
          </button>
        ))}
      </div>
      {(
        [
          ['tier1', 'Tier 1 · Sambungan dan stasiun sisipan'],
          ['tier2', 'Tier 2 · Jalur baru dan penghubung'],
          ['tier3', 'Tier 3 · Jalur tumpang tindih dan jangka panjang'],
          ['partial', 'Tampilkan data yang perlu diperiksa'],
        ] as const
      ).map(([key, label]) => (
        <button
          key={key}
          role="switch"
          aria-checked={planned[key]}
          className="planned-toggle"
          onClick={() => setPlanned({ ...planned, [key]: !planned[key] })}
        >
          {label}
          <span className="switch" aria-hidden>
            <i />
          </span>
        </button>
      ))}
    </div>
  )
}
