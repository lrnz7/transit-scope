import { classifyCoverage, firstRejection, rejectionMessage } from './lib/coverage'
import { metersText } from './lib/distance'
import { gateDisplay } from './lib/gateDisplay'
import { memoPoints } from './lib/spatial'
import { overlayOpen } from './lib/popover'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Analytics } from '@vercel/analytics/react'
import {
  ArrowsLeftRight,
  BookmarkSimple,
  BookmarksSimple,
  Bus,
  CaretDown,
  CaretRight,
  CaretUp,
  CursorClick,
  Info,
  MagnifyingGlass,
  MapPin,
  Stack,
  Trash,
  Train,
  X,
} from '@phosphor-icons/react'
import type { Position } from 'geojson'
import { MapView, type MapNavigation } from './MapView'
import { AdminControl, useAdminLayer } from './AdminControl'
import type { AdminRegion } from './lib/adminBoundaries'
import { PeekRegion, PinHeader, PinLocations } from './PinLocation'
import { basemaps, defaultBase, type Base } from './lib/basemap'
import { searchAddress, type Address } from './lib/geocoding'
import { readAddresses, type Book, type AddressAction } from './lib/savedAddresses'
import { AddressDialog } from './AddressDialog'
import { changePlan, type PlanFilters, type PlanState } from './lib/planned'
import JutpiOptions from './JutpiOptions'
import { WalkingReport, WalkingWarning } from './WalkingReport'
import { ScoreGauge } from './ScoreGauge'
import { ScoreBreakdown } from './ScoreBreakdown'
import { TjMethod, TjReport, useTjData, useTjZones } from './TjReport'
import type { WalkingIndex } from './lib/isochrones'
import { loadNetwork, stationRoutes, type Network, type Station } from './lib/network'
import { colorFor } from './lib/railColors'
import {
  analyze,
  arterialLines,
  nearestArterial,
  metersPerMinute,
  type Report,
} from './lib/scoring'
import { busCategories, routeDetails, useBusFeeds, type BusStop } from './BusLayer'
import { searchRoutes, type BusCategory, type RouteEntry } from './lib/routeSearch'
import { fadeDuration, reduceMotion } from './lib/routeMotion'
import { RouteBadge } from './RouteBadge'
import { RouteCard, routeStatus, routeIndex } from './RouteCard'
import { ModeIcon } from './ModeIcon'
import { useInstallPrompt } from './InstallPrompt'
import { hasAction } from './lib/installPrompt'
import { Favorites } from './Favorites'
import { AccessIndex, type IndexTab } from './AccessIndex'
import { nearestGates, saw, slots, type Alternative } from './lib/saw'
import { Ranking, Calculation } from './Ranking'
import { activeStyles, futureLabels, futureSource, futureStyles, useRoadData } from './Roads'
import { Comparison } from './Comparison'
import { SharePanel } from './SharePanel'
import { cleanLabel, decodeShareUrl, labelLimit } from './lib/compare/shareUrl'
import { SheetHandle, type SheetState } from './SheetHandle'
import { IndexTabs } from './IndexTabs'
import { PillSwitch } from './PillSwitch'
import type { Favorite } from './lib/storage'
import '@fontsource-variable/dm-sans'
import 'leaflet/dist/leaflet.css'
import './styles.css'
import './analysis.css'

const favoriteNote = 'Favorit tersimpan di perangkat ini selama data situs tidak dihapus.'

type Inspect = (s: Station) => void

