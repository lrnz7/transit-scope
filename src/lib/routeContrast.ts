const dark = '#0f172a'

function luminance(hex: string) {
  const rgb = parseInt(hex.replace(/^#/, ''), 16)
  const linear = (byte: number) => {
    const c = byte / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(rgb >> 16) + 0.7152 * linear(rgb >> 8 & 255) + 0.0722 * linear(rgb & 255)
}

const darkBase = luminance(dark) + 0.05
export function pickContrastTextColor(hex: string) {
  const base = luminance(hex) + 0.05
  return base / darkBase >= 1.05 / base ? dark : '#ffffff'
}

export const isLightRouteColor = (hex: string) => 1.05 / (luminance(hex) + 0.05) < 3

export function badgeTextColor(hex: string) {
  const base = luminance(hex) + 0.05
  // Midtones such as corridor 8 need pure black to reach 4.5:1.
  return Math.max(base / darkBase, 1.05 / base) < 4.5 ? '#000000' : pickContrastTextColor(hex)
}
