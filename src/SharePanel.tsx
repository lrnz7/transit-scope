import { inArea, outsideMessage } from './lib/coverage'
import { useEffect, useMemo, useRef, useState } from 'react'
import { X } from '@phosphor-icons/react'
import type { Position } from 'geojson'
import type { AdminData } from './lib/adminBoundaries'
import type { TjIndex } from './tj-scoring.js'
import { loadStations } from './lib/network'
import { slots, type Gate } from './lib/saw'
import { buildSummary, partnerFacts, type Source } from './lib/compare/buildSummary'
import { encodeShareUrl } from './lib/compare/shareUrl'
import { formatWhatsapp } from './lib/compare/formatWhatsapp'
import './share.css'

interface Props {
  source: Source
  points: (Position | null)[]
  labels: string[]
  gates?: Gate[] | null
  boundaries?: AdminData
  boundariesLoading: boolean
  loadTj: () => Promise<TjIndex>
  close: () => void
}

function canSharePng(file: File) {
  try {
    return window.matchMedia('(pointer: coarse)').matches &&
      typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })
  } catch {
    return false
  }
}

function download(file: File) {
  const link = document.createElement('a')
  link.download = file.name
  link.href = URL.createObjectURL(file)
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}

export function SharePanel(props: Props) {
  if (props.points.some(point => point && !inArea(point))) return <p role="alert">{outsideMessage}</p>
  return <ShareDialog {...props} />
}

function ShareDialog({ source, points, labels, gates, loadTj, close, boundaries, boundariesLoading }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [other, setOther] = useState<ReturnType<typeof partnerFacts> | null>()
  const road = 'rows' in source
  const [message, setMessage] = useState('')
  const [manual, setManual] = useState('')
  const [card, setCard] = useState<{ snapshot: ReturnType<typeof buildSummary>; file: File | null }>()
  const [attempt, setAttempt] = useState(0)
  const locations = useMemo(() => points.flatMap((point, index) => point ? [{ point, index }] : []), [points])
  const [picked, setPicked] = useState(() => locations.slice(0, 3).map(l => l.index))

  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  useEffect(() => {
    if (road) return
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
  }, [road, source.mode, locations, loadTj])

  const selected = useMemo(() => locations.map(({ point, index }, i) => ({
    point, index, label: labels[index] ?? '', other: other?.[i],
  })).filter(l => picked.includes(l.index)), [locations, labels, other, picked])
  const snapshot = useMemo(() => buildSummary(source, selected), [source, selected])
  const { title, verdict, rows, winners, pins, caveats } = snapshot
  const url = encodeShareUrl(location.href, {
    mode: source.mode, pins: selected,
    w: source.mode === 'tj' ? (source.zones ? 'network' : 'direct') : undefined,
    filters: source.mode !== 'tj' ? source.filters : undefined,
    percent: road ? source.percent : undefined,
  })

  // Web Share needs a fresh user gesture. Finish the asynchronous work before the tap.
  useEffect(() => {
    if (!road && (other === undefined || (pins.length === 1 && boundariesLoading))) return
    let current = true
    import('./lib/compare/receipt/renderPng')
      .then(module => module.renderPng(snapshot, gates ?? [], boundaries))
      .then(file => {
        if (current) setCard({ snapshot, file })
      })
      .catch(() => { if (current) setCard({ snapshot, file: null }) })
    return () => { current = false }
  }, [snapshot, gates, attempt, other, road, boundaries, boundariesLoading, pins.length])
  const file = card?.snapshot === snapshot ? card.file : undefined

  function downloadPng() {
    if (!file) {
      setCard(undefined)
      setAttempt(n => n + 1)
      return
    }
    setManual('')
    download(file)
    setMessage('Unduhan kartu dimulai.')
  }

  async function sharePng() {
    if (!file || !canSharePng(file)) return downloadPng()
    setMessage('')
    setManual('')
    try {
      await navigator.share({ files: [file] })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      downloadPng()
    }
  }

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
          <legend>Pilih 1–3 dari {locations.length} pin untuk dibagikan.</legend>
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
          <p>Lepas satu untuk mengganti. Urutan baru mulai A.</p>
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
        {!road && other === undefined && <p role="status">Mencari {source.mode === 'tj' ? 'stasiun' : 'halte'} terdekat…</p>}
        {other === null && <p>Data {source.mode === 'tj' ? 'rel' : 'TJ'} belum tersedia. Buka lagi panel ini untuk mencoba ulang.</p>}
        <p className="share-notes">{caveats.join(' ')}</p>
        <p className="share-privacy">Tautan memuat koordinat dan nama pin.</p>
        {manual && <label className="share-manual">Salin manual
          <textarea autoFocus readOnly value={manual} onFocus={event => event.target.select()} />
        </label>}
      </div>
      <p role="status" className="share-feedback">{message}</p>
      <div className="share-actions">
        <button onClick={() => copy(url, 'Link')}>Salin Link</button>
        <button onClick={() => copy(formatWhatsapp(snapshot, url), 'Teks WA')}>Salin Teks WA</button>
        <button disabled={file === undefined} onClick={downloadPng}>
          {file === undefined ? 'Menyiapkan kartu…' : file === null ? 'Gagal membuat kartu. Coba lagi' : 'Unduh PNG'}
        </button>
        {file && canSharePng(file) && <button onClick={sharePng}>Bagikan PNG</button>}
      </div>
    </dialog>
  )
}
