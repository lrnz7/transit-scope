export function ScoreGauge({ score }: { score: number }) {
  return (
    <div className="gauge">
      <svg width="94" height="94" viewBox="0 0 100 100" aria-hidden>
        <circle cx="50" cy="50" r="45" fill="none" stroke="#d7e5fe" strokeWidth="8" />
        <circle
          cx="50"
          cy="50"
          r="45"
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
          pathLength="100"
          strokeDasharray="100"
          strokeDashoffset={100 - score}
          strokeLinecap={score ? 'round' : 'butt'}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <strong>{score}</strong>
      <small>/100</small>
    </div>
  )
}