function Search({
  chooseRoute,
  admin,
  highlight,
  network,
  inspect,
  locate,
  active,
  current,
  pick,
  manage,
}: {
  chooseRoute: (route: RouteEntry) => void
  admin: ReturnType<typeof useAdminLayer>
  highlight: (region: AdminRegion) => void
  network: Network
  inspect: Inspect
  locate: (point: Position, offerSave: boolean) => void
  active: number
  current?: { slot: number; point: Position }
  pick: () => void
  manage: (action: AddressAction) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const pending = useRef<AbortController | null>(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [book, setBook] = useState<Book>({ items: [] })
  const [addresses, setAddresses] = useState<Address[]>([])
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'empty'>('idle')
  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(/^kabupaten /, 'kab')
      .replace(/[ .]/g, '')
  const term = normalize(query.trim())
  const routes = open ? searchRoutes(routeIndex, query) : []
  const [narrow, setNarrow] = useState(innerWidth < 760)
  useEffect(() => {
    const media = matchMedia('(width < 760px)')
    const update = () => setNarrow(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  function pickRoute(route: RouteEntry) {
    finish()
    chooseRoute(route)
  }
  const findRegion = open && term.length >= 3
  const { setSearching } = admin
  useEffect(() => {
    if (!findRegion) return
    const timer = setTimeout(() => setSearching(true), 250)
    return () => {
      clearTimeout(timer)
      setSearching(false)
    }
  }, [findRegion, term, setSearching])
  const districts = findRegion ? admin.choices?.filter(region => normalize(region.label).includes(term)) : []
  const saved = book.items.filter(item => normalize(item.name).includes(term))
  const results = !term ? [] : network.stations.filter(({ properties: p }) => {
    const initials = p.name
      .split(' ')
      .map((word) => word[0])
      .join('')
      .toLowerCase()
    return (
      normalize(p.name).includes(term) ||
      normalize(p.city).includes(term) ||
      (term.length >= 3 && initials === term)
    )
  })
  function edit(value: string) {
    list.current?.scrollTo(0, 0)
    pending.current?.abort()
    setQuery(value)
    setAddresses([])
    setStatus('idle')
  }
  function finish() {
    edit('')
    setOpen(false)
    input.current?.blur()
  }
  async function submit() {
    setOpen(true)
    list.current?.scrollTo(0, 0)
    if (!online || !query.trim() || status === 'loading') return
    pending.current?.abort()
    const request = new AbortController()
    pending.current = request
    setStatus('loading')
    setAddresses([])
    const timer = window.setTimeout(() => {
      if (request.signal.aborted) return
      request.abort()
      setStatus('error')
    }, 10000)
    try {
      const found = await searchAddress(query, request.signal)
      if (request.signal.aborted) return
      setAddresses(found)
      setStatus(found.length ? 'idle' : 'empty')
    } catch {
      if (!request.signal.aborted) setStatus('error')
    } finally {
      clearTimeout(timer)
    }
  }
  useEffect(() => {
    function refreshBook() { void readAddresses().then(setBook) }
    refreshBook()
    function connection() {
      setOnline(navigator.onLine)
      if (!navigator.onLine) {
        pending.current?.abort()
        setStatus('idle')
      }
    }
    function shortcut(e: KeyboardEvent) {
      if (
        e.key === '/' &&
        !document.querySelector('dialog[open]') &&
        !(e.target instanceof HTMLInputElement)
      ) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener('keydown', shortcut)
    window.addEventListener('focus', refreshBook)
    window.addEventListener('online', connection)
    window.addEventListener('offline', connection)
    return () => {
      pending.current?.abort()
      window.removeEventListener('online', connection)
      window.removeEventListener('offline', connection)
      window.removeEventListener('keydown', shortcut)
      window.removeEventListener('focus', refreshBook)
    }
  }, [])
  return (
    <div
      className="search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation()
          input.current?.focus()
          setOpen(false)
        }
      }}
    >
      <label htmlFor="search" className="flex items-center gap-2.5">
        <MagnifyingGlass size={20} weight="bold" aria-hidden />
        <span className="sr-only">Cari alamat, stasiun, kota, atau rute TJ</span>
        <input
          id="search"
          placeholder={narrow ? 'Cari tempat atau rute TJ...' : 'Cari alamat, stasiun, atau rute TJ (mis. 7C, 1)'}
          aria-controls={open ? 'search-results' : undefined}
          autoComplete="off"
          ref={input}
          maxLength={200}
          value={query}
          onChange={(e) => {
            admin.setHighlight(null)
            edit(e.target.value)
            setOpen(true)
          }}
          onFocus={() => {
            void readAddresses().then(setBook)
            setOpen(true)
          }}
          onClick={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
            e.preventDefault()
            if (routes[0]?.code === query.trim().toUpperCase()) return pickRoute(routes[0])
            void submit()
          }}
        />
        <kbd>/</kbd>
      </label>
      {open && (
        <div id="search-results" className="results surface" onMouseDown={(e) => e.preventDefault()}>
          <div className="result-list" ref={list}>
            {!!routes.length && <section className="route-results" aria-label="Rute TransJakarta">
              <h2>Rute TransJakarta</h2>
              <div className={query.trim() ? 'route-matches' : 'route-examples'}>
                {routes.map(route => (
                  <button key={route.code} onClick={() => pickRoute(route)}>
                    <RouteBadge code={route.code} color={route.color} />
                    {!!query.trim() && <span>
                      <strong>{route.name}</strong>
                      <small>{routeStatus(route)}</small>
                    </span>}
                  </button>
                ))}
              </div>
            </section>}
            {!query.trim() && <>
              <button className="address-action" onClick={() => { finish(); pick() }}>
                <MapPin aria-hidden size={20} />
                <strong>Pilih alamat di peta</strong>
              </button>
              {current && !book.readOnly && (
                <button className="address-action" onClick={() => {
                  finish()
                  manage({ type: 'save', address: { name: '', point: current.point } })
                }}>
                  <BookmarkSimple aria-hidden size={20} />
                  <strong>Simpan alamat Pin {slots[current.slot]}</strong>
                </button>
              )}
              <h2>Alamat tersimpan</h2>
              {book.warning && <p role="alert">{book.warning}</p>}
              {!book.warning && !saved.length && <p>Belum ada alamat pribadi. Cari alamat atau pilih titik di peta, lalu simpan dengan nama sendiri.</p>}
            </>}
            <div role="status">
              {!query.trim() ? '' : !online
                ? 'Offline. Alamat tersimpan dan stasiun tetap tersedia.'
                : status === 'loading'
                  ? 'Mencari alamat…'
                  : status === 'error'
                    ? 'Alamat gagal dimuat. Coba lagi nanti.'
                    : status === 'empty'
                      ? 'Alamat tidak ditemukan. Tambahkan nama kota.'
                      : !routes.length && !results.length && !addresses.length && !saved.length && districts?.length === 0
                        ? 'Belum ada stasiun yang cocok. Cari sebagai alamat?'
                        : ''}
            </div>
            {findRegion && !districts && (admin.lookupFailed
              ? <button onClick={admin.retry}>Wilayah belum termuat. Coba lagi</button>
              : <p role="status">Memuat wilayah…</p>)}
            {!!districts?.length && <>
              <h2>Wilayah</h2>
              {districts.map(region => (
                <button key={region.osm_id} className="region-result" onClick={() => {
                  finish()
                  highlight(region)
                }}>
                  <strong>{region.label}</strong>
                  <small>{region.province} · Sorot di peta</small>
                </button>
              ))}
            </>}
            {!addresses.length && saved.map(item => (
              <div className="saved-address" key={item.name}>
                <button onClick={() => { locate(item.point, false); finish() }}>
                  <strong>{item.name}</strong>
                  <small>{query.trim() && 'Alamat tersimpan · '}Gunakan untuk Pin {slots[active]}</small>
                </button>
                <button aria-label={'Hapus alamat ' + item.name} onClick={() => {
                  finish()
                  manage({ type: 'delete', address: item })
                }}>
                  <Trash aria-hidden size={18} />
                </button>
              </div>
            ))}
            {addresses.map(({ name, point }, i) => (
              <button
                key={i}
                onClick={() => {
                  locate(point, true)
                  finish()
                }}
              >
                <strong>{name}</strong>
                <small>Taruh pin di sini · © OpenStreetMap</small>
              </button>
            ))}
            {results.map((s) => (
              <button
                key={s.properties.id}
                onClick={() => {
                  inspect(s)
                  finish()
                }}
              >
                <strong>{s.properties.name}</strong>
                <small>
                  {s.properties.city} · {s.properties.modes.join(', ')}
                </small>
              </button>
            ))}
          </div>
          {query.trim() && (
            <button className="address-search" onClick={submit} disabled={!online || status === 'loading'}>
              <strong>Cari alamat "{query.trim()}" di peta</strong>
            </button>
          )}
        </div>
      )}
    </div>
  )
}

const roadLabels = {
  roads: 'Jalan utama',
  gates: 'Akses masuk tol',
  corridors: 'Jalur tol aktif',
}
type RoadKey = keyof typeof roadLabels

function ActiveTollSample({ detailed, tollOnly }: { detailed: boolean; tollOnly: boolean }) {
  const styles = activeStyles(detailed, tollOnly)
  return (
    <svg width="28" height="12" strokeLinecap="round" aria-hidden>
      {Object.entries(styles).map(([key, line]) => line && (
        <line key={key} x1="4" x2="24" y1="6" y2="6" stroke={line.color} strokeWidth={line.weight} />
      ))}
    </svg>
  )
}

function FutureTollSamples() {
  return (
    <span className="future-lines">
      {(['construction', 'proposed'] as const).map(status => {
        const { color, weight, dashArray } = futureStyles[status]
        return (
          <span key={status}>
            <svg width="28" height="12" aria-hidden>
              <line x1="0" x2="28" y1="6" y2="6" stroke={color} strokeWidth={weight}
                strokeDasharray={dashArray} />
            </svg>
            {futureLabels[status]}
          </span>
        )
      })}
    </span>
  )
}

const noModes: string[] = []
const noGates: ReturnType<typeof nearestGates>[] = []

const loadingPlan: PlanState = { status: 'loading', visibleCount: 0 }
const availableBus = busCategories.map(c => c.key).filter(key => import.meta.env.BUS_CATEGORIES.includes(key))

function LayerHeading({ name, count, total, change }: {
  name: string; count: number; total: number; change: (only: boolean) => void
}) {
  return (
    <div className="layer-heading">
      <h3>{name}</h3>
      {count > 0 && count < total && <span>{count}/{total}</span>}
      <button disabled={!total} aria-label={'Hanya ini, ' + name} onClick={() => change(true)}>Hanya ini</button>
      <button disabled={!total} role="switch" aria-label={name} aria-checked={count > 0}
        onClick={() => change(false)}>
        <span className="switch" aria-hidden><i /></span>
      </button>
    </div>
  )
}

function Filters({
  admin,
  toggleAdmin,
  detailed,
  tollOnly,
  tj,
  showStops,
  toggleStops,
  railLabels,
  toggleRailLabels,
  visibility,
  unavailable,
  retryCorridors,
  future,
  showFuture,
  toggleFuture,
  toggleRoad,
  roadsOnly,
  network,
  modes,
  toggle,
  planned,
  setPlanned,
  planState,
  retryPlan,
  hotspot,
  toggleHotspot,
  bus,
  toggleBus,
  changeRail,
  changeBus,
  base,
  setBase,
}: {
  admin: ReturnType<typeof useAdminLayer>
  toggleAdmin: () => void
  detailed: boolean
  tollOnly: boolean
  tj: boolean
  showStops: boolean
  toggleStops: () => void
  railLabels: boolean
  toggleRailLabels: () => void
  visibility: Record<RoadKey, boolean>
  unavailable: Record<RoadKey, boolean>
  retryCorridors?: () => void
  future: ReturnType<typeof useRoadData<'toll-roads-planned'>>
  showFuture: boolean
  toggleFuture: () => void
  toggleRoad: (key: RoadKey) => void
  roadsOnly: () => void
  network: Network
  modes: string[]
  toggle: (mode: string) => void
  planned: PlanFilters | null
  setPlanned: (value: PlanFilters | null) => void
  planState: PlanState
  retryPlan: () => void
  hotspot: boolean
  toggleHotspot: () => void
  bus: BusCategory[]
  toggleBus: (key: BusCategory) => void
  changeRail: (only: boolean) => void
  changeBus: (only: boolean) => void
  base: Base
  setBase: (base: Base) => void
}) {
  const [open, setOpen] = useState(innerWidth >= 970)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const wide = matchMedia('(min-width: 970px)')
    const resize = () => setOpen(wide.matches)
    const closeOutside = (event: Event) => {
      if (open && !wide.matches && !button.current?.parentElement?.contains(event.target as Node))
        setOpen(false)
    }
    wide.addEventListener('change', resize)
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    return () => {
      wide.removeEventListener('change', resize)
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
    }
  }, [open])
  return (
    <section
      className="layers surface"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          setOpen(false)
          button.current?.focus()
        }
      }}
    >
      <button
        ref={button}
        aria-label="Lapisan peta"
        aria-expanded={open}
        className={'layer-title' + (planned ? ' jutpi-active' : '')}
        onClick={() => setOpen(!open)}
      >
        <Stack size={21} weight="bold" />
        <span>Lapisan peta</span>
        {open ? <CaretUp /> : <CaretDown />}
      </button>
      {open && (
        <div className="layer-list">
          <PillSwitch
            className="base-picker"
            label="Peta dasar"
            value={base === 'osm'}
            onChange={osm => setBase(osm ? 'osm' : 'carto')}
            options={[
              {
                label: basemaps.carto.label,
                disabled: !basemaps.carto.url,
                title: !basemaps.carto.url ? 'Peta sederhana belum tersedia' : undefined,
              },
              { label: basemaps.osm.label },
            ]}
          />
          <div className="layer-scroll">
            <AdminControl admin={admin} toggle={toggleAdmin} />
            <LayerHeading name="Kereta" count={modes.length} total={network.modes.length || (tj ? 1 : 0)} change={changeRail} />
            {network.modes.map((mode) => {
              const on = modes.includes(mode)
              const colors = new Set(
                network.lines
                  .filter((l) => l.properties.mode === mode)
                  .map((l) => colorFor(l.properties)),
              )
              return (
                <button role="switch" aria-checked={on} key={mode} onClick={() => toggle(mode)}>
                  <span className="swatch" aria-hidden>
                    {[...colors].map((c) => (
                      <i key={c} style={{ background: c }} />
                    ))}
                  </span>
                  {mode}
                  <span className="switch" aria-hidden>
                    <i />
                  </span>
                </button>
              )
            })}
            <LayerHeading name="TransJakarta" count={bus.length} total={availableBus.length} change={changeBus} />
            {busCategories.map(({ key, label, color }) => (
              <div key={key}>
                <button
                  role="switch"
                  aria-checked={bus.includes(key)}
                  disabled={!availableBus.includes(key)}
                  onClick={() => toggleBus(key)}
                >
                  <ModeIcon line={{ id: 'bus', mode: 'bus', color }} />
                  {label}
                  <span className="switch" aria-hidden>
                    <i />
                  </span>
                </button>
              </div>
            ))}
            {availableBus.length < busCategories.length && (
              <p className="bus-note">Data rute yang redup belum tersedia.</p>
            )}
            <h3>Tampilan Transit</h3>
            <button role="switch" disabled={!modes.length} aria-checked={railLabels} onClick={toggleRailLabels}>
              Label stasiun dan jalur
              <span className="switch" aria-hidden><i /></span>
            </button>
            <button role="switch" disabled={!modes.length} aria-checked={hotspot} onClick={toggleHotspot}>
              <span className="hotspot-sample" aria-hidden />
              Area dekat stasiun
              <span className="switch" aria-hidden><i /></span>
            </button>
            {!modes.length ? <p className="bus-note">Tersembunyi saat Kereta nonaktif</p>
              : hotspot && <p>Area ini mencakup semua jenis kereta. Skor pin mengikuti pilihanmu.</p>}
            {tj && <>
              <button role="switch" aria-checked={showStops} onClick={toggleStops}>
                Titik halte skor TJ
                <span className="switch" aria-hidden><i /></span>
              </button>
              {showStops && (
                <div className="tj-legend">
                  <span>Halte koridor utama · 1,00</span>
                  <span>Halte lain · 0,60</span>
                  <span>Perlu diperiksa · 0,60</span>
                </div>
              )}
            </>}
            <div className="road-heading">
              <h3>Jalan & Tol</h3>
              <button onClick={roadsOnly} aria-label="Hanya ini, Jalan dan Tol">
                Hanya ini
              </button>
            </div>
            {(Object.keys(roadLabels) as RoadKey[]).map((key) => (
              <div key={key}>
                <button
                  role="switch"
                  aria-checked={visibility[key]}
                  onClick={() => toggleRoad(key)}
                >
                  {key === 'roads' && <span className="sample-roads" aria-hidden />}
                  {key === 'gates' && <span className="gate-symbol" data-detail={detailed} aria-hidden />}
                  {key === 'corridors' && <ActiveTollSample detailed={detailed} tollOnly={tollOnly} />}
                  {roadLabels[key]}
                  <span className="switch" aria-hidden>
                    <i />
                  </span>
                </button>
                {visibility[key] && unavailable[key] && (
                  <p role="status" className="bus-note">
                    Data {roadLabels[key].toLowerCase()} belum tersedia.
                    {key === 'corridors' && retryCorridors && <button onClick={retryCorridors}>Coba lagi</button>}
                  </p>
                )}
              </div>
            ))}
            <button
              className="planned-toggle"
              role="switch"
              aria-label="Konstruksi &amp; rencana tol"
              aria-describedby="future-note"
              aria-checked={showFuture}
              onClick={toggleFuture}
            >
              <FutureTollSamples />
              <span className="switch" aria-hidden><i /></span>
            </button>
            <p id="future-note">
              Ruas konstruksi dan rencana tol belum diverifikasi BPJT dan tidak memengaruhi skor. {futureSource}.
            </p>
            {showFuture && future.status === 'loading' && (
              <p className="bus-note" role="status">Memuat konstruksi dan rencana tol…</p>
            )}
            {showFuture && future.status === 'error' && (
              <p className="bus-note" role="alert">
                Data konstruksi dan rencana tol belum tersedia.
                {future.retry && <button onClick={future.retry}>Coba lagi</button>}
              </p>
            )}
            <h3>Rencana kereta</h3>
            <button
              className="planned-toggle"
              role="switch"
              aria-checked={!!planned}
              onClick={() => setPlanned(planned ? null : {
                tier1: true, tier2: false, tier3: false, partial: false,
                modes: { krl: true, mrt: true, lrt: true, local: true },
              })}
            >
              <span className="planned-sample" aria-hidden />
              Rencana jalur kereta 2045
              <span className="switch" aria-hidden><i /></span>
            </button>
            {planned && (
              <JutpiOptions planned={planned} setPlanned={setPlanned} state={planState}
                retry={retryPlan} dismiss={() => setOpen(false)} />
            )}
          </div>
        </div>
      )}
    </section>
  )
}

