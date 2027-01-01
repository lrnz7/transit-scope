import { useEffect, useRef, useState } from 'react'
import {
  ArrowsLeftRight,
  DownloadSimple,
  MapPin,
  PencilSimple,
  Trash,
  UploadSimple,
  X,
} from '@phosphor-icons/react'
import {
  checkBackupSize,
  deleteFavorite,
  exportBackup,
  importBackup,
  listFavorites,
  nameLimit,
  renameFavorite,
  saveFavorite,
  type Favorite,
  type Locations,
} from './lib/storage'

type View =
  | { page: 'list' }
  | { page: 'save'; locations: Locations }
  | { page: 'rename' | 'delete'; item: Favorite }

interface Props {
  onSave: () => void
  initial: View
  close: () => void
  restore: (item: Favorite) => void
}

function message(error: unknown) {
  if (error instanceof SyntaxError)
    return 'Cadangan tidak terbaca. Pilih berkas Jangkau yang utuh.'
  if (error instanceof RangeError) return error.message
  if (error instanceof DOMException && error.name === 'QuotaExceededError')
    return 'Ruang penyimpanan penuh. Kosongkan ruang lalu coba lagi.'
  return 'Favorit tidak dapat diakses. Periksa izin penyimpanan situs dan coba lagi.'
}

