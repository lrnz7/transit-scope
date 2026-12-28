import type { CSSProperties } from 'react'

type ScoreRow = [label: string, points: number, maximum: number]

export function ScoreBreakdown({ rows }: { rows: ScoreRow[] }) {
  return (
    <dl className="breakdown">
      {rows.map(([label, points, maximum]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            <b>{points.toLocaleString('id-ID', { maximumFractionDigits: 2 })}</b> / {maximum}
            <span className="score-track" aria-hidden>
              <span style={{ '--ratio': points / maximum } as CSSProperties} />
            </span>
          </dd>
        </div>
      ))}
    </dl>
  )
}
