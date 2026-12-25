import { useEffect, useMemo, useRef, useState } from 'react'
import { X } from '@phosphor-icons/react'
import type { Position } from 'geojson'
import type { TjIndex } from './tj-scoring.js'
import { loadStations } from './lib/network'
import { slots, type Gate } from './lib/saw'
import { buildSummary, partnerFacts, type Source } from './lib/compare/buildSummary'
import { encodeShareUrl, inArea } from './lib/compare/shareUrl'
import { formatWhatsapp } from './lib/compare/formatWhatsapp'
import './share.css'

interface Props {
  source: Source
  points: (Position | null)[]
  labels: string[]
  gates?: Gate[] | null
  loadTj: () => Promise<TjIndex>
  close: () => void
}

export function SharePanel({ source, points, labels, loadTj, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [other, setOther] = useState<ReturnType<typeof partnerFacts> | null>()
  const [message, setMessage] = useState('')
  const [manual, setManual] = useState('')
  const locations = useMemo(() => points.flatMap((point, index) => point ? [{ point, index }] : []), [points])
  const [picked, setPicked] = useState(() => locations.slice(0, 3).map(l => l.index))

  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  useEffect(() => {
    let current = true
    const timer = setTimeout(() => {
      current = false
      setOther(null)
    }, 4500)
    const request = source.mode === 'tj' ? loadStations() : loadTj()
    request.then(data => {
      if (current) setOther(partnerFacts(locations.map(l => l.point), data))
    }).catch(() => {
      if (current) setOther(null)
    }).finally(() => clearTimeout(timer))
    return () => { current = false; clearTimeout(timer) }
  }, [source.mode, locations, loadTj])

  const selected = locations.map(({ point, index }, i) => ({
    point, index, label: labels[index] ?? '', other: other?.[i],
  })).filter(l => picked.includes(l.index))
  const snapshot = buildSummary(source, selected)
  const { title, verdict, rows, winners, pins, caveats } = snapshot
  const url = pins.every(pin => inArea(pin.point)) ? encodeShareUrl(location.href, {
    mode: source.mode, pins: selected, filters: source.mode === 'rel' ? source.filters : undefined,
  }) : ''

  async function copy(text: string, name: string) {
    setManual('')
    try {
      await navigator.clipboard.writeText(text)
      setMessage(name + ' disalin.')
    } catch {
      setManual(text)
      setMessage('Browser memblokir penyalinan. Pilih teks di bawah lalu salin.')
    }
  }

  return (
    <dialog className="share-panel" ref={dialog} aria-labelledby="share-title" onClose={close}>
      <div className="share-heading">
        <h2 id="share-title">Bagikan · {title}</h2>
        <button aria-label="Tutup panel bagikan" onClick={() => dialog.current?.close()}><X /></button>
      </div>
      <div className="share-body">
        {locations.length > 3 && <fieldset>
          <legend>Pilih hingga 3 dari {locations.length} pin. Hanya pilihan ini yang dibagikan, sesuai urutan peta.</legend>
          <div className="share-picks">
            {locations.map(({ index }) => {
              const on = picked.includes(index)
              return <button key={index} aria-pressed={on} title={labels[index] || slots[index]}
                disabled={on ? picked.length === 1 : picked.length === 3}
                onClick={() => {
                  setPicked(on ? picked.filter(n => n !== index) : [...picked, index])
                  setManual('')
                  setMessage('')
                }}>{slots[index]}</button>
            })}
          </div>
          <p>Lepas satu pilihan untuk menggantinya. Kartu dan tautan memakai urutan baru mulai A.</p>
        </fieldset>}
        <h3>{pins.length === 1 ? pins[0].label : 'Komparasi ' + pins.length + ' lokasi'}</h3>
        <p className="share-verdict">{verdict}</p>
        <table aria-label={'Akses ' + title}>
          <thead><tr><th scope="col">Lokasi</th>{pins.map(p =>
            <th scope="col" key={p.slot}><b>{p.slot}</b>{p.label}</th>)}</tr></thead>
          <tbody>{rows.map(row => {
            const best = winners[row.key]
            return <tr key={row.key}>
              <th scope="row">{row.name}</th>
              {row.values.map((value, i) => {
                const win = best && best.length < pins.length && best.includes(i)
                return <td key={i} className={win ? 'leading' : row.key === 'walk' ? pins[i].zone ? 'zone' : 'direct' : ''}>
                  {win && <span className="sr-only">Unggul, </span>}{value}
                </td>
              })}
            </tr>
          })}</tbody>
        </table>
        {other === undefined && <p role="status">Mencari {source.mode === 'tj' ? 'stasiun' : 'halte'} terdekat…</p>}
        {other === null && <p>Data {source.mode === 'tj' ? 'rel' : 'TJ'} belum tersedia. Buka lagi panel ini untuk mencoba ulang.</p>}
        <p className="share-notes">{caveats.join(' ')}</p>
        {!url && <p role="alert">Pilih lokasi di Jabodetabek untuk menyalin tautan atau teks WA.</p>}
        <p className="share-privacy">Tautan memuat koordinat dan nama pin.</p>
        <p role="status">{message}</p>
        {manual && <textarea aria-label="Salin manual" readOnly value={manual} onFocus={event => event.target.select()} />}
      </div>
      <div className="share-actions">
        <button disabled={!url} onClick={() => copy(url, 'Link')}>Salin Link</button>
        <button disabled={!url} onClick={() => copy(formatWhatsapp(snapshot, url), 'Teks WA')}>Salin Teks WA</button>
      </div>
    </dialog>
  )
}
