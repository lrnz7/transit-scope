import { badgeTextColor, isLightRouteColor } from './lib/routeContrast'

export function RouteBadge({ code, color }: { code: string; color: string }) {
  return <span className="route-badge" style={{
    backgroundColor: color,
    color: badgeTextColor(color),
    borderColor: isLightRouteColor(color) ? '#475569' : 'transparent',
  }}>{code}</span>
}