export function Favorites({ initial, close, restore, onSave }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const [view, setView] = useState(initial)
  const [items, setItems] = useState<Favorite[] | null>(null)
  const [skipped, setSkipped] = useState(0)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const title = {
    list: 'Favorit',
    save: 'Simpan ke Favorit',
    rename: 'Ganti nama',
    delete: 'Hapus favorit?',
  }[view.page]

  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  useEffect(() => {
    const el = dialog.current!
    el.scrollTop = 0
    const target = el.querySelector('input[type=text]') ?? el.querySelector('h2')
    if (target instanceof HTMLElement) target.focus()
  }, [view])
  useEffect(() => {
    if (initial.page === 'list') {
      listFavorites(setSkipped)
        .then(setItems)
        .catch((err) => setError(message(err)))
    }
  }, [initial.page])

  function go(next: View) {
    setError('')
    setNotice('')
    setView(next)
  }

  async function run(action: () => Promise<string>) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const status = await action()
      setItems(await listFavorites(setSkipped))
      setNotice(status)
      setView({ page: 'list' })
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  async function download() {
    let invalid = 0
    const json = await exportBackup(count => {
      invalid = count
      setSkipped(count)
    })
    if (invalid && !window.confirm(invalid + ' favorit tidak valid akan dilewati. Tetap unduh cadangan?'))
      return 'Unduhan cadangan dibatalkan.'
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const link = document.createElement('a')
    link.download = 'jangkau-favorit.json'
    link.href = url
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
    return 'Periksa unduhan jangkau-favorit.json.'
  }

  return (
    <dialog
      className={'favorites ' + view.page}
      ref={dialog}
      aria-labelledby="favorites-title"
      onClose={close}
      onCancel={(e) => {
        if (busy) e.preventDefault()
      }}
      onClick={(e) => {
        if (!busy && e.target === dialog.current) dialog.current.close()
      }}
    >
      <article>
        <div className="row">
          <h2 tabIndex={-1} id="favorites-title">
            {title}
          </h2>
          <button
            disabled={busy}
            aria-label="Tutup Favorit"
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {view.page === 'list' ? (
          <>
            <p>
              Favorit tersimpan di browser ini. Unduh cadangan sebelum menghapus data situs atau
              berpindah perangkat.
            </p>
            {skipped > 0 && <p role="alert">{skipped} favorit tidak valid dan tidak disertakan dalam cadangan.</p>}
            <div className="backup-actions">
              <button disabled={busy || !items?.length} onClick={() => run(download)}>
                <DownloadSimple />
                Unduh cadangan
              </button>
              <button disabled={busy} onClick={() => file.current?.click()}>
                <UploadSimple />
                Pulihkan cadangan
              </button>
              <input
                hidden
                ref={file}
                type="file"
                aria-label="Pilih berkas cadangan"
                accept=".json,application/json"
                onChange={(e) => {
                  const backup = e.target.files?.[0]
                  e.target.value = ''
                  if (backup)
                    run(async () => {
                      checkBackupSize(backup.size)
                      const { added, skipped } = await importBackup(await backup.text())
                      return (
                        added + ' favorit ditambahkan. ' + skipped + ' sudah tersimpan dan dilewati.'
                      )
                    })
                }}
              />
            </div>
            <small>
              Saat dipulihkan, cadangan tidak menimpa favorit yang sudah ada.
              Berkas ini berisi koordinat pribadi.
            </small>
            {items === null ? (
              error ? (
                <button onClick={() => run(async () => '')}>Coba lagi</button>
              ) : (
                <p role="status">Memuat favorit…</p>
              )
            ) : items.length === 0 ? (
              <p className="empty">
                Belum ada favorit. Buka laporan lokasi dan pilih Simpan ke Favorit. Di ponsel, tarik
                panel bawah ke atas untuk membuka laporan.
              </p>
            ) : (
              <ul>
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      className="open-favorite"
                      disabled={busy}
                      onClick={() => {
                        restore(item)
                        dialog.current?.close()
                      }}
                    >
                      {item.b ? <ArrowsLeftRight aria-hidden /> : <MapPin aria-hidden />}
                      <span>
                        <b>{item.name}</b>
                        <small>
                          {item.b
                            ? 'Bandingkan · ' + (2 + (item.extra?.length ?? 0)) + ' pin'
                            : 'Satu lokasi · Pin A'}
                        </small>
                      </span>
                    </button>
                    <button
                      aria-label={'Ganti nama ' + item.name}
                      disabled={busy}
                      onClick={() => go({ page: 'rename', item })}
                    >
                      <PencilSimple />
                    </button>
                    <button
                      aria-label={'Hapus ' + item.name}
                      disabled={busy}
                      onClick={() => go({ page: 'delete', item })}
                    >
                      <Trash />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const data = new FormData(e.currentTarget)
              const name = String(data.get('name') ?? '')
              run(async () => {
                if (view.page === 'delete') {
                  await deleteFavorite(view.item.id)
                  return 'Favorit dihapus.'
                }
                if (view.page === 'save') {
                  await saveFavorite(name, view.locations)
                  onSave()
                } else await renameFavorite(view.item.id, name)
                return view.page === 'save' ? 'Favorit tersimpan.' : 'Nama favorit diperbarui.'
              })
            }}
          >
            {view.page === 'delete' ? (
              <p>
                Hapus <b>{view.item.name}</b> dari browser ini? Tindakan ini tidak bisa dibatalkan.
              </p>
            ) : (
              <>
                {view.page === 'save' && (
                  <p>
                    {view.locations.b
                      ? 'Bandingkan · ' + (2 + (view.locations.extra?.length ?? 0)) + ' pin'
                      : 'Satu lokasi · Pin A'}{' '}
                    · {view.locations.modes.join(', ')}
                  </p>
                )}
                <label htmlFor="favorite-name">Nama favorit</label>
                <input
                  name="name"
                  id="favorite-name"
                  type="text"
                  maxLength={nameLimit}
                  required
                  defaultValue={view.page === 'rename' ? view.item.name : ''}
                  autoComplete="off"
                />
              </>
            )}
            <div className="form-actions">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  view.page === 'save' ? dialog.current?.close() : go({ page: 'list' })
                }
              >
                Batal
              </button>
              <button
                className={view.page === 'delete' ? 'danger' : 'primary'}
                type="submit"
                disabled={busy}
              >
                {view.page === 'delete' ? 'Hapus' : 'Simpan'}
              </button>
            </div>
          </form>
        )}
      </article>
    </dialog>
  )
}
