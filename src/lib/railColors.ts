export const railColors: Record<string, string> = {
  bogor: '#EC2329',
  cikarang: '#26BAED',
  rangkasbitung: '#99CA3E',
  tangerang: '#C25F28',
  'tanjung-priok': '#EF509A',
  'north-south': '#CA2047',
  cibubur: '#21409A',
  bekasi: '#006838',
  'lrt-jakarta': '#F97316', // Sementara, menunggu warna resmi LRT Jakarta.
}

export function colorFor(line: { id: string; color?: string }) {
  const key = line.id === 'cikarang-senen' ? 'cikarang' : line.id
  return railColors[key] ?? line.color ?? '#475569'
}
