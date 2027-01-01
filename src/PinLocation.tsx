import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { MapPin, X } from '@phosphor-icons/react'
import { slots } from './lib/saw'
import type { Position } from 'geojson'
import type { AdminRegion } from './lib/adminBoundaries'
import { pinCoordinates } from './lib/pinCoordinates'

type Locations = {
  regions: (string | undefined)[]
  districts: (AdminRegion | null | undefined)[]
  highlighted?: number
  toggle: (region: AdminRegion, trigger: HTMLButtonElement) => void
  lookupFailed: boolean
  retry: () => void
}

export const PinLocations = createContext<Locations | null>(null)

export function RegionRetry() {
  const locations = useContext(PinLocations)
  return locations?.lookupFailed
    ? <button className="region-retry" onClick={locations.retry}>Coba lagi</button>
    : null
}

function RegionChip({ index }: { index: number }) {
  const locations = useContext(PinLocations)
  const region = locations?.districts[index]
  const text = locations?.regions[index] ?? (locations?.lookupFailed ? 'Wilayah belum termuat' : 'Memuat wilayah…')
  if (!locations || !region) return text
  return (
    <button type="button" className="region-chip" aria-pressed={locations.highlighted === region.osm_id}
      onClick={event => locations.toggle(region, event.currentTarget)}>
      {text}
    </button>
  )
}

export function PeekRegion() {
  return (
    <div className="peek-region" aria-live="polite">
      <RegionChip index={0} />
      <RegionRetry />
    </div>
  )
}

function Coordinates({ text, slot }: { text: string; slot: string }) {
  const [message, setMessage] = useState('')
  const value = useRef<HTMLSpanElement>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setMessage('Tersalin')
    } catch {
      const range = document.createRange()
      const selection = window.getSelection()
      if (value.current && selection) {
        range.selectNodeContents(value.current)
        selection.removeAllRanges()
        selection.addRange(range)
      }
      setMessage('Gagal')
    }
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMessage(''), 2200)
  }

  return (
    <span className="pin-coordinates">
      <span ref={value}>{text}</span>
      <button type="button" aria-label={'Salin koordinat Pin ' + slot} onClick={copy}>
        <span aria-live="polite">{message || 'Salin'}</span>
      </button>
    </span>
  )
}

export function PinLocation({ point, index, paired = false }: { point: Position; index: number; paired?: boolean }) {
  const text = pinCoordinates(point)
  return (
    <span className="pin-location" id={'location-' + index}>
      <span className="pin-region" aria-live="polite">
        <RegionChip index={index} />
      </span>
      {!paired && <RegionRetry />}
      <Coordinates key={text} text={text} slot={slots[index]} />
    </span>
  )
}

export function PinHeader({ index, point, remove, access, children }: {
  index: number
  access?: boolean
  point?: Position
  remove?: () => void
  children?: ReactNode
}) {
  return (
    <div className={'row pin-info' + (access ? ' access-pin' : '')}>
      <MapPin size={21} weight="fill" aria-hidden />
      <b>Pin {slots[index]}</b>
      {children}
      {remove && <button className="remove-pin" aria-label={'Hapus Pin ' + slots[index]} onClick={remove}>
        <X />
      </button>}
      {point && <PinLocation point={point} index={index} />}
    </div>
  )
}
