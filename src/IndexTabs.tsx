import { useRef, useState, type PointerEvent } from 'react'
import type { IndexTab } from './AccessIndex'

const tabs: IndexTab[] = ['Transit', 'Tol', 'Gabungan']

export function IndexTabs({ value, onChange }: { value: IndexTab; onChange: (tab: IndexTab) => void }) {
  const gesture = useRef({ id: -1, start: 0, left: 0, step: 1, moved: false })
  const [preview, setPreview] = useState<number | null>(null)
  const active = tabs.indexOf(value)

  function track(e: PointerEvent<HTMLDivElement>) {
    const drag = gesture.current
    if (drag.id !== e.pointerId) return
    if (Math.abs(e.clientX - drag.start) >= 6) drag.moved = true
    const position = Math.max(0, Math.min(2, (e.clientX - drag.left) / drag.step - 0.5))
    if (e.type === 'pointermove') {
      if (drag.moved) setPreview(position)
      return
    }
    drag.id = -1
    setPreview(null)
    if (e.type !== 'pointerup') drag.moved = true
    else if (drag.moved && Math.round(position) !== active) onChange(tabs[Math.round(position)])
  }

  return (
    <div className="index-tabs" role="group" aria-label="Indeks akses"
      onPointerMove={track} onPointerUp={track} onPointerCancel={track}
      onLostPointerCapture={track} onPointerLeave={track}>
      {tabs.map((name, i) => (
        <button key={name} type="button" aria-pressed={i === active}
          onPointerDown={e => {
            if (!e.isPrimary || e.button !== 0) return
            const { left, width } = e.currentTarget.parentElement!.getBoundingClientRect()
            gesture.current = { id: e.pointerId, start: e.clientX, left, step: width / 3, moved: false }
            try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* pointerleave cancels */ }
          }}
          onClick={e => {
            if (!gesture.current.moved || !e.detail) onChange(name)
          }}
          onKeyDown={e => {
            if (e.altKey || e.ctrlKey || e.metaKey) return
            const next = e.key === 'Home' ? 0 : e.key === 'End' ? 2 :
              e.key === 'ArrowLeft' ? (i + 2) % 3 : e.key === 'ArrowRight' ? (i + 1) % 3 : null
            if (next === null) return
            e.preventDefault()
            e.currentTarget.parentElement!.querySelectorAll('button')[next].focus()
            onChange(tabs[next])
          }}
        >{name === 'Gabungan' ? 'Kereta + Tol' : name}</button>
      ))}
      <span aria-hidden style={{
        transform: `translateX(${(preview ?? active) * 100}%)`,
        transition: preview === null ? undefined : 'none',
      }} />
    </div>
  )
}