function Score({
  zones,
  report,
  inspect,
  network,
  modes,
}: {
  zones?: WalkingIndex | null
  report: Report
  inspect: Inspect
  network: Network
  modes: string[]
}) {
  const { score, rating, nearest } = report
  const distant = classifyCoverage(report.point) === 'distant_land'
  return (
    <>
      <section className="score">
        <ScoreGauge score={score} />
        <div>
          <h2>Skor Kedekatan Transit</h2>
          <strong>{rating}</strong>
        </div>
      </section>
      <WalkingWarning report={report} zones={zones} />
      {nearest[0] && (
        <div className="peek-access">
          <span>Garis lurus</span><b>{nearest[0].station.properties.name}</b>
          <span>{metersText(nearest[0].meters)}</span>
        </div>
      )}
      <PeekRegion />
      <ScoreBreakdown rows={[
        ['Jarak terdekat', report.proximity, 60],
        ['Keragaman moda', report.diversity, 25],
        ['Stasiun transit', report.bonus, 15],
      ]} />
      <section className="nearest">
        <h2>Stasiun terdekat · garis lurus</h2>
        {nearest.map(({ station, meters, minutes }) => {
          const p = station.properties
          const line = p.corridors
            .map((id) => network.lineById.get(id)!)
            .find((route) => modes.includes(route.mode))!
          return (
            <button key={p.id} onClick={() => inspect(station)}>
              <span className="rail-icon">
                <ModeIcon line={line} />
              </span>
              <span className="grow">
                <b>{p.name}</b>
                <small>{p.modes.join(', ')}</small>
              </span>
              <span className="text-right">
                <b>{metersText(meters)}</b>
              </span>
              <CaretRight aria-hidden size={15} />
              {!distant && <small className="walk-time">Sekitar {minutes} menit jika jalurnya langsung</small>}
            </button>
          )
        })}
      </section>
    </>
  )
}

function Inspector({
  station,
  network,
  inspect,
  close,
}: {
  station: Station
  network: Network
  inspect: Inspect
  close: () => void
}) {
  const p = station.properties
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [station])
  return (
    <section className="inspector">
      <div className="row">
        <h2 tabIndex={-1} ref={heading}>
          {p.name}
        </h2>
        <button onClick={close} aria-label="Tutup detail stasiun">
          <X />
        </button>
      </div>
      <p>
        {p.city}, {p.region}
      </p>
      <p className="pt-2 font-semibold">{p.is_hub ? 'Stasiun transit' : 'Stasiun nontransit'}</p>
      {stationRoutes(p).map(({ id, prev, next }) => {
        const line = network.lineById.get(id)!
        function neighbor(key: string | null) {
          if (!key) return <small>Akhir segmen</small>
          const stop = network.stationById.get(key)!
          return <button onClick={() => inspect(stop)}>{stop.properties.name}</button>
        }
        return (
          <div className="route" key={id}>
            <h3>
              <ModeIcon line={line} />
              {line.mode} · {line.name}
            </h3>
            <div>
              {neighbor(prev)}
              <span aria-label="Tetangga">↔</span>
              {neighbor(next)}
            </div>
          </div>
        )
      })}
    </section>
  )
}

