export const cooldownKey = 'jangkau.install.dismissedAt'
export const cooldown = 30 * 24 * 60 * 60 * 1000

export function dismissed(host: Pick<Window, 'localStorage'>, now = Date.now()) {
  try {
    const time = Number(host.localStorage.getItem(cooldownKey))
    return time > 0 && time <= now && now - time < cooldown
  } catch {
    return false
  }
}

export function rememberDismissal(host: Pick<Window, 'localStorage'>, now = Date.now()) {
  try {
    host.localStorage.setItem(cooldownKey, String(now))
  } catch {
    // The current session still hides the strip when storage is blocked.
  }
}

export function hasAction(comparing: boolean, saved: boolean, scoredCoverage?: string) {
  return comparing || saved || scoredCoverage === 'covered' || scoredCoverage === 'distant_land'
}

export function installPlatform(ua: string, touchPoints: number, promptReady: boolean,
  standalone: boolean, appleStandalone?: boolean) {
  if (standalone || appleStandalone) return null
  if (promptReady) return 'chromium'
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)
  return ios && /Version\/.*Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)
    ? 'ios' : null
}
