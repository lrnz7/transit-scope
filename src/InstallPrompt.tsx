import { useEffect, useState } from 'react'
import { dismissed, installPlatform, rememberDismissal } from './lib/installPrompt'

interface InstallEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function useInstallPrompt(eligible: boolean) {
  const [ready, setReady] = useState(false)
  const [closed, setClosed] = useState(() => dismissed(window))
  const [event, setEvent] = useState<InstallEvent | null>(null)
  const [mobile, setMobile] = useState(() => matchMedia('(width < 760px)').matches)

  useEffect(() => {
    if (eligible) setReady(true)
  }, [eligible])

  useEffect(() => {
    const standalone = matchMedia('(display-mode: standalone)')
    const narrow = matchMedia('(width < 760px)')
    const resize = () => setMobile(narrow.matches)
    function installed() {
      setEvent(null)
      setClosed(true)
    }
    function capture(e: Event) {
      e.preventDefault()
      setEvent(e as InstallEvent)
    }
    if (closed) return
    window.addEventListener('beforeinstallprompt', capture)
    window.addEventListener('appinstalled', installed)
    standalone.addEventListener('change', installed)
    narrow.addEventListener('change', resize)
    return () => {
      window.removeEventListener('beforeinstallprompt', capture)
      window.removeEventListener('appinstalled', installed)
      standalone.removeEventListener('change', installed)
      narrow.removeEventListener('change', resize)
    }
  }, [closed])

  const platform = installPlatform(navigator.userAgent, navigator.maxTouchPoints, !!event,
    matchMedia('(display-mode: standalone)').matches, (navigator as Navigator & { standalone?: boolean }).standalone)
  if (!ready || closed || !platform) return null
  const ios = platform === 'ios'
  const desktop = !ios && !mobile && !/Android/.test(navigator.userAgent)

  function dismiss() {
    setClosed(true)
    setEvent(null)
    rememberDismissal(window)
  }

  async function install() {
    if (!event) return
    setEvent(null)
    setClosed(true)
    try {
      await event.prompt()
      if ((await event.userChoice).outcome === 'dismissed') rememberDismissal(window)
    } catch {
      // A browser can revoke a one-use prompt before the click.
    }
  }

  return (
    <section className="install-strip" aria-label="Pintasan Jangkau">
      <strong>{desktop ? 'Buka Jangkau tanpa tab browser.' : 'Taruh Jangkau di layar utama.'}</strong>
      <p>{ios ? 'Ketuk ikon Bagikan di bawah, lalu pilih Tambah ke Layar Utama.'
        : desktop ? 'Taruh di desktop atau taskbar biar area peta lebih lega.'
        : 'Biar gak nyari link ulang pas lagi cek akses rumah atau kos.'}</p>
      <div>
        {event && <button onClick={install}>{desktop ? 'Simpan ke desktop' : 'Tambah pintasan'}</button>}
        <button onClick={dismiss}>{ios ? 'Oke, paham' : desktop ? 'Lewati' : 'Nanti'}</button>
      </div>
    </section>
  )
}