function Method({ save, tj }: { save?: () => void; tj: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  return (
    <footer>
      {save && (
        <button className="save" onClick={save}>
          <BookmarkSimple aria-hidden size={18} />
          Simpan ke Favorit
        </button>
      )}
      <button onClick={() => ref.current?.showModal()}>
        <Info size={19} weight="bold" />
        Metodologi
      </button>
      <dialog
        ref={ref}
        aria-labelledby="method-title"
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close()
        }}
      >
        <article>
          <div className="row">
            <h2 id="method-title">Metodologi</h2>
            <button aria-label="Tutup metodologi" onClick={() => ref.current?.close()}>
              <X />
            </button>
          </div>
          {tj ? <TjMethod /> : <>
            <p>
              Skor dan daftar stasiun memakai jarak garis lurus dari pin. Waktu di daftar memakai
              kecepatan {metersPerMinute} m/menit dan dibulatkan ke atas.
            </p>
            <h3>Zona jalan kaki</h3>
            <p>
              Zona mengikuti jalan yang terhubung di peta hingga 400 m, 800 m, dan 1,2 km
              dari titik akses yang dipilih di dekat stasiun. Batasnya mencakup sekitar 28 m di sisi
              jalan. Zona ini memberi perkiraan akses dan tidak mengubah skor.
            </p>
            <h3>Skor Kedekatan Transit</h3>
            <p>
              Hanya moda aktif yang masuk hitungan. Lingkaran menunjukkan radius 400 m, 800 m, dan
              1,5 km.
            </p>
            <p>
              <b>Jarak terdekat.</b> Hingga 400 m mendapat 60 poin. Dari 401 sampai 800 m, poin turun
              dari 59 ke 45. Dari 801 m sampai 1,5 km, poin turun dari 44 ke 20. Setelah itu, poin
              turun dari 19 ke 0 pada 3 km. Penurunan di tiap rentang bersifat linear.
            </p>
            <p>
              <b>Keragaman moda.</b> Dalam 1,5 km, satu moda memberi 10 poin, dua moda 18 poin, dan
              tiga moda atau lebih 25 poin.
            </p>
            <p>
              <b>Transit.</b> Setidaknya satu stasiun transit dalam 1,5 km memberi 15 poin.
            </p>
            <p>Skor 85–100 berarti sangat baik, 70–84 baik, 45–69 cukup, dan di bawah 45 terbatas.</p>
            <p>
              Bandingkan 2–5 pin dengan filter dan bobot yang sama. Tabel mengurutkan skor indeks
              aktif dari tertinggi.
            </p>
            <h3>Akses masuk tol</h3>
            <p>
              Jarak garis lurus dihitung ke pangkal akses masuk tol dari jalan umum.
              Titiknya bisa sebelum gardu pembayaran. Skor turun dari 100 di titik masuk
              hingga 0 pada jarak 5 km. Arah jalan dan kemacetan belum diperhitungkan.
            </p>
            <p>
              Hanya akses masuk ke jalur tol aktif yang dihitung. Garis di peta menunjukkan
              jalurnya. Dari 280 titik akses, 79 belum tercatat namanya. Untuk titik ini,
              Jangkau menampilkan nama ruas jika tersedia.
            </p>
            <p>
              Data tol 28 Des 2026 hingga 6,89° LS.<br />
              Dua titik Kosambi 2 diperbarui 29 Des.
            </p>
            <h3>Konstruksi &amp; rencana tol</h3>
            <p>
              Data OpenStreetMap (OSM) ini baru dimuat saat kamu menyalakan lapisannya.
              Garis putus-putus hanya untuk referensi dan tidak memengaruhi skor.
              Status ruas belum diverifikasi BPJT. {futureSource}. Jika ada, tanggal
              “Cek OSM terakhir” di peta hanya berlaku untuk ruas yang kamu pilih.
            </p>
            <h3>Kereta + Tol</h3>
            <p>
              Skor kereta dan tol dijumlahkan sesuai bobot pilihanmu. Jarak garis lurus ke jalan
              utama terdekat menentukan potongan. Jalan tol tidak termasuk. Hingga 250 m, skor
              tetap. Potongan naik bertahap hingga 25% pada 2 km, lalu tetap. Skor dibulatkan
              setelah potongan. Tanpa data jalan utama, skor masih sementara.
            </p>
            <p>
              Batas data jalan utama diperluas ke barat, selatan, dan timur hingga mencakup
              semua titik akses tol. Batas utara tetap. Di tiga sudut wilayah berbentuk persegi
              panjang ini, jalan utama terdekat masih berjarak 6–15 km.
            </p>
            <p>
              Jangkau memakai dua kelas jalan di OpenStreetMap untuk memperkirakan letak
              jalan arteri utama. Di sekitar Kosambi 2, skor bisa tetap terpotong jika arteri
              jauh dari pin, meski jalan lain ada di dekatnya.
            </p>
            <p>
              Skor di bawah 45 tergolong terbatas, 45–69 cukup, 70–84 baik, dan 85–100 sangat baik.
            </p>
            <p>
              Jika kedua skor di bawah 40, Jangkau menampilkan “Akses terbatas”.
              Untuk lokasi lainnya, selisih minimal 20 poin menentukan kategori.
              Skor kereta yang lebih tinggi berarti “Akses kereta lebih unggul”.
              Skor tol yang lebih tinggi berarti “Akses tol lebih unggul”.
              Selisih di bawah 20 poin berarti “Akses seimbang”.
            </p>
          </>}
          <h3>Batas wilayah</h3>
          <p>
            Batas 22 kabupaten dan kota di Jabodetabek dan sekitarnya berasal dari
            OpenStreetMap (OSM) per <time dateTime="2026-12-29T23:13:39Z">2026-12-29T23:13:39Z</time>.
            Jangkau menyederhanakan garis sambil menjaga batas bersama antardaerah
            dan menyimpannya dalam format TopoJSON.
          </p>
          <p>
            Batas ini indikatif untuk orientasi peta, bukan rujukan hukum.
            Pin di laut atau di luar 22 wilayah, termasuk di sebagian tepi peta,
            menampilkan “Di luar cakupan wilayah”. Batas wilayah tidak memengaruhi skor SAW.
          </p>
          <h3>Favorit</h3>
          <p>{favoriteNote} Unduh cadangan sebelum berganti perangkat.</p>
          <h3>Cakupan data</h3>
          {tj ? <p>Data halte dan rute berasal dari TransJakarta, 20 November 2026.</p> : <p>
            Jaringan KRL mencakup Bogor, Nambo, Cikarang, Rangkasbitung, Tangerang dan Tanjung
            Priok. Commuter Line Basoetta menghubungkan Bogor dan Bandara Soekarno-Hatta melalui
            Manggarai. Skor hanya menghitung stasiun dalam data. Peta jalan mencakup wilayah yang
            lebih luas.
          </p>}
          <p>
            Data rel dan jalan © OpenStreetMap contributors (ODbL). Peta terang © CARTO. Pencarian
            alamat mengirim teks ke Nominatim. Pencarian stasiun dan kota berjalan di perangkat.
          </p>
          <p>
            <small>© 2027 Lorenzo Calvin</small>
          </p>
        </article>
      </dialog>
    </footer>
  )
}

let outsideLink = ''
const shared = decodeShareUrl(location.search, message => { outsideLink = message })
type Pin = { id: number; point: Position }
const emptyNetwork: Network = {
  modes: [], stations: [], lines: [], stationById: new Map(), lineById: new Map(),
}

