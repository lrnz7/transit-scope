const kilometers = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 })

export function metersText(meters: number) {
  const rounded = Math.round(meters)
  return rounded < 1000 ? rounded + ' m' : kilometers.format(rounded / 1000) + ' km'
}
