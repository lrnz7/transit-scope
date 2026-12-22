import { colorFor } from './lib/railColors'

const silhouettes: Record<string, string> = {
  bus: 'M5 2h14q2 0 2 3v3h2v5h-2v7h-2v2h-3v-2H8v2H5v-2H3v-7H1V8h2V5q0-3 2-3zm3 2v2h8V4zM5 8v6h14V8zm1 8v2h3v-2zm9 0v2h3v-2z',
  KRL: 'M6 1h12l-4 4h3q3 0 3 3v9q0 2-3 2H7q-3 0-3-2V8q0-3 3-3h3zm4 1.5 2 2 2-2zM6 8v5h5V8zm7 0v5h5V8zM6 15v2h3v-2zm9 0v2h3v-2zM8 20h8l3 3h-3l-1-1H9l-1 1H5z',
  MRT: 'M3 3h5c5 0 8 3 11 8l3 5q2 4-3 4H3zm2 3v6h11q-4-6-9-6zm9 9 2 2h4l-1-2zM4 21h16v2H4z',
  'LRT Jabodebek':
    'M12 2q9 0 9 8v6l-4 5H7l-4-5v-6q0-8 9-8zM6 8l1 5q5 2 10 0l1-5q-6-3-12 0zm0 8 2 2h2v-1zm12 0-4 1v1h2z',
  'LRT Jakarta':
    'M8 1h8v2H8zM6 4h12l1 13-3 3H8l-3-3zm2 3v7h3V7zm5 0v7h3V7zm-3 9v2h4v-2zM8 21h8l2 2H6z',
}

export function ModeIcon({ line }: { line: { id: string; mode: string; color?: string } }) {
  return (
    <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill={colorFor(line)}>
      <path fillRule="evenodd" d={silhouettes[line.mode] ?? 'M4 10h16v4H4z'} />
    </svg>
  )
}
