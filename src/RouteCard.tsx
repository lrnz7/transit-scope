import { useEffect, useRef } from 'react'
import { X } from '@phosphor-icons/react'
import type { BusStop } from './BusLayer'
import type { RouteEntry } from './lib/routeSearch'
import { RouteBadge } from './RouteBadge'

const labels = { brt: 'Koridor utama', nonbrt: 'Rute pengumpan', transjabo: 'Lintas kota' }
export const routeIndex = (import.meta.env.TJ_ROUTE_INDEX as RouteEntry[])
  .filter(r => import.meta.env.BUS_CATEGORIES.includes(r.category))

export function routeStatus(route: RouteEntry) {
  const label = route.royal ? 'Royaltrans' : labels[route.category]
  return label + (route.scored ? ' · Masuk skor' : ' · Visual saja, tidak masuk skor')
}

export function RouteCard({ route, closing, stops, failed, close, visit, expand, expanded }: {
  route: RouteEntry
  closing: boolean
  stops?: BusStop[]
  failed: boolean
  close: () => void
  visit: (stop: BusStop) => void
  expand: (open: boolean) => void
  expanded: boolean
}) {
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => { button.current?.focus({ preventScroll: true }) }, [route])
  return (
    <section className="route-card" inert={closing} aria-label={'Rute ' + route.code}>
      <div>
        <RouteBadge code={route.code} color={route.color} />
        <h2>{route.name}</h2>
        <button ref={button} onClick={close} aria-label="Tutup rute"><X size={20} aria-hidden /></button>
      </div>
      <p>{routeStatus(route)}</p>
      {!stops ? <p role="status">{failed ? 'Halte belum termuat.' : 'Memuat halte…'}</p>
        : !stops.length ? <p>Data halte belum tersedia.</p>
        : <>
          <button className="route-summary" aria-expanded={expanded} onClick={() => expand(!expanded)}>
            {stops.length} halte · Urutan alfabet
          </button>
          {expanded && <ul>{stops.map((stop, index) => {
            const { stop_name, stop_id } = stop.properties
            const duplicate = [stops[index - 1], stops[index + 1]].some(s => s?.properties.stop_name === stop_name)
            return <li key={stop_id}>
              <button onClick={() => visit(stop)}>{stop_name}{duplicate && <small>{stop_id}</small>}</button>
            </li>
          })}</ul>}
        </>}
    </section>
  )
}
