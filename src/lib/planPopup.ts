import L from 'leaflet'
import { proposalPopup } from './proposalDetails'
import type { Proposal } from './planned'

function constraints(map: L.Map): L.PopupOptions {
  const { x: w, y: h } = map.getSize()
  const mobile = innerWidth < 760
  const rect = (selector: string) => {
    const el = document.querySelector(selector)
    if (el && getComputedStyle(el).visibility !== 'hidden') return el.getBoundingClientRect()
  }
  const panel = rect('.panel')
  const sheet = rect('.sheet')
  const layers = rect('.layers')
  const tools = rect('.map-tools')
  const left = mobile ? 8 : Math.max(panel?.right ?? 0, sheet?.right ?? 0) + 10
  const top = mobile ? Math.max(panel?.bottom ?? 0, layers?.bottom ?? 0) + 8 : 12
  const bottom = mobile ? h - (sheet?.top ?? h) + 10 : 28
  const right = w - Math.min(mobile ? w : (layers?.left ?? w), tools?.left ?? w) + 8
  return {
    maxWidth: Math.max(100, Math.min(280, Math.floor(w - left - right - 50))),
    maxHeight: Math.max(60, Math.min(340, Math.floor(h - top - bottom - 56))),
    autoPanPaddingTopLeft: [left, top],
    autoPanPaddingBottomRight: [right, bottom],
  }
}

export function planPopup(map: L.Map, makeSpace: () => void) {
  const popup = L.popup({ className: 'plan-popup' })
  const sheet = document.querySelector('.sheet')
  const main = document.querySelector('main')
  const trigger = document.querySelector<HTMLElement>('.layer-title')
  let owner: string | undefined
  let frame = 0
  function refresh() {
    if (!popup.isOpen()) return
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      if (!popup.isOpen()) return
      const focused = document.activeElement
      const restore = focused instanceof HTMLElement && popup.getElement()?.contains(focused)
      Object.assign(popup.options, constraints(map))
      popup.update()
      if (restore) focused.focus({ preventScroll: true })
    })
  }
  const resize = new ResizeObserver(refresh)
  document.querySelectorAll('.sheet,.panel,.layers,.map-tools').forEach((el) => resize.observe(el))
  const observer = new MutationObserver(() => {
    if (
      innerWidth < 760 &&
      (main?.dataset.sheet === 'full' || trigger?.getAttribute('aria-expanded') === 'true')
    )
      popup.remove()
    else refresh()
  })
  if (main) observer.observe(main, { attributes: true, attributeFilter: ['data-sheet', 'class'] })
  if (trigger) observer.observe(trigger, { attributes: true, attributeFilter: ['aria-expanded'] })
  sheet?.addEventListener('transitionend', refresh)
  map.on('resize', refresh)
  popup.on('remove', () => {
    owner = undefined
  })
  return {
    open(key: string, items: Proposal[], at: L.LatLng, keyboard: boolean) {
      if (innerWidth < 760) makeSpace()
      popup.remove()
      owner = key
      const content = proposalPopup(items)
      content.addEventListener('toggle', refresh, true)
      Object.assign(popup.options, constraints(map))
      popup.setLatLng(at).setContent(content).openOn(map)
      const el = popup.getElement()!
      el.onkeydown = (event) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        popup.remove()
        trigger?.focus({ preventScroll: true })
      }
      el.querySelector('.leaflet-popup-close-button')?.setAttribute(
        'aria-label',
        'Tutup informasi jaringan',
      )
      el.setAttribute('role', 'region')
      el.setAttribute('aria-label', 'Informasi jaringan 2045')
      if (keyboard) {
        el.tabIndex = -1
        el.focus({ preventScroll: true })
      }
      refresh()
    },
    close(key: string) {
      if (owner === key) popup.remove()
    },
    destroy() {
      cancelAnimationFrame(frame)
      resize.disconnect()
      observer.disconnect()
      sheet?.removeEventListener('transitionend', refresh)
      map.off('resize', refresh)
      popup.remove()
      popup.off()
    },
  }
}
