export const railColors: Record<string, string> = {
  bogor: '#EC2329',
  basoetta: '#1E3A8A',
  cikarang: '#26BAED',
  rangkasbitung: '#99CA3E',
  tangerang: '#C25F28',
  'tanjung-priok': '#EF509A',
  'north-south': '#CA2047',
  cibubur: '#21409A',
  bekasi: '#006838',
  'lrt-jakarta': '#F97316', // Sementara, menunggu warna resmi LRT Jakarta.
}

const branches: Record<string, string> = { 'cikarang-senen': 'cikarang', nambo: 'bogor' }

export function colorFor(line: { id: string; color?: string }) {
  const key = branches[line.id] ?? line.id
  return railColors[key] ?? line.color ?? '#475569'
}
