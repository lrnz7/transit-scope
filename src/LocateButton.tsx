import { NavigationArrow } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import type { Position } from 'geojson'
import { mapBounds } from './lib/geocoding'

export function LocateButton({ place }: { place: (point: Position, fly: boolean) => void }) {
  const [message, notify] = useState('')
  const [busy, setBusy] = useState(false)
  const request = useRef(0)
  useEffect(() => {
    setBusy(false)
    return () => {
      request.current++
    }
  }, [place])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => notify(''), 6000)
    return () => clearTimeout(timer)
  }, [message])

  function locate() {
    if (!navigator.geolocation)
      return notify('Lokasi tidak tersedia. Gunakan HTTPS dan periksa dukungan browser.')
    const id = ++request.current
    setBusy(true)
    notify('')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (id !== request.current) return
        setBusy(false)
        const { longitude: x, latitude: y, accuracy } = coords
        const [[south, west], [north, east]] = mapBounds
        if (!(x >= west && x <= east && y >= south && y <= north))
          return notify('Lokasi berada di luar cakupan peta.')
        place([x, y], true)
        notify('Perkiraan akurasi lokasi ±' + Math.ceil(accuracy).toLocaleString('id-ID') + ' m.')
      },
      (error) => {
        if (id !== request.current) return
        setBusy(false)
        notify(
          error.code === 1
            ? 'Izin lokasi ditolak. Izinkan akses lokasi di browser.'
            : error.code === 3
              ? 'Waktu pencarian lokasi habis. Coba lagi.'
              : 'Lokasi tidak tersedia. Periksa layanan lokasi perangkat.',
        )
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    )
  }
  return (
    <>
      <button
        className="surface locate"
        aria-label="Posisi Saat Ini"
        title="Posisi Saat Ini"
        disabled={busy}
        onClick={locate}
      >
        <NavigationArrow />
      </button>
      <div className="location-status surface" role="status">
        {busy ? 'Mencari posisi…' : message}
      </div>
    </>
  )
}
