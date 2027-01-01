import { useLayoutEffect, useRef, type PointerEvent } from 'react'

const stops = ['closed', 'half', 'full'] as const
export type SheetState = (typeof stops)[number]

export function SheetHandle({ state, snap }: { state: SheetState; snap: (state: SheetState) => void }) {
  const handle = useRef<HTMLButtonElement>(null)
  const gesture = useRef({ id: -1, start: 0, initial: 0, half: 0, closed: 0, moved: false })
  const index = stops.indexOf(state)

  useLayoutEffect(() => {
    const body = handle.current?.nextElementSibling
    if (body && state !== 'full') body.scrollTop = 0
  }, [state])

  useLayoutEffect(() => {
    const sheet = handle.current!.parentElement!
    function abort() {
      if (gesture.current.id === -1) return
      gesture.current.id = -1
      gesture.current.moved = true
      sheet.classList.remove('dragging')
      sheet.style.removeProperty('transform')
    }
    window.addEventListener('blur', abort)
    return () => window.removeEventListener('blur', abort)
  }, [])

  function start(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0) return
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { return }
    const sheet = e.currentTarget.parentElement!
    const style = getComputedStyle(sheet)
    const height = sheet.offsetHeight - parseFloat(style.paddingBottom)
    const initial = new DOMMatrix(style.transform).m42
    gesture.current = {
      id: e.pointerId,
      start: e.clientY,
      initial,
      half: height - parseFloat(style.getPropertyValue('--peek')) -
        (parseFloat(style.getPropertyValue('--plan-height')) || 0) -
        (parseFloat(style.getPropertyValue('--install-height')) || 0),
      closed: height - 44,
      moved: false,
    }
  }

  function move(e: PointerEvent<HTMLButtonElement>) {
    if (gesture.current.id !== e.pointerId) return
    const drag = gesture.current
    const delta = e.clientY - drag.start
    if (!drag.moved && Math.abs(delta) < 4) return
    drag.moved = true
    const sheet = e.currentTarget.parentElement!
    sheet.classList.add('dragging')
    sheet.style.transform =
      'translateY(' + Math.max(0, Math.min(drag.closed, drag.initial + delta)) + 'px)'
  }

  function end(e: PointerEvent<HTMLButtonElement>) {
    if (gesture.current.id !== e.pointerId) return
    const sheet = e.currentTarget.parentElement!
    const drag = gesture.current
    drag.id = -1
    if (e.type !== 'pointerup') drag.moved = true
    if (!drag.moved) return
    sheet.classList.remove('dragging')
    sheet.style.removeProperty('transform')
    if (e.type !== 'pointerup') return
    const delta = e.clientY - drag.start
    const y = drag.initial + delta
    const nearest = y < drag.half / 2 ? 2 : y > (drag.half + drag.closed) / 2 ? 0 : 1
    const next = nearest === index && Math.abs(delta) > 48 ? index - Math.sign(delta) : nearest
    snap(stops[next] ?? state)
  }

  return (
    <button
      ref={handle}
      className="grab"
      aria-expanded={state === 'full'}
      aria-label={state === 'full' ? 'Ringkas laporan' : state === 'half' ? 'Buka laporan lengkap' : 'Tampilkan ringkasan'}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
        e.preventDefault()
        snap(stops[index + (e.key === 'ArrowUp' ? 1 : -1)] ?? state)
      }}
      onClick={(e) => {
        if (!gesture.current.moved || !e.detail) snap(state === 'half' ? 'full' : 'half')
      }}
    >
      <i />
    </button>
  )
}
