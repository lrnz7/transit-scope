export type BusCategory = 'brt' | 'nonbrt' | 'transjabo'
export type Route = {
  route_id: string
  route_short_name: string
  route_long_name: string
  route_color: string
}
export type RouteEntry = {
  code: string
  id: string
  name: string
  color: string
  category: BusCategory
  scored: boolean
  royal: boolean
}

// The visual feeds split Royaltrans across two layers. See docs/tj-build-report.md.
const royal = new Set('1K 1T 6P B13 B14 D31 D32 S12 S12R S14 S14R S31 S31R'.split(' '))
const order = new Intl.Collator('id', { numeric: true })

export function routeColor(route?: Route) {
  const hex = route?.route_color?.replace(/^#/, '')
  return hex && /^[a-f0-9]{6}$/i.test(hex) ? '#' + hex : '#176b78'
}

type Shape = { properties: Route & { other_routes?: Route[] } }
export function buildRouteIndex(feeds: { category: BusCategory; lines: Shape[] }[], scored: Set<string>) {
  const entries = new Map<string, RouteEntry>()
  for (const { category, lines } of feeds) {
    for (const { properties } of lines) {
      for (const route of [properties, ...properties.other_routes ?? []]) {
        const code = (route.route_short_name || route.route_id).trim().toUpperCase()
        if (entries.has(code)) continue
        entries.set(code, {
          code, category, id: route.route_id, name: route.route_long_name, color: routeColor(route),
          scored: scored.has(code), royal: royal.has(code),
        })
      }
    }
  }
  return [...entries.values()].sort((a, b) => order.compare(a.code, b.code))
}

export function searchRoutes(index: RouteEntry[], query: string) {
  const term = query.trim().toUpperCase()
  if (!term) return ['1', '7C', 'P11', '1K'].flatMap(code => index.find(r => r.code === code) ?? [])
  const rank = (route: RouteEntry) => route.code === term ? 0 : route.code.startsWith(term) ? 1
    : term.length >= 3 && (route.name.toUpperCase().includes(term) ||
      (route.royal && 'ROYALTRANS'.includes(term))) ? 2 : 3
  return index.filter(route => rank(route) < 3).sort((a, b) => rank(a) - rank(b))
}
