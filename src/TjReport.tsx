import { metersText as meters } from './lib/distance'
import { useEffect, useState } from 'react'
import type { Position } from 'geojson'
import { ArrowUpRight } from '@phosphor-icons/react'
import { classifyCoverage } from './lib/coverage'
import { directions } from './lib/directions'
import { slots } from './lib/saw'
import { createTjLoader, tjRadiusM } from './lib/tj'
import { closestPlatform } from './lib/tjPlatform'
import type { TjIndex, TjResult } from './tj-scoring.js'
import type { NearbyZones, TjZoneIndex } from './lib/tjIsochrones'
import { ScoreGauge } from './ScoreGauge'
import { ScoreBreakdown } from './ScoreBreakdown'
import { PeekRegion, PinHeader, PinLocation, RegionRetry } from './PinLocation'

export function useTjData(enabled: boolean) {
  const [load] = useState(createTjLoader)
  const [index, setIndex] = useState<TjIndex | null>()
  useEffect(() => {
    if (!enabled || index !== undefined) return
    let current = true
    load().then(
      value => { if (current) setIndex(value) },
      () => { if (current) setIndex(null) },
    )
    return () => { current = false }
  }, [enabled, index, load])
  return { index, load, retry: () => setIndex(undefined) }
}

export function useTjZones(tj: boolean, index: TjIndex | null | undefined, initialNetwork = false) {
  const [enabled, setEnabled] = useState(initialNetwork)
  const [zones, setZones] = useState<TjZoneIndex | null>()
  const active = tj && enabled
  useEffect(() => {
    if (!active || !index || zones !== undefined) return
    const controller = new AbortController()
    const { signal } = controller
    import('./lib/tjIsochrones')
      .then(module => module.loadTjZones(index, signal, import.meta.env.TJ_ZONES_INTEGRITY))
      .then(value => { if (!signal.aborted) setZones(value) })
      .catch(() => { if (!signal.aborted) setZones(null) })
    return () => controller.abort()
  }, [active, index, zones])
  return {
    enabled: active,
    retry: () => setZones(undefined),
    loading: active && !!index && zones === undefined,
    zones: active ? zones : undefined,
    toggle: () => {
      if (!enabled && zones === null) setZones(undefined)
      setEnabled(!enabled)
    },
  }
}

const tiers = { brt: 'Koridor utama', non_brt: 'Bus pengumpan', transjabodetabek: 'Bus lintas kota' }

function winnerZone(id: string, pin: Position, zones?: TjZoneIndex | null) {
  if (zones === undefined) return 'Zona jalan kaki TJ nonaktif.'
  if (zones === null) return 'Zona halte ini belum bisa diperiksa karena data gagal dimuat.'
  const zone = zones.lookup(id, pin)
  if (zone === undefined) return zones.skipped.has(id)
    ? 'Zona halte ini gagal dibuat. Pemeriksaan bonus di sini memakai jarak garis lurus.'
    : 'Halte ini belum masuk cakupan zona. Pemeriksaan bonus di sini memakai jarak garis lurus.'
  if (zone === null) return 'Pin di luar zona jalan kaki 1,2 km halte ini.'
  return 'Pin masuk zona jalan kaki ' + meters(zone.properties.ringMeters) + ' halte ini.'
}