function App() {
  const [network, setNetwork] = useState(emptyNetwork)
  const [outside, setOutside] = useState(outsideLink)
  const [railStatus, setRailStatus] = useState<'idle' | 'loading' | 'error' | 'ready'>('idle')
  const pendingRail = useRef<Promise<Network> | null>(null)
  const [sharing, setSharing] = useState(false)
  const [base, setBase] = useState<Base>(defaultBase)
  const [navigation, navigate] = useState<MapNavigation>(null)
  const nextPinId = useRef<number>(slots.length)
  const [pins, setPins] = useState<(Pin | null)[]>(() => {
    const values = shared?.pins.map(({ point }, id) => ({ id, point })) ?? []
    return values.length >= 2 ? values : [values[0] ?? null, null]
  })
  const [labels, setLabels] = useState(() => shared?.pins.map(pin => pin.label) ?? [])
  const [comparing, setComparing] = useState(pins.length > 2 || !!pins[1])
  const [active, setActive] = useState(0)
  const [allZones, setAllZones] = useState(true)
  const [addressPrompt, setAddressPrompt] = useState<'pick' | Position | null>(null)
  const [addressAction, setAddressAction] = useState<AddressAction | null>(null)
  const picking = addressPrompt === 'pick'
  const [saved, setSaved] = useState(false)
  const [favorites, setFavorites] = useState<'list' | 'save' | null>(null)
  const [selected, select] = useState<Station | null>(null)
  const [bus, setBus] = useState<BusCategory[]>([])
  const [hotspot, setHotspot] = useState(false)
  const [planned, setPlanned] = useState<PlanFilters | null>(null)
  const [planState, setPlanState] = useState<PlanState>(loadingPlan)
  const [planAttempt, setPlanAttempt] = useState(0)
  function retryPlan() {
    setPlanState(loadingPlan)
    setPlanAttempt(n => n + 1)
  }
  const [modes, setModes] = useState<string[]>([])
  const [tab, setTab] = useState<IndexTab>(shared?.mode === 'tol' ? 'Tol' : shared?.mode === 'gabungan' ? 'Gabungan' : 'Transit')
  const [tj, setTj] = useState(shared?.mode === 'tj')
  const [showStops, setShowStops] = useState(false)
  const [railLabels, setRailLabels] = useState(true)
  const { index: tjIndex, retry: retryTj, load: loadTj } = useTjData(tj)
  const tjLayer = useTjZones(tj, tjIndex, shared?.w === 'network')
  const [percent, setPercent] = useState(shared?.percent ?? 50)
  const [focus, setFocus] = useState(false)
  const feeds = useBusFeeds(focus ? [] : bus)
  const [route, setRoute] = useState<RouteEntry>()
  const [routeStop, setRouteStop] = useState<BusStop>()
  const [notice, setNotice] = useState('')
  const liveFeed = route && feeds[route.category]
  // Freeze the visible feed so a late response cannot move the camera during exit.
  const [routeExit, setRouteExit] = useState<{ feed: typeof liveFeed }>()
  const feed = routeExit ? routeExit.feed : liveFeed
  const details = useMemo(() => route && feed ? routeDetails(route, feed) : undefined, [route, feed])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 3000)
    return () => clearTimeout(timer)
  }, [notice])
  const [hideRail, setHideRail] = useState(false)
  const [railInTj, setRailInTj] = useState(false)
  const lastActiveRail = useRef<string[]>([])
  const lastActiveTj = useRef<BusCategory[]>([])
  useEffect(() => {
    if (modes.length) lastActiveRail.current = modes
    if (bus.length) lastActiveTj.current = bus
  }, [modes, bus])
  const [visibility, setVisibility] = useState({ gates: false, roads: false })
  const [futureEnabled, setFutureEnabled] = useState(false)
  const [adminEnabled, setAdminEnabled] = useState(false)
  const showFuture = !focus && futureEnabled
  const future = useRoadData('toll-roads-planned', showFuture)
  const [manualCorridors, setManualCorridors] = useState<boolean>()
  const [detailed, setDetailed] = useState(false)
  const corridors = manualCorridors ?? (tab !== 'Transit')
  const needGates = focus || visibility.gates || tab !== 'Transit'
  const { data: gates, retry: retryGates } = useRoadData('toll-gates', needGates)
  const motorway = useRoadData('toll-roads', needGates || corridors)
  const ramps = useRoadData('toll-road-links', corridors && detailed)
  const failedCorridors = motorway.data === null ? motorway : detailed && ramps.data === null ? ramps : null
  const arterial = useRoadData('arterial-roads', visibility.roads || tab === 'Gabungan')
  const roads = arterial.data
  // Hide rail overlays without mutating the user's rail filters or SAW inputs.
  const visibleModes = (tj && !railInTj) || hideRail || focus ? noModes : modes
  const visiblePlan = focus ? null : planned
  useEffect(() => {
    if (!visiblePlan) setPlanState(loadingPlan)
  }, [visiblePlan])
  const [sheet, setSheet] = useState<SheetState>('half')
  const makeSpace = useCallback(() => {
    setSheet(current => innerHeight < 565 ? 'closed' : current === 'full' ? 'half' : current)
  }, [])
  const expanded = sheet === 'full'
  const expand = (full: boolean) => setSheet(full ? 'full' : 'half')
  const [collapsed, collapse] = useState(false)
  const visiblePins = useMemo(() => {
    const current = comparing ? pins : pins.slice(0, 1)
    return outside ? current.map(() => null) : current
  }, [outside, comparing, pins])
  const points = useMemo(() => visiblePins.map(pin => pin?.point ?? null), [visiblePins])
  const coverage = useMemo(() => points.map(point => point ? classifyCoverage(point) : undefined), [points])
  const distant = coverage.flatMap((status, i) => status === 'distant_land' ? [slots[i]] : [])
  const admin = useAdminLayer(!focus && adminEnabled, points)
  const { highlight, setHighlight } = admin
  const clearRoute = useCallback(() => {
    setRouteExit(undefined)
    setRoute(undefined)
    setRouteStop(undefined)
    setNotice('')
    setSheet('half')
  }, [])
  const closeRoute = useCallback(() => {
    if (reduceMotion()) return clearRoute()
    setNotice('')
    setRouteExit(current => current ?? { feed })
  }, [feed, clearRoute])
  useEffect(() => {
    if (!routeExit) return
    const timer = window.setTimeout(clearRoute, fadeDuration)
    return () => window.clearTimeout(timer)
  }, [routeExit, clearRoute])
  useEffect(() => {
    if (!route) return
    if (focus || !bus.includes(route.category) || selected || highlight || picking) {
      clearRoute()
      return
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || overlayOpen() || document.querySelector('.results')) return
      if (event.target instanceof Element && event.target.closest('.layers')) return
      event.stopPropagation()
      closeRoute()
    }
    window.addEventListener('keydown', escape, true)
    return () => window.removeEventListener('keydown', escape, true)
  }, [route, focus, bus, selected, highlight, picking, closeRoute, clearRoute])
  function chooseRoute(next: RouteEntry) {
    const enable = focus || !bus.includes(next.category)
    const label = busCategories.find(category => category.key === next.category)!.label
    if (!bus.includes(next.category)) setBus([...bus, next.category])
    setNotice(enable ? label + ' aktif' : '')
    setFocus(false)
    setHighlight(null)
    select(null)
    setRouteStop(undefined)
    setRouteExit(undefined)
    setRoute({ ...next })
    setSheet('half')
    collapse(false)
  }
  const origin = useRef<HTMLButtonElement | null>(null)
  const closeHighlight = useRef<HTMLButtonElement>(null)
  useEffect(() => { setHighlight(null) }, [points, active, picking, setHighlight])
  useEffect(() => {
    if (focus) setHighlight(null)
  }, [focus, setHighlight])
  function dismissHighlight() {
    setHighlight(null)
    const trigger = origin.current
    const target = trigger?.offsetWidth ? trigger : document.querySelector<HTMLElement>('.map')
    target?.focus({ preventScroll: true })
  }
  function toggleRegion(region: AdminRegion, trigger?: HTMLButtonElement) {
    if (highlight?.osm_id === region.osm_id) {
      setHighlight(null)
      return
    }
    origin.current = trigger ?? null
    select(null)
    makeSpace()
    setHighlight(region)
    if (!trigger || (expanded && innerWidth < 760)) {
      requestAnimationFrame(() => closeHighlight.current?.focus({ preventScroll: true }))
    }
  }
  const offeredSlot = Array.isArray(addressPrompt) ? points.indexOf(addressPrompt) : -1
  const tjZones = tjLayer.zones
  const nearbyAt = useMemo(() => tjIndex && tjZones
    ? memoPoints(point => tjZones.nearby(tjIndex, point)) : undefined, [tjIndex, tjZones])
  const nearbyTj = useMemo(() => nearbyAt && points.map(point => point ? nearbyAt(point) : undefined),
    [nearbyAt, points])
  // Keep the map and panel on the same score snapshot, including empty comparison slots.
  const tjResults = useMemo(
    () => tj && tjIndex && !tjLayer.loading ? points.map(p => p && tjIndex.score(p[1], p[0], { bonusZone: tjZones?.bonusZone })) : null,
    [tj, tjIndex, points, tjZones, tjLayer.loading],
  )
  const reportAt = useMemo(() => memoPoints(point => analyze(point, network.stations, modes)), [network, modes])
  const gatesAt = useMemo(() => memoPoints(point => nearestGates(point, gates)), [gates])
  const reports = useMemo(
    () => visiblePins.map(pin => pin && { id: pin.id, ...reportAt(pin.point) }),
    [reportAt, visiblePins],
  )
  const nearest = useMemo(
    () => points.map((point) => (point ? gatesAt(point) : [])),
    [points, gatesAt],
  )
  const gateGroups = useMemo(() => gateDisplay(nearest, gates), [nearest, gates])
  const lines = useMemo(() => arterialLines(roads), [roads])
  const distances = useMemo(
    () => points.map((point) => point && nearestArterial(point, lines)),
    [points, lines],
  )
  const rows: Alternative[] = reports.flatMap((report, index) => {
    if (!report) return []
    const transit = modes.length ? report.score : null
    const toll = nearest[index][0]?.score ?? null
    const arterialMeters = distances[index]
    const result = saw(transit, toll, percent, arterialMeters)
    const score = tab === 'Transit' ? transit : tab === 'Tol' ? toll : (result?.score ?? null)
    return [
      {
        index,
        point: report.point,
        label: labels[index]?.trim() || 'Pin ' + slots[index],
        transit,
        toll,
        arterialMeters,
        result,
        score,
      },
    ]
  })
  const report = reports[0]
  const walkSlot = reports[active] ? active : reports.findIndex(Boolean)
  const walkReport = reports[walkSlot]
  const [zones, setZones] = useState<WalkingIndex | null>()
  const [showWalk, setShowWalk] = useState(false)
  const pendingZones = useRef<AbortController | null>(null)
  const hasWalkReport = !tj && !!walkReport?.nearest.length
  const needsZones = tab !== 'Tol' && hasWalkReport && !zones
  // A short visit to Tol can overlap a request started by Transit.
  useEffect(() => () => {
    pendingZones.current?.abort()
    pendingZones.current = null
  }, [network, hasWalkReport])
  useEffect(() => {
    if (!needsZones || pendingZones.current) return
    const controller = new AbortController()
    pendingZones.current = controller
    import('./lib/isochrones')
      .then(module => module.loadZones(network, controller.signal))
      .then(index => { if (!controller.signal.aborted) setZones(index) })
      .catch(() => { if (!controller.signal.aborted) setZones(null) })
      .finally(() => { if (pendingZones.current === controller) pendingZones.current = null })
  }, [network, needsZones])
  const adding = active === pins.length
  const loading = gates === undefined || roads === undefined
  const canSave = points.every(Boolean) && !!modes.length && !selected && !adding
  const filters = modes.length < network.modes.length ? modes : undefined
  const shareSource = !rows.length ? null : tab !== 'Transit'
    ? rows.every(row => row.score !== null && (tab === 'Tol' || !row.result?.provisional)) && {
      mode: tab === 'Tol' ? 'tol' as const : 'gabungan' as const, rows, nearest, percent, filters,
    }
    : tj
      ? tjIndex && tjResults && { mode: 'tj' as const, index: tjIndex, results: tjResults, zones: tjZones }
      : modes.length ? { mode: 'rel' as const, reports, zones, filters } : null

  useEffect(() => {
    if (shared?.mode !== 'tj') void withRail()
  }, [])

  const installPrompt = useInstallPrompt(hasAction(comparing, saved,
    !selected && shareSource && rows.length === 1 ? coverage[rows[0].index] : undefined))

  function chooseMode(tab: IndexTab, useTj: boolean) {
    setTab(tab)
    setTj(useTj)
    setRailInTj(false)
    if (!useTj && railStatus === 'idle') void withRail()
  }

  async function withRail(action?: () => void) {
    if (!network.stations.length) {
      setRailStatus('loading')
      try {
        const data = await (pendingRail.current ??= loadNetwork())
        setNetwork(data)
        const filters = data.modes.filter(mode => shared?.filters?.includes(mode))
        setModes(filters.length ? filters : data.modes)
        setRailStatus('ready')
      } catch {
        pendingRail.current = null
        setRailStatus('error')
        return
      }
    }
    action?.()
  }
  const rejectPoint = useCallback((message: string) => {
    setOutside(message)
    setAddressPrompt(null)
    setSharing(false)
    setFavorites(null)
    select(null)
    setSheet('half')
    collapse(false)
  }, [])
  const place = useCallback(
    (pt: Position, fly = false, slot = active) => {
      if (slot >= slots.length) return false
      clearRoute()
      const message = rejectionMessage(pt)
      if (message) {
        rejectPoint(message)
        return false
      }
      setOutside('')
      setAddressPrompt(picking ? pt : null)
      navigate({ point: pt, fly })
      select(null)
      const next = pins.slice()
      next[slot] = { id: next[slot]?.id ?? nextPinId.current++, point: pt }
      setPins(next)
      const missing = next.indexOf(null)
      if (comparing && missing >= 0) setActive(missing)
      expand(false)
      collapse(false)
      return true
    },
    [active, comparing, pins, picking, rejectPoint, clearRoute],
  )
  function choose(index: number) {
    setHighlight(null)
    setAddressPrompt(null)
    setActive(index)
    const point = pins[index]?.point
    if (point) navigate(rows.length > 1 ? { fitPins: true } : { point, fly: true })
    expand(pins.length > 2 && !!point)
  }
  function clearPins() {
    const url = new URL(location.href)
    url.searchParams.delete('p')
    history.replaceState(history.state, '', url)
    setAddressPrompt(null)
    setPins([null, null])
    setAllZones(true)
    setLabels([])
    setActive(0)
    setFocus(false)
    setAdminEnabled(false)
    navigate('reset')
    expand(false)
  }
  function removePin(index: number) {
    setAddressPrompt(null)
    if (comparing && pins.length > 2) {
      setPins(pins.filter((_, i) => index !== i))
      setLabels(pins.flatMap((_, i) => (index === i ? [] : [labels[i] ?? ''])))
      setActive(Math.max(0, Math.min(active > index ? active - 1 : active, pins.length - 2)))
    } else {
      setPins(pins.map((point, i) => (i === index ? null : point)))
      setLabels(labels.map((label, i) => i === index ? '' : label))
      setActive(index)
      expand(false)
    }
  }
  function changeMode(pair: boolean) {
    if (comparing === pair) return
    setAddressPrompt(null)
    if (pair && !pins[0] && pins.length > 2) {
      setPins(pins.slice(1))
      setLabels(pins.slice(1).map((_, i) => labels[i + 1] ?? ''))
    }
    setComparing(pair)
    navigate(null)
    setActive(pair && pins[0] ? 1 : 0)
    expand(false)
    select(null)
  }
  function restore(item: Favorite) {
    const message = firstRejection([item.a, item.b, ...(item.extra ?? [])])
    if (message) return rejectPoint(message)
    setOutside('')
    setAddressPrompt(null)
    navigate(null)
    setPins([item.a, item.b, ...(item.extra ?? [])].map(point =>
      point && { id: nextPinId.current++, point }))
    setAllZones(true)
    setLabels(item.labels ?? [])
    setComparing(item.b !== null)
    setActive(0)
    const enabled = network.modes.filter((m) => item.modes.includes(m))
    setHideRail(false)
    setFocus(false)
    setModes(enabled.length ? enabled : network.modes)
    expand(false)
    collapse(false)
    select(null)
  }
  const inspect = (station: Station, fromMap = false) => {
    setHighlight(null)
    setOutside('')
    if (tj) {
      place(station.geometry.coordinates, true)
      return
    }
    setFocus(false)
    setHideRail(false)
    if (!station.properties.modes.some((m) => modes.includes(m)))
      setModes([...modes, ...station.properties.modes])
    select(station)
    expand(!fromMap || innerWidth >= 760)
    collapse(false)
  }
  function toggle(mode: string) {
    setFocus(false)
    setHideRail(false)
    setRailInTj(tj)
    setModes(
      visibleModes.includes(mode)
        ? visibleModes.filter((m) => m !== mode)
        : [...visibleModes, mode],
    )
    select(null)
    expand(false)
  }
  function transitOnly(rail: boolean) {
    setVisibility({ gates: false, roads: false })
    setManualCorridors(false)
    setFutureEnabled(false)
    setAdminEnabled(false)
    setPlanned(null)
    setShowStops(false)
    if (rail) setBus([])
    else setHideRail(true)
    select(null)
  }
  function changeRail(only: boolean) {
    setFocus(false)
    const enable = only || !visibleModes.length
    if (only) transitOnly(true)
    setHideRail(!enable)
    setRailInTj(tj && enable)
    if (enable) {
      if (!network.modes.length) void withRail()
      else setModes(lastActiveRail.current.length ? lastActiveRail.current : network.modes)
    }
    select(null)
  }
  function changeBus(only: boolean) {
    setFocus(false)
    if (only) transitOnly(false)
    const restore = lastActiveTj.current.length ? lastActiveTj.current : availableBus
    setBus(only || focus || !bus.length ? restore : [])
  }
  function close() {
    select(null)
    expand(false)
    document.querySelector<HTMLElement>('.map')?.focus({ preventScroll: true })
  }
  return (
    <main
      data-sheet={sheet}
      data-picking={picking}
      className={
        'tabular-nums' +
        (comparing ? ' comparing' : '') +
        (expanded ? ' expanded' : '') +
        (collapsed ? ' collapsed' : '')
      }
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || overlayOpen()) return
        if (highlight) return dismissHighlight()
        if (picking) setAddressPrompt(null)
        else close()
      }}
    >
      <div className="panel surface">
        <header onFocus={event => {
          if (event.target.id === 'search') {
            setAddressPrompt(null)
            void withRail()
          }
        }}>
          <div className="row">
            <div className="brand">
              <Train aria-hidden weight="fill" size={26} />
            </div>
            <h1>Jangkau</h1>
            <button
              className="bookmarks"
              aria-label="Favorit"
              title={favoriteNote}
              onClick={() => withRail(() => setFavorites('list'))}
            >
              <BookmarksSimple aria-hidden size={19} />
              <span>Favorit</span>
            </button>
            <button
              aria-label={collapsed ? 'Buka panel' : 'Ringkas panel'}
              aria-expanded={!collapsed}
              onClick={() => collapse(!collapsed)}
            >
              {collapsed ? <CaretDown /> : <CaretUp />}
            </button>
          </div>
          <Search chooseRoute={chooseRoute} admin={admin} highlight={toggleRegion} network={network} inspect={inspect} active={active}
            current={walkReport ? { slot: walkSlot, point: walkReport.point } : undefined}
            manage={setAddressAction}
            pick={() => {
              setAddressPrompt('pick')
              document.querySelector<HTMLElement>('.map')?.focus({ preventScroll: true })
            }}
            locate={(point, offerSave) => {
              const next = [...point]
              if (place(next, true) && offerSave) setAddressPrompt(next)
            }} />
        </header>
        {picking && (
          <div className="address-pick">
            <strong role="status">Pilih titik untuk Pin {slots[active]}</strong>
            <button onClick={() => setAddressPrompt(null)}>Batal</button>
          </div>
        )}
        {!selected && offeredSlot >= 0 && (
          <div className="save-address">
            <button onClick={() => setAddressAction({
              type: 'save', address: { name: '', point: points[offeredSlot]! },
            })}>
              <BookmarkSimple size={20} aria-hidden />
              Simpan alamat Pin {slots[offeredSlot]}
            </button>
            <button aria-label="Tutup pilihan simpan alamat" onClick={() => setAddressPrompt(null)}>
              <X aria-hidden />
            </button>
          </div>
        )}
        <aside className="sheet" aria-label={route ? 'Rute TransJakarta' : 'Analisis akses'}>
          <SheetHandle state={sheet} snap={setSheet} />
          {route ? <div className="sheet-body" key={route.code}>
            <RouteCard route={route} closing={!!routeExit} stops={details?.stops} failed={feed === null}
              close={closeRoute} expanded={expanded}
              expand={expand} visit={stop => {
                setRouteStop({ ...stop })
                if (innerWidth < 760) expand(false)
              }} />
          </div> : <PinLocations.Provider value={{
            ...admin, toggle: toggleRegion,
            highlighted: admin.highlightFailed ? undefined : highlight?.osm_id
          }}>
            <div className="sheet-body" key={selected?.properties.id}>
              {!selected && !outside && !picking && installPrompt}
              {visiblePlan && (
                <div className="jutpi-status" aria-live="polite" aria-atomic="true">
                  <span>{planState.status === 'loading' ? 'Memuat jaringan 2045…' :
                    planState.status === 'error' ? <>Jaringan 2045 gagal dimuat · <button onClick={retryPlan}>Coba lagi</button></> :
                      planState.visibleCount ? 'Jaringan 2045 aktif · Tidak memengaruhi skor' :
                        'Tidak ada jalur atau stasiun yang dipilih'}</span>
                  <button onClick={() => setPlanned(null)}>Matikan</button>
                </div>
              )}
              {!selected && (
                <IndexTabs value={tab} onChange={name => {
                  chooseMode(name, name === 'Transit' && tj)
                  setFocus(false)
                }} />
              )}
              {!selected && tab === 'Transit' && (
                <PillSwitch
                  className="score-mode"
                  label="Mode skor"
                  value={tj}
                  onChange={useTj => chooseMode('Transit', useTj)}
                  options={[
                    { label: 'Kereta', icon: Train },
                    { label: 'TransJakarta', ariaLabel: 'TransJakarta saja', icon: Bus },
                  ]}
                />
              )}
              {!selected && distant.length > 0 && (
                <p className="coverage-note" role="status">
                  <strong>Pin {distant.join(', ')} di luar jangkauan jaringan.</strong>{' '}
                  Skor 0 karena akses rel, TJ dan tol terpetakan di luar radius penilaian. Angkutan lokal mungkin tersedia.
                </p>
              )}
              {!outside && !selected && !tj && tab !== 'Tol' && railStatus !== 'ready' && (
                railStatus === 'error' ? (
                  <div role="alert" className="tj-error">
                    Data kereta gagal dimuat.
                    <button onClick={() => void withRail()}>Coba lagi</button>
                  </div>
                ) : <p role="status">Memuat data kereta…</p>
              )}
              {!selected && comparing && rows.length > 0 && (
                <div className="pin-header">
                  <div>
                    <b className="compare-metric">{tj ? 'TransJakarta' : tab === 'Transit' ? 'Kereta'
                      : tab === 'Tol' ? 'Tol' : 'Kereta + Tol'}</b>
                    <span>{rows.length} lokasi</span>
                  </div>
                  {shareSource &&
                    <button className="share-open" onClick={() => setSharing(true)}>Bagikan</button>}
                  {rows.length >= 2 && <button onClick={clearPins}>Hapus semua</button>}
                </div>
              )}
              {!outside && !selected && adding && (
                <div className="pin-tools pending">
                  <span>Pilih lokasi {slots[active]} di peta.</span>
                  <button onClick={() => setActive(0)}>Batal</button>
                </div>
              )}
              {!outside && !selected && tab !== 'Transit' && gates === null && (
                <div className="tj-error" role="alert">
                  <span>Data akses masuk tol gagal dimuat.</span>
                  {retryGates && <button onClick={retryGates}>Coba lagi</button>}
                </div>
              )}
              {!outside && !selected && tab === 'Gabungan' && arterial.status === 'error' && (
                <div className="tj-error" role="alert">
                  <span>Data jalan utama belum tersedia. Skor masih sementara.</span>
                  {arterial.retry && <button onClick={arterial.retry}>Coba lagi</button>}
                </div>
              )}
              {!outside && !selected && tab !== 'Transit' && (
                gates === undefined ? <p role="status">Memuat akses masuk tol…</p> :
                  tab === 'Gabungan' && roads === undefined && (
                    <p role="status">Memuat jalan utama…{rows.length > 0 && ' Skor masih sementara.'}</p>
                  )
              )}
              {!selected && !tj && rows.length > 2 && rows.every(row => row.score !== null) && (
                <Ranking
                  rows={rows}
                  reports={reports}
                  choose={choose}
                  active={active}
                  remove={removePin}
                  gateGroups={gateGroups}
                  tab={tab}
                />
              )}
              {!selected && rows.length > 0 && !adding && (
                <div className="pin-tools">
                  <label>
                    <input
                      aria-label={'Label Pin ' + slots[active]}
                      maxLength={labelLimit * 2}
                      placeholder={'Nama Pin ' + slots[active]}
                      value={labels[active] ?? ''}
                      onChange={(event) => {
                        const next = labels.slice()
                        next[active] = cleanLabel(event.target.value, true)
                        setLabels(next)
                      }}
                      onBlur={() => setLabels(current => current.map(label => cleanLabel(label)))}
                    />
                  </label>
                  <button className="compare-mode" onClick={() => changeMode(!comparing)}>
                    <ArrowsLeftRight size={16} weight="bold" aria-hidden />
                    {comparing ? 'Satu lokasi' : 'Bandingkan'}
                  </button>
                  {!comparing && shareSource &&
                    <button className="share-open" onClick={() => setSharing(true)}>Bagikan</button>}
                  {comparing && pins.length < slots.length && (
                    <button disabled={!pins.every(Boolean)} onClick={() => choose(pins.length)}>
                      + Tambah pin
                    </button>
                  )}
                </div>
              )}
              {!selected && !tj && rows.length > 2 && !adding && walkReport && (
                <PinHeader index={walkSlot} point={walkReport.point} />
              )}
              {selected ? (
                <Inspector station={selected} network={network} inspect={inspect} close={close} />
              ) : outside ? (
                <div className="tj-error coverage-error" role="alert">
                  <span>{outside}</span>
                  <button onClick={() => setOutside('')}>Kembali</button>
                </div>
              ) : tj ? (
                <TjReport layer={tjLayer} nearby={nearbyTj?.[walkSlot]} index={tjIndex} retry={retryTj} results={tjResults} pins={points} active={active} labels={labels}
                  choose={choose} remove={removePin} />
              ) : !rows.length ? (
                <p className="empty">Pilih lokasi di peta atau cari alamat untuk melihat skor aksesnya.</p>
              ) : tab !== 'Transit' ? (
                <AccessIndex
                  expandSheet={() => expand(true)}
                  percent={percent}
                  setPercent={setPercent}
                  tab={tab}
                  nearest={nearest}
                  gateGroups={gateGroups}
                  removePin={removePin}
                  loadingRoads={roads === undefined}
                  gatesReady={!!gates}
                  rows={rows}
                  comparing={comparing}
                  active={active}
                  choose={choose}
                  enableRail={railStatus === 'ready' && !modes.length ? () => {
                    setModes(network.modes)
                    setHideRail(false)
                  } : undefined}
                  focus={focus}
                  toggleFocus={() => setFocus(!focus)}
                />
              ) : railStatus !== 'ready' ? null : !modes.length ? (
                <p className="empty">Pilih jenis kereta di Lapisan peta untuk melihat skor.</p>
              ) : rows.length > 2 ? null : comparing ? (
                <Comparison
                  reports={{ A: reports[0], B: reports[1] }}
                  labels={labels}
                  active={active === 0 ? 'A' : 'B'}
                  choose={(slot) => choose(slot === 'A' ? 0 : 1)}
                  swap={() => {
                    setPins([pins[1], pins[0]])
                    setLabels([labels[1] ?? '', labels[0] ?? ''])
                  }}
                />
              ) : (
                report && (
                  <>
                    <PinHeader index={0} point={report.point} remove={() => {
                      removePin(0)
                      expand(false)
                    }} />
                    <Score zones={zones} modes={modes} report={report} inspect={inspect} network={network} />
                  </>
                )
              )}
              {!selected && rows.length > 1 && (tj ? !!tjIndex : !!visibleModes.length) && (
                <button className="all-zones" role="switch" aria-checked={allZones}
                  onClick={() => setAllZones(value => !value)}>
                  Tampilkan zona semua pin
                  <span className="switch" aria-hidden><i /></span>
                </button>
              )}
              {tab !== 'Tol' && !tj && !selected && !focus && !!walkReport?.nearest.length && (
                <WalkingReport report={walkReport} pin={slots[walkSlot]} zones={zones}
                  enabled={showWalk} toggle={() => setShowWalk(value => !value)} />
              )}
              {tab === 'Gabungan' && !selected && rows.length > 0 && rows.every(row => row.result) && (
                <Calculation rows={rows} percent={percent} loading={loading} />
              )}
              <Method tj={tj} save={canSave ? () => setFavorites('save') : undefined} />
            </div>
          </PinLocations.Provider>}
        </aside>
        {visiblePlan && (
          <button className="plan-compact-off" onClick={() => setPlanned(null)}>
            Matikan jaringan 2045
          </button>
        )}
      </div>
      {addressAction && <AddressDialog onSave={() => setSaved(true)} action={addressAction} close={() => {
        setAddressAction(null)
        setAddressPrompt(null)
        document.getElementById('search')?.focus({ preventScroll: true })
      }} />}
      {sharing && shareSource && (
        <SharePanel source={shareSource} points={points} labels={labels} gates={gates}
          boundaries={admin.outlines} regions={admin.regions}
          loadTj={loadTj} close={() => setSharing(false)} />
      )}
      {favorites && (
        <Favorites
          onSave={() => setSaved(true)}
          close={() => setFavorites(null)}
          restore={restore}
          initial={
            favorites === 'save' && pins[0]
              ? {
                page: 'save',
                locations: {
                  a: pins[0].point,
                  b: points[1] ?? null,
                  modes,
                  extra: points.length > 2 ? rows.slice(2).map((row) => row.point) : undefined,
                  labels: points.map((_, i) => labels[i] ?? ''),
                },
              }
              : { page: 'list' }
          }
        />
      )}
      <Filters
        admin={admin}
        toggleAdmin={() => {
          setFocus(false)
          setAdminEnabled(!admin.enabled)
        }}
        detailed={detailed}
        tollOnly={tab === 'Tol'}
        tj={tj}
        showStops={showStops}
        toggleStops={() => setShowStops(value => !value)}
        railLabels={railLabels}
        toggleRailLabels={() => setRailLabels(value => !value)}
        network={network}
        modes={visibleModes}
        toggle={toggle}
        visibility={focus ? { gates: true, roads: false, corridors } : { ...visibility, corridors }}
        unavailable={{ gates: gates === null, roads: roads === null, corridors: !!failedCorridors }}
        retryCorridors={failedCorridors?.retry}
        future={future}
        showFuture={showFuture}
        toggleFuture={() => {
          setFocus(false)
          setFutureEnabled(!showFuture)
        }}
        toggleRoad={(key) => {
          if (key === 'corridors') return setManualCorridors(!corridors)
          setFocus(false)
          setVisibility({ ...visibility, [key]: !(focus ? key === 'gates' : visibility[key]) })
        }}
        roadsOnly={() => {
          setFocus(false)
          setVisibility({ gates: true, roads: true })
          setManualCorridors(true)
          setFutureEnabled(false)
          setAdminEnabled(false)
          setHideRail(true)
          setBus([])
          setShowStops(false)
          setPlanned(null)
          select(null)
        }}
        planned={visiblePlan}
        setPlanned={next => {
          const updated = changePlan(focus, planned, next)
          setFocus(updated.focus)
          setPlanned(updated.planned)
        }}
        planState={planState}
        retryPlan={retryPlan}
        hotspot={hotspot}
        toggleHotspot={() => {
          setHotspot(focus || !hotspot)
          setFocus(false)
        }}
        bus={focus ? [] : bus}
        changeRail={changeRail}
        changeBus={changeBus}
        toggleBus={(key) => {
          setFocus(false)
          setBus((keys) =>
            !focus && keys.includes(key)
              ? keys.filter((k) => k !== key)
              : [...new Set([...keys, key])],
          )
        }}
        base={base}
        setBase={setBase}
      />
      {route && notice && <div className="route-notice surface" role="status">{notice}</div>}
      <MapView
        railLabels={!!visibleModes.length && railLabels}
        closeStation={close}
        admin={admin.layer}
        dismissHighlight={highlight ? dismissHighlight : undefined}
        adminPoints={points}
        tj={tj}
        picking={picking}
        tjIndex={tj ? tjIndex : null}
        nearbyTj={nearbyTj}
        tjResults={tjResults}
        showTjStops={showStops}
        moveTjPin={(slot, point) => {
          setActive(slot)
          if (point) place(point, false, slot)
        }}
        walking={tab !== 'Tol' && !tj && showWalk && !focus && !selected ? zones : null}
        allZones={allZones}
        nearest={tab !== 'Transit' && !selected ? nearest : noGates}
        gateGroups={tab !== 'Transit' && !selected ? gateGroups : undefined}
        onDetailChange={setDetailed}
        tollOnly={tab === 'Tol'}
        futureRoads={showFuture ? future.data : undefined}
        motorway={corridors ? motorway.data : undefined}
        ramps={corridors && detailed ? ramps.data : undefined}
        gates={focus || visibility.gates ? gates : undefined}
        roads={!focus && visibility.roads ? roads : undefined}
        hotspot={!!visibleModes.length && hotspot}
        bus={!focus && bus.length ? { feeds, details, stop: routeStop, closing: !!routeExit } : undefined}
        closeRoute={route ? closeRoute : undefined}
        planned={visiblePlan}
        planAttempt={planAttempt}
        onPlanState={setPlanState}
        makeSpace={makeSpace}
        navigation={navigation}
        comparing={comparing}
        network={network}
        reports={reports}
        active={active}
        modes={visibleModes}
        selected={selected}
        place={place}
        inspect={station => inspect(station, true)}
        base={base}
      />
      {highlight ? (
        <div className="region-notice surface">
          {admin.highlightFailed ? <>
            <span role="alert">Sorotan gagal dimuat.</span>
            <button onClick={admin.retry}>Coba lagi</button>
          </> : <span role="status">
            <strong>{highlight.label}</strong>
            <small>{admin.layer ? 'Ketuk peta kosong untuk menutup sorotan' : 'Memuat sorotan…'}</small>
          </span>}
          <button ref={closeHighlight} onClick={dismissHighlight} aria-label="Tutup sorotan">
            <X size={20} aria-hidden />
          </button>
        </div>
      ) : !route && <div className="hint surface">
        <CursorClick size={20} weight="bold" />
        {pins[active] ? 'Ketuk peta untuk memindahkan Pin ' : 'Ketuk peta untuk menaruh Pin '}
        {slots[active]}
      </div>}
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <>
    <App />
    <Analytics beforeSend={event => ({ ...event, url: event.url.split('?')[0] })} />
  </>,
)
