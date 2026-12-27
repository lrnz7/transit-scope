export function supportsPopover() {
  try {
    if (typeof HTMLElement.prototype.showPopover !== 'function') return false
    document.querySelector(':popover-open')
    return true
  } catch {
    return false
  }
}

export function overlayOpen() {
  return !!document.querySelector('dialog[open]') ||
    (supportsPopover() && !!document.querySelector(':popover-open'))
}
