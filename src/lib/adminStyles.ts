export const boundaryStyles = {
  province: { color: '#6e5a6d', dashArray: '10 4 2 4' },
  regency_city: { color: '#7c6c7c', dashArray: '4 3' },
}

export function boundaryStyle(level: keyof typeof boundaryStyles, zoom: number) {
  const overview = zoom < 11
  const close = zoom >= 14
  const province = level === 'province'
  return {
    ...boundaryStyles[level],
    weight: province ? (overview ? 1.8 : 2) : (overview ? 1 : 1.2),
    opacity: province ? (overview ? 0.65 : close ? 0.46 : 0.68) : (overview ? 0.3 : close ? 0.28 : 0.44),
  }
}
