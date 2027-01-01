"""Exercise the install strip against a production preview without screenshots."""
import os
from playwright.sync_api import expect, sync_playwright
from pins_addresses_ui import URL, button, start

SAFARI = 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1'
MOCK = """() => {
    const e = new Event('beforeinstallprompt', {cancelable: true})
    e.prompt = async () => { window.calls = (window.calls || 0) + 1 }
    e.userChoice = Promise.resolve({outcome: 'dismissed'})
    window.dispatchEvent(e)
}"""
KEY = 'jangkau.install.dismissedAt'


def geometry(page):
    page.evaluate('document.fonts.ready')
    expect(page.locator('.install-strip')).to_be_in_viewport(ratio=1)
    page.wait_for_function("""() => !document.querySelector('.sheet').getAnimations().length""")
    return page.evaluate("""() => {
        const strip = document.querySelector('.install-strip')
        const box = strip.getBoundingClientRect()
        const fits = r => r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth
        const overlaps = r => r.right > box.left && r.left < box.right && r.top < box.bottom && r.bottom > box.top
        const widths = [document.documentElement, document.querySelector('.sheet-body'), strip]
        if (widths.some(n => n.scrollWidth !== n.clientWidth)) throw Error('overflow')
        for (const el of document.querySelectorAll('.map-tools button, .scale-bar, .coverage-note, .index-tabs, .panel header, .grab, .layers')) {
            const r = el.getBoundingClientRect()
            if (!r.height || getComputedStyle(el).visibility === 'hidden') continue
            if (overlaps(r) || !fits(r)) throw Error(el.className + JSON.stringify(r))
        }
        const heights = [...strip.querySelectorAll('button')].map(b => {
            const r = b.getBoundingClientRect()
            if (!fits(r) || r.width < 44 || r.height < 44 ||
                !b.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2))) throw Error(b.textContent)
            return r.height
        })
        return [box.height, heights]
    }""")


def check(browser, w, h, ios, point):
    page, errors = start(browser, w, h)
    if ios:
        page.add_init_script(f"Object.defineProperty(navigator, 'userAgent', {{value: '{SAFARI}'}})")
        page.reload()
        page.locator('.map.leaflet-container').wait_for()
    else:
        page.evaluate(MOCK)
    strip = page.locator('.install-strip')
    expect(strip).to_have_count(0)
    page.goto(URL + '/?m=rel&p=' + point)
    page.locator('.gauge strong').wait_for()
    if not ios:
        expect(strip).to_have_count(0)
        page.evaluate(MOCK)
    expect(strip.locator('button')).to_have_count(1 if ios else 2)
    if point.startswith('-6.467'):
        expect(page.locator('.coverage-note')).to_be_in_viewport(ratio=1)
    print(w, h, 'Safari' if ios else 'Chromium', point, geometry(page))
    button(page, 'Oke, paham' if ios else 'Nanti' if w < 760 else 'Lewati').click()
    expect(strip).to_have_count(0)
    assert page.evaluate('key => Math.abs(Date.now() - Number(localStorage.getItem(key))) < 5000', KEY)
    page.reload()
    page.locator('.gauge strong').wait_for()
    if not ios:
        page.evaluate(MOCK)
    expect(strip).to_have_count(0)
    assert not errors, errors
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
    for width, height in [(390, 844), (320, 568), (1280, 800)]:
        for safari in [False, True]:
            for pin in ['-6.1754,106.8272', '-6.467,107.063']:
                check(browser, width, height, safari, pin)
    page, errors = start(browser, 1280, 800)
    page.goto(URL + '/?m=rel&p=-6.1754,106.8272')
    button(page, 'Bandingkan').click()
    page.evaluate(MOCK)
    button(page, 'Simpan ke desktop').click()
    page.wait_for_function('key => !!localStorage.getItem(key)', arg=KEY)
    assert page.evaluate('window.calls') == 1
    expect(page.locator('.install-strip')).to_have_count(0)
    assert not errors, errors
    page.reload()
    page.evaluate('localStorage.clear()')
    page.goto(URL + '/?m=rel&p=-6.1754,106.8272')
    page.locator('.gauge strong').wait_for()
    page.evaluate(MOCK)
    expect(page.locator('.install-strip')).to_be_visible()
    page.evaluate("window.dispatchEvent(new Event('appinstalled'))")
    page.evaluate(MOCK)
    expect(page.locator('.install-strip')).to_have_count(0)
    assert not errors, errors
    browser.close()
