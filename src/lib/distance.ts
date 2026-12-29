const kilometers = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 })

export function metersText(meters: number) {
  const rounded = Math.round(meters)
  return rounded < 1000 ? rounded + ' m' : kilometers.format(rounded / 1000) + ' km'
}

export function roadDistanceText(meters: number) {
  const label = metersText(meters)
  if (meters > 250 && label === '250 m') return '>250 m'
  if (meters > 1000 && label === '1 km') return '>1 km'
  return label
}

export function correctionText({ factor, correction }: { factor: number; correction: number }) {
  if (factor < 1 && correction === 0) return '<0,01%'
  return correction.toLocaleString('id-ID') + '%'
}
