"""Exercise rail labels against the local production preview."""
import os

from playwright.sync_api import expect, sync_playwright
from pins_addresses_ui import URL, button, start


def check_layout(page):
    page.wait_for_function("!document.querySelector('.leaflet-marker-pane.moving')")
    assert page.evaluate("""() => {
        const visible = selector => [...document.querySelectorAll(selector)]
          .filter(el => el.offsetWidth && getComputedStyle(el).visibility === 'visible')
          .map(el => el.getBoundingClientRect())
        const labels = visible('.station-tag, .ring-label, .rail-tooltip')
        const obstacles = visible('.sheet, .panel header, .layers, .map-tools, .pin, .station-dot')
        return labels.length > 0 && document.documentElement.scrollWidth <= innerWidth &&
          labels.every((a, i) => a.left >= 0 && a.right <= innerWidth && a.top >= 0 &&
            a.bottom <= innerHeight && [...obstacles, ...labels.slice(i + 1)].every(b =>
              a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom))
    }""")


def check(browser, width, height):
    page, errors = start(browser, width, height)
    touch = width < 760
    tap = page.touchscreen.tap if touch else page.mouse.click
    chosen = page.locator('.chosen .station-tag')
    juanda = button(page, 'Stasiun Juanda')
    expect(juanda).to_be_attached()
    page.evaluate('document.fonts.ready')
    expect(page.locator('.station:not(.hub) .station-tag')).to_have_count(0)
    check_layout(page)
    box = juanda.bounding_box()
    tap(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
    expect(chosen).to_have_text('Juanda')
    if touch:
        expect(page.locator('main')).to_have_attribute('data-sheet', 'half')
    if width == 360:
        page.wait_for_timeout(2700)
    expect(chosen).to_be_visible()
    check_layout(page)
    if touch:
        button(page, 'Buka laporan lengkap').tap()
        expect(page.locator('.inspector .route').first).to_be_visible()
        button(page, 'Ringkas laporan').tap()
        expect(chosen).to_be_visible()
        page.locator('.station-tag').get_by_text('Sawah Besar', exact=True).tap()
        expect(chosen).to_have_text('Sawah Besar')
    tap(44 if touch else width // 2, 135)
    expect(page.locator('.inspector, .pin, .chosen')).to_have_count(0)
    if width == 1280:
        box = juanda.bounding_box()
        page.mouse.move(box['x'] + 12, box['y'] + 70)
        expect(page.locator('.rail-tooltip')).to_contain_text('Bogor Line')
        check_layout(page)
    tap(44 if touch else width // 2, 135)
    expect(page.locator('.pin')).to_have_count(1)
    score = page.locator('.gauge strong').inner_text()
    layers = button(page, 'Lapisan peta')
    toggle = page.get_by_role('switch', name='Label stasiun dan jalur')
    for enabled in (False, True):
        if not toggle.is_visible():
            layers.click()
        toggle.click()
        expect(toggle).to_have_attribute('aria-checked', str(enabled).lower())
        layers.click()
        expect(page.locator('.gauge strong')).to_have_text(score)
        expect(juanda).to_be_attached()
        if not enabled:
            expect(page.locator('.station-tag, .ring-label, .rail-tooltip')).to_have_count(0)
            juanda.press('Enter')
            expect(page.locator('.inspector h2')).to_have_text('Juanda')
            expect(chosen).to_have_count(0)
            page.keyboard.press('Escape')
        else:
            expect(page.locator('.station-tag:visible').first).to_be_visible()
    page.goto(URL + '/?m=rel&p=-6.2,106.822')
    expect(page.locator('.station-tag.detail:visible').first).to_contain_text('Dukuh Atas BNI')
    check_layout(page)
    if width == 320:
        for name in ('Dukuh Atas', 'Jakarta International Stadium'):
            button(page, 'Stasiun ' + name).press('Enter')
            expect(chosen).to_have_text(name)
            expect(chosen).to_be_visible()
            check_layout(page)
        page.set_viewport_size({'width': 640, 'height': 360})
        button(page, 'Stasiun Sudirman').press('Enter')
        expect(chosen).to_have_text('Sudirman')
        expect(chosen).to_be_visible()
        check_layout(page)
    assert not errors, errors
    page.close()
    print('PASS rail labels', width, height)


def check_toll(browser):
    page, errors = start(browser, 390, 844)
    page.locator('.station').first.wait_for(state='attached')
    page.evaluate('document.fonts.ready')
    page.locator('.map').press('Enter')
    button(page, 'Tol').click()
    gates = page.locator('.gate-tag:visible')
    rail = page.locator('.station .station-tag:visible')
    layers = button(page, 'Lapisan peta')
    toggle = page.get_by_role('switch', name='Label stasiun dan jalur')
    expect(page.locator('.index-score strong')).to_have_text('34/100')
    expect(gates.first).to_be_visible()
    expect(rail.first).to_be_visible()
    for enabled in (False, True):
        layers.tap()
        expect(page.locator('.layer-list')).to_be_visible()
        expect(gates).to_have_count(0)
        toggle.tap()
        expect(toggle).to_have_attribute('aria-checked', str(enabled).lower())
        layers.tap()
        expect(gates.first).to_be_visible()
        if enabled:
            expect(rail.first).to_be_visible()
        else:
            expect(rail).to_have_count(0)
            expect(button(page, 'Stasiun Juanda')).to_be_attached()
    page.locator('#search').tap()
    expect(page.locator('.results')).to_be_visible()
    expect(gates).to_have_count(0)
    page.keyboard.press('Escape')
    expect(gates.first).to_be_visible()
    expect(page.locator('.index-score strong')).to_have_text('34/100')
    assert not errors, errors
    page.close()
    print('PASS toll labels, drawers and rail switch 390 844')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
        for size in [(320, 568), (360, 740), (390, 844), (768, 1024), (1280, 800)]:
            check(browser, *size)
        check_toll(browser)
        browser.close()
