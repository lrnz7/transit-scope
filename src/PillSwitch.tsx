import type { Icon } from '@phosphor-icons/react'
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

type Option = { label: string; icon?: Icon; ariaLabel?: string; disabled?: boolean; title?: string }
type Gesture = { id: number; start: number; initial: number; travel: number }
type Props = {
  className: 'mode-picker' | 'score-mode' | 'base-picker'
  label: string
  options: [Option, Option]
  value: boolean
  onChange: (right: boolean) => void
}

export function PillSwitch({ className, label, options, value, onChange }: Props) {
  const gesture = useRef<Gesture | null>(null)
  const didDrag = useRef(false)
  const [position, setPosition] = useState<number | null>(null)
  const p = position ?? Number(value)
  const clip = `inset(0 ${(1 - p) * 50}% 0 ${p * 50}% round 9999px)`

  function start(e: PointerEvent<HTMLButtonElement>, active: boolean) {
    if (!e.isPrimary || e.button !== 0 || gesture.current || options.some(option => option.disabled)) return
    const { left, width } = e.currentTarget.parentElement!.getBoundingClientRect()
    const travel = width / 2
    // Keep the grab offset on the active pill. Elsewhere, centre it under the pointer.
    const initial = active ? Number(value) : (e.clientX - left) / travel - 0.5
    gesture.current = { id: e.pointerId, start: e.clientX, initial, travel }
    didDrag.current = false
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Without capture the inner track handles moves until the pointer leaves.
    }
  }

  function track(e: PointerEvent<HTMLDivElement>) {
    const drag = gesture.current
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.start
    if (Math.abs(dx) >= 6) didDrag.current = true
    if (e.type === 'pointerup') gesture.current = null
    if (!didDrag.current) return

    const progress = Math.max(0, Math.min(1, drag.initial + dx / drag.travel))
    if (e.type === 'pointermove') {
      setPosition(progress)
    } else {
      setPosition(null)
      const right = progress >= 0.5
      if (right !== value) onChange(right)
    }
  }

  function cancel(e: PointerEvent<HTMLDivElement>) {
    if (gesture.current?.id !== e.pointerId) return
    gesture.current = null
    didDrag.current = true
    setPosition(null)
  }

  function navigate(e: KeyboardEvent<HTMLDivElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const right = e.key === 'ArrowRight' || e.key === 'End'
    if (!right && e.key !== 'ArrowLeft' && e.key !== 'Home') return
    e.preventDefault()
    if (options[Number(right)].disabled) return
    e.currentTarget.querySelectorAll('button')[Number(right)].focus()
    onChange(right)
  }

  const labels = options.map(({ icon: Icon, label }) => (
    <span key={label} className="pill-label">
      {Icon && <Icon weight="bold" size={18} aria-hidden />}
      {label}
    </span>
  ))
  return (
    <div className={'pill-switch ' + className} role="group" aria-label={label}>
      <div
        className="pill-inner"
        data-dragging={position !== null}
        onPointerMove={track}
        onPointerUp={track}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        onPointerLeave={cancel}
        onKeyDown={navigate}
      >
        {options.map((option, i) => (
          <button
            key={option.label}
            type="button"
            disabled={option.disabled}
            title={option.title}
            aria-label={option.ariaLabel}
            aria-pressed={i === Number(value)}
            onPointerDown={e => start(e, i === Number(value))}
            onClick={e => {
              if (!didDrag.current || !e.detail) onChange(i === 1)
            }}
          >
            {labels[i]}
          </button>
        ))}
        <span className="pill-thumb" aria-hidden style={{ transform: `translateX(${p * 100}%)` }} />
        <div className="pill-overlay" aria-hidden style={{ clipPath: clip, WebkitClipPath: clip }}>
          {labels}
        </div>
      </div>
    </div>
  )
}