function TjDetails({ result, index, pin, zones }: {
  result: TjResult; index: TjIndex; pin: Position; zones?: TjZoneIndex | null
}) {
  const { winner, diversity, transit } = result
  const nearest = result.nearestStops[0]
  // The review flag belongs to the winning platform, not every child of its parent.
  const platform = winner && index.clusters.get(winner.cluster_id)?.stops
    .find(s => s.properties.stop_id === winner.stop_id)
  const stop = platform?.properties
  const connection = transit && closestPlatform(index, transit.cluster_id, pin)?.closestStop.properties.stop_name
  const category = winner?.facility_verified_brt ? 'Halte koridor utama'
    : stop?.needs_review ? 'Fasilitas halte belum dikonfirmasi'
    : winner?.boardable_tiers.filter(t => t !== 'brt').map(t => tiers[t]).join(' & ') || tiers.brt
  const corridors = result.brt_main_corridors
  const bonuses = [
    diversity.brt && `${corridors.length} koridor utama (${corridors.join(', ')}) +${diversity.brt}`,
    diversity.non_brt && `${tiers.non_brt} +${diversity.non_brt}`,
    diversity.transjabodetabek && `${tiers.transjabodetabek} +${diversity.transjabodetabek}`,
  ].filter(Boolean)

  return (
    <>
      <section className="score tj-score" aria-live="polite" aria-atomic="true">
        <ScoreGauge score={result.total} />
        <div>
          <h2>TransJakarta saja</h2>
          <span className="tj-estimate">{result.estimate_mode === 'hybrid'
            ? 'Garis lurus · Bonus dengan zona jalan kaki' : 'Jarak garis lurus'}</span>
        </div>
      </section>
      {nearest && (
        <div className="peek-access">
          <span>Terdekat</span><b>{nearest.stop_name}</b><span>{meters(nearest.distanceM)}</span>
          {winner && winner.stop_id !== nearest.stop_id && (
            <><span>Penentu skor</span><b>{winner.stop_name}</b><span>{meters(winner.distanceM)}</span></>
          )}
        </div>
      )}
      <PeekRegion />
      <div className="tj-details">
        <ScoreBreakdown rows={[
          ['Jarak', result.distanceScore, 60],
          ['Keragaman', result.diversityScore, 25],
          ['Transit', result.transitScore, 15],
        ]} />
        <section>
          <h2>Halte penentu skor</h2>
          {winner ? (
            <>
              <div className="tj-line"><b>{winner.stop_name}</b><b>{meters(winner.distanceM)}</b></div>
              {platform && winner.distanceM <= tjRadiusM && (
                <a className="directions" href={directions(pin, [platform.lon, platform.lat], 'walking')}
                  target="_blank" rel="noopener noreferrer">
                  Rute jalan kaki <ArrowUpRight aria-hidden />
                </a>
              )}
              <p>{category} · Bobot {winner.weight.toFixed(2).replace('.', ',')}</p>
              <p>{winnerZone(winner.cluster_id, pin, zones)}</p>
              {result.nearestStops[0] && Math.round(winner.distanceM) > Math.round(result.nearestStops[0].distanceM) && (
                <p><small>Halte ini mendapat poin lebih besar karena dilayani koridor utama.</small></p>
              )}
              {stop?.needs_review && <p className="tj-review">Halte yang menaungi peron ini belum dikonfirmasi.</p>}
            </>
          ) : <p>Tidak ada halte untuk naik dalam 1,2 km.</p>}
        </section>
        <section>
          <h2>Keragaman &amp; transit</h2>
          <p><b>Keragaman ({result.diversityScore}/25)</b><br />
            {bonuses.join(' · ') || 'Belum ada rute pengumpan dalam 800 m atau bus koridor utama dan lintas kota dalam 1 km.'}
          </p>
          <p><b>Transit ({result.transitScore}/15)</b><br />
            {transit ? (
              <>{connection ?? 'Nama halte tidak tersedia'} · Koridor {transit.brt_main_corridors.join(' + ')}
                {transit.points === 8 && ' + ' + transit.boardable_tiers.filter(t => t !== 'brt').map(t => tiers[t]).join(' + ')}
              </>
            ) : 'Belum ada halte koridor utama untuk pindah rute dalam 800 m.'}
          </p>
        </section>
        <section>
          <h2>Tiga halte terdekat{classifyCoverage(pin) === 'distant_land' && ' · garis lurus'}</h2>
          <ol>
            {result.nearestStops.map(item => (
              <li className="tj-line" key={item.stop_id}>
                <div>{item.stop_name}<small>{item.boardable_tiers.map(t => tiers[t]).join(' · ')}</small></div>
                <b>{meters(item.distanceM)}</b>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  )
}

interface Props {
  layer: ReturnType<typeof useTjZones>
  nearby?: NearbyZones
  index: TjIndex | null | undefined
  results: (TjResult | null)[] | null
  retry: () => void
  pins: (Position | null)[]
  active: number
  labels: string[]
  choose: (index: number) => void
  remove: (index: number) => void
}

export function TjReport({ layer, nearby, index, results, retry, pins, active, labels, choose, remove }: Props) {
  if (index === undefined) return <p role="status" className="empty">Memuat halte TransJakarta…</p>
  if (layer.loading) return <p role="status" className="empty">Memuat zona jalan kaki TJ sebelum menghitung skor…</p>
  if (!index || !results) return (
    <div className="tj-error" role="alert">
      <span>Halte TJ gagal dimuat. Periksa koneksi.</span>
      <button onClick={retry}>Coba lagi</button>
    </div>
  )
  const slot = pins[active] ? active : pins.findIndex(Boolean)
  const pin = pins[slot]
  const result = results[slot]
  const paired = pins.length === 2 && pins.every(Boolean)
  const zoneLabel = pins.filter(Boolean).length > 1 ? 'Zona Pin ' + slots[slot] : 'Zona hijau'
  const otherStops = result?.winner && !nearby?.some(h => h.id === result.winner?.cluster_id)
  return (
    <>
      {layer.zones === null && (
        <div className="access-warning tj-error" role="alert">
          <span>Zona TJ gagal dimuat. Skor memakai jarak garis lurus.</span>
          <button onClick={layer.retry}>Coba lagi</button>
        </div>
      )}
      {pins.length > 1 && pins.some(Boolean) && (
        <div className="tj-pins" role="group" aria-label="Pin aktif">
          {pins.map((_, i) => (
            <button key={i} aria-pressed={i === active} onClick={() => choose(i)}
              aria-label={'Pin ' + slots[i]} title={labels[i] || 'Pin ' + slots[i]}>
              {slots[i]} <b>{results[i]?.total ?? '–'}</b>
            </button>
          ))}
        </div>
      )}
      {paired && (
        <>
          <div className="tj-locations">
            {pins.map((point, i) => point && <PinLocation key={i} point={point} index={i} paired />)}
          </div>
          <RegionRetry />
        </>
      )}
      {result && pin ? (
        <>
          <PinHeader index={slot} point={paired ? undefined : pin} remove={() => remove(slot)} />
          <TjDetails index={index} result={result} pin={pin} zones={layer.zones} />
        </>
      ) : <p className="empty">Pilih lokasi di peta untuk melihat skor TransJakarta.</p>}
      <section className="tj-zones">
        <button role="switch" aria-checked={layer.enabled} onClick={layer.toggle}>
          Zona jalan kaki TJ
          <span className="switch" aria-hidden><i /></span>
        </button>
        <p role="status">
          {!layer.enabled ? 'Aktifkan untuk memeriksa bonus keragaman dan transit lewat jaringan jalan.'
            : layer.zones === null ? 'Zona belum tersedia. Skor memakai jarak garis lurus.'
            : !pin ? 'Pilih lokasi untuk melihat zona di sekitar pin.'
            : !nearby?.length ? 'Tidak ada zona TJ dalam radius 1,2 km dari pin.'
            : <>{zoneLabel} di peta menunjukkan jangkauan {nearby.map(h => h.zoneName).join(', ')}.
              {otherStops && ' Zona ini milik halte lain.'} Batas zona 800 m, 1 km dan 1,2 km.</>}
        </p>
      </section>
      <p className="tj-note">Jarak lurus belum memperhitungkan penghalang jalan. Skor tidak mencakup rel,
        Mikrotrans (kode rute <code>JAK</code>), atau angkutan lokal Bodetabek seperti BisKita.</p>
    </>
  )
}

export function TjMethod() {
  return (
    <>
      <h3>TransJakarta saja</h3>
      <p>Skor memakai 105 rute dan seluruh hari operasi. Beberapa halte hanya dilayani pada akhir pekan.
        Titik yang hanya melayani penumpang turun tidak memberi poin.</p>
      <h3>Jarak · 60 poin</h3>
      <p>Poin turun secara linear dari 60 di halte hingga 0 pada 1,2 km. Bobot 1,00 berlaku di halte
        koridor utama 1–14 tempat penumpang bisa naik, termasuk peron lain di halte yang sama.
        Titik lain berbobot 0,60. Hanya nilai tertinggi yang dihitung.</p>
      <p>Lingkaran menandai batas 1,2 km. Garis utuh berwarna pin menuju halte dengan poin jarak
        tertinggi. Garis putus-putus menunjukkan pilihan lain. Garis abu-abu hanya menunjukkan arah
        ke halte di luar batas. Jika semua halte di luar batas, garis utuh menuju halte terdekat.</p>
      <h3>Keragaman · 25 poin</h3>
      <p>Dalam 1 km, satu koridor utama memberi 12 poin, dua atau lebih memberi 15 poin.
        Bus lintas kota menambah 5 poin dalam 1 km dan bus pengumpan menambah 5 poin dalam 800 m.</p>
      <h3>Transit · 15 poin</h3>
      <p>Dalam 800 m, dua koridor utama pada satu halte memberi 15 poin. Satu koridor utama
        bersama bus pengumpan atau bus lintas kota memberi 8 poin. Hanya satu lokasi terbaik yang dihitung.</p>
      <p>Jarak lurus tidak mengukur rute jalan kaki. Bobot fasilitas tidak menunjukkan frekuensi bus.
        Poin jarak dan urutan halte selalu memakai jarak lurus.</p>
      <h3>Zona jalan kaki TJ</h3>
      <p>Jika zona aktif dan tersedia, pin juga harus masuk zona 800 m atau 1 km untuk memperoleh
        bonus yang sesuai. Halte lain tetap memakai jarak lurus. Peta menampilkan hingga tiga
        kelompok halte terdekat dalam radius 1,2 km dari tiap pin. Semua kelompok halte yang memiliki zona
        ikut dalam pemeriksaan bonus. Data jalan © OpenStreetMap contributors, ODbL 1.0.</p>
    </>
  )
}
