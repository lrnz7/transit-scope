"""Measure the visible sheet and actual GeoJSON requests on a production build."""
import os
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright
from credibility_ui import clear_labels, rejected
from pins_addresses_ui import URL, button, start
from tj_ui import start as start_pwa

GATES = 'toll-gates.geojson'
ROADS = 'arterial-roads.geojson'
RAIL = ['lines.geojson', 'stations.geojson']
WALK = 'walk-isochrones.geojson'


def measure(page, previous):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert page.locator('.sheet-body').evaluate('body => body.scrollWidth <= body.clientWidth')
    if page.viewport_size['width'] < 760:
        expect(page.locator('main')).to_have_attribute('data-sheet', 'half')
        height = page.locator('.sheet').evaluate('el => innerHeight - el.getBoundingClientRect().top')
        assert height < previous, (height, previous)
        return round(height)


def monas(browser, width, height):
    page, errors = start(browser, width, height)
    files = []

    def record(request):
        name = urlsplit(request.url).path.split('/')[-1]
        if name.endswith('.geojson'):
            files.append(name)

    page.on('request', record)
    page.goto(URL)
    page.locator('.station').first.wait_for(state='attached')
    expect(button(page, 'Bandingkan')).to_have_count(0)
    sizes = [measure(page, 256)]
    assert sorted(files) == RAIL, files
    page.evaluate("""() => L.Canvas.addInitHook(function() {
        if (this.options.pane === 'pinAccess') this.once('add', () => window.view = this._map)
    })""")
    with page.expect_response('**/' + WALK):
        page.locator('.map').press('Enter')
    expect(page.locator('.gauge strong')).to_have_text('49')
    expect(button(page, 'Bandingkan')).to_be_in_viewport(ratio=1)
    sizes.append(measure(page, 340))
    assert sorted(files) == sorted(RAIL + [WALK]), files
    held = []
    page.route('**/' + GATES, lambda route: held.append(route), times=1)
    button(page, 'Tol').click()
    expect(page.get_by_text('Memuat akses masuk tol…')).to_be_in_viewport()
    held.pop().continue_()
    expect(page.locator('.index-score strong')).to_have_text('34/100')
    sizes.append(measure(page, 256))
    assert sorted(files[3:]) == sorted([GATES, 'toll-roads.geojson']), files
    button(page, 'Kereta + Tol').click()
    expect(page.locator('.access-distances span')).to_have_text(['Jalan utama 339 m', 'Akses tol 3,3 km'])
    expect(page.locator('.component-scores dd')).to_have_text(['49', '34'])
    expect(page.locator('.index-score strong')).to_have_text('41/100')
    expect(page.locator('.index-score span')).to_have_text('Terbatas')
    expect(page.locator('.active-profile')).to_have_text('Seimbang 50/50')
    for selector in ('.active-profile', '.score-line', '.access-distances'):
        expect(page.locator(selector)).to_be_in_viewport(ratio=1)
    if width < 760:
        region = page.locator('.peek-region .region-chip')
        expect(region).to_be_in_viewport(ratio=1)
        assert region.bounding_box()['height'] >= 44
    sizes.append(measure(page, 256))
    assert page.evaluate('view.getZoom()') == 11
    clear_labels(page, ['3,3 km'])
    # Keep the pin at Monas while zooming into the three nearby ramp entrances.
    page.evaluate('void view.setView([-6.1800, 106.7970], 16.75, {animate: false})')
    clear_labels(page, ['3,3 km', '3,5 km', '3,5 km'])
    for name in ('Transit', 'Kereta + Tol', 'Tol'):
        button(page, name).click()
    assert sorted(files[3:]) == sorted([GATES, ROADS, 'toll-roads.geojson', 'toll-road-links.geojson']), files
    assert not errors, errors
    print(width, 'Monas, Tomang 1 to 3, panel heights', sizes, 'requests', files)
    page.close()


def juanda(browser, width, height):
    page, errors = start(browser, width, height)
    station = button(page, 'Stasiun Juanda')
    box = station.bounding_box()
    x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    tap = page.touchscreen.tap if width < 760 else page.mouse.click
    tap(x - 17, y)
    expect(page.locator('.pin[data-slot=A]')).to_have_count(1)
    expect(page.locator('.inspector')).to_have_count(0)
    page.goto(URL)
    expect(station).to_be_visible()
    tap(x, y)
    expect(page.locator('.inspector')).to_contain_text('Juanda')
    expect(page.locator('.pin')).to_have_count(0)
    page.keyboard.press('Escape')
    close = station.bounding_box()
    tap(close['x'] + 5, close['y'] + close['height'] / 2)
    expect(page.locator('.inspector')).to_contain_text('Juanda')
    page.keyboard.press('Escape')
    station.press('Enter')
    expect(page.locator('.inspector')).to_contain_text('Juanda')
    assert not errors, errors
    print(width, 'Juanda near tap, direct tap, close zoom and keyboard OK')
    page.close()


def lazy(browser):
    page, errors = start(browser, 360, 740)
    requests = []
    held = []
    for filename in (GATES, ROADS):
        page.route('**/' + filename, lambda route: held.append(route))
    page.on('request', lambda r: requests.append(r.url.split('/')[-1]) if r.url.endswith((GATES, ROADS)) else None)
    button(page, 'Kereta + Tol').click()
    expect(page.get_by_text('Memuat akses masuk tol…')).to_be_visible()
    page.locator('.map').tap(position={'x': 180, 'y': 95})
    rejected(page)
    assert sorted(requests) == [ROADS, GATES]
    for route in held:
        route.continue_()
    button(page, 'Kembali').click()
    page.locator('.map').press('Enter')
    expect(page.locator('.arterial')).to_have_text('Jalan utama 339 m')
    for filename in (GATES, ROADS):
        page.unroute('**/' + filename)
    requests.clear()
    page.goto(URL + '/?m=rel&p=-6.1754,106.8272')
    expect(page.locator('.score')).to_be_visible()
    assert not requests
    button(page, 'Lapisan peta').click()
    for name, filename in [('Jalan utama', ROADS), ('Akses masuk tol', GATES)]:
        with page.expect_response('**/' + filename):
            page.get_by_role('switch', name=name, exact=True).click()
        assert requests == [filename], requests
        requests.clear()
    assert not errors, errors
    print('Direct combined tab, coverage during pending requests and separate road layers OK')
    page.close()


def offline(browser):
    page = start_pwa(browser, 360, 740, offline=True)
    page.wait_for_function('!!navigator.serviceWorker.controller')
    cached = """names => Promise.all(names.map(name => caches.match('/data/' + name)))
        .then(responses => responses.map(Boolean))"""
    assert page.evaluate(cached, [GATES, ROADS]) == [False, False]
    page.locator('.map').press('Enter')
    expect(page.locator('.score')).to_be_visible()
    button(page, 'Kereta + Tol').click()
    expect(page.locator('.arterial')).to_have_text('Jalan utama 339 m')
    page.wait_for_function(f'names => ({cached})(names).then(flags => flags.every(Boolean))',
                           arg=[GATES, ROADS])
    page.context.set_offline(True)
    page.reload()
    page.locator('.map').press('Enter')
    button(page, 'Kereta + Tol').click()
    expect(page.locator('.index-score strong')).to_have_text('41/100')
    expect(page.locator('.arterial')).to_have_text('Jalan utama 339 m')
    page.close()
    print('PWA skips road precache and restores Monas offline after first use')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        for size in [(360, 740), (390, 844), (1280, 800)]:
            monas(browser, *size)
            juanda(browser, *size)
        lazy(browser)
        offline(browser)
        browser.close()
