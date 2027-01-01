import { useEffect, useRef, useState } from 'react'
import { addressNameLimit, updateAddresses, type AddressAction } from './lib/savedAddresses'

export function AddressDialog({ action, close, onSave }: { onSave: () => void; action: AddressAction; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(action.address.name)
  const [error, setError] = useState('')
  const [lon, lat] = action.address.point
  const saving = action.type === 'save'

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  return (
    <dialog className="favorites" ref={dialog} aria-labelledby="address-title" onClose={close}>
      <article>
        <form onSubmit={async event => {
          event.preventDefault()
          try {
            await updateAddresses({ type: action.type, address: { name, point: [lon, lat] } })
            if (saving) onSave()
            dialog.current?.close()
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal memperbarui alamat.')
          }
        }}>
          <h2 id="address-title">{saving ? 'Simpan alamat' : `Hapus alamat “${name}”?`}</h2>
          <p className="tabular-nums">{lat.toFixed(5)}, {lon.toFixed(5)}</p>
          {saving ? <>
            <label htmlFor="address-name">Nama alamat</label>
            <input id="address-name" type="text" autoComplete="off" required
              maxLength={addressNameLimit} value={name} onChange={e => setName(e.target.value)} />
            <p>Jangkau menyimpan nama dan titik ini di browser Anda. Nama alamat tidak masuk tautan berbagi.</p>
          </> : <p>Pin di peta tetap di tempatnya.</p>}
          {error && <p role="alert">{error}</p>}
          <div className="form-actions">
            <button type="button" onClick={() => dialog.current?.close()}>Batal</button>
            <button className={saving ? 'primary' : 'danger'} type="submit" disabled={!name.trim()}>
              {saving ? 'Simpan alamat' : 'Hapus alamat'}
            </button>
          </div>
        </form>
      </article>
    </dialog>
  )
}
