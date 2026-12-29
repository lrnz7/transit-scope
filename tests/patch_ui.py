"""v7.6.1 regression checks against the production preview."""
import os
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

URL = os.getenv('TEST_URL', 'http://127.0.0.1:4173')
TJ = '?m=tj&w=network&p=-6.16,106.78'
RAIL = '?m=rel&p=-6.245926,106.873934'


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def desktop_pin(page):
    page.goto(URL + '/' + RAIL)
    for tab in ('Transit', 'Tol', 'Kereta + Tol'):
        button(page, tab).click()
        share = button(page, 'Bagikan')
        expect(share).to_be_visible()
        field = page.get_by_placeholder('Nama Pin A').bounding_box()
        compare = button(page, 'Bandingkan').bounding_box()
        assert field['width'] >= 160 and field['y'] + field['height'] <= compare['y']
        assert compare['x'] + compare['width'] <= share.bounding_box()['x']
        print(page.viewport_size, tab, field['width'])


def ranking(page):
    page.goto(URL + '/?m=rel&p=-6.2,106.82&p=-6.204,106.822&p=-6.25,106.85&p=-6.35,106.86&p=-6.4,106.91')
    rows = page.locator('.ranking tbody tr[data-active]')
    summary = page.locator('.rank-summary:visible')
    for rank in (1, 3, 5, 1):
        button(page, 'Buka laporan lengkap').click()
        expect(rows).to_have_count(5)
        pin = rows.nth(rank - 1).locator('.rank-label')
        name = pin.inner_text()
        pin.click()
        button(page, 'Ringkas laporan').click()
        expect(summary).to_have_text(f'{name} · Peringkat {rank} dari 5')
        expect(summary).to_be_in_viewport(ratio=1)
        expect(page.locator('.pin[data-active=true]')).to_have_attribute('data-slot', name[-1])

    # Move the active rail pin without tapping a station in the dense center.
    surface = page.locator('.map')
    surface.press('ArrowRight')
    page.wait_for_timeout(350)
    surface.press('Enter')
    expect(summary).not_to_have_text(f'{name} · Peringkat 1 dari 5')
    new_rank = rows.evaluate_all("rs => rs.findIndex(r => r.dataset.active === 'true') + 1")
    assert 1 < new_rank <= 5
    expect(summary).to_have_text(f'{name} · Peringkat {new_rank} dari 5')
    button(page, 'Hapus ' + name).click()
    expect(rows).to_have_count(4)
    slot = page.locator('.pin[data-active=true]').get_attribute('data-slot')
    rank = rows.evaluate_all("rs => rs.findIndex(r => r.dataset.active === 'true') + 1")
    expect(summary).to_have_text(f'Pin {slot} · Peringkat {rank} dari 4')


def copy_link(page):
    button(page, 'Bagikan').click()
    button(page, 'Salin Link').click()
    expect(page.locator('.share-panel')).to_contain_text('Link disalin')
    return page.evaluate('navigator.clipboard.readText()')


def direct(page):
    requests = []

    def record_zone(request):
        if urlsplit(request.url).path.endswith('/tj-isochrones.geojson'):
            requests.append(request.url)

    def check_score():
        expect(button(page, 'TransJakarta saja')).to_have_attribute('aria-pressed', 'true')
        expect(page.locator('.tj-score .gauge strong')).to_have_text('63')

    page.on('request', record_zone)
    page.goto(URL + '/?m=tj&w=direct&p=-6.16,106.78')
    check_score()
    link = copy_link(page)
    assert parse_qs(urlsplit(link).query)['w'] == ['direct']
    page.goto(link)
    check_score()
    page.remove_listener('request', record_zone)
    assert not requests, requests


def methods(page):
    zones = '**/data/tj-isochrones.geojson*'
    held = []
    page.route(zones, lambda route: held.append(route))
    with page.expect_request(zones):
        page.goto(URL + '/' + TJ)
    expect(page.get_by_text('Memuat zona jalan kaki TJ', exact=False)).to_be_visible()
    expect(page.locator('.tj-score')).to_have_count(0)
    expect(button(page, 'Bagikan')).to_have_count(0)
    held.pop().continue_()
    expect(page.locator('.tj-score .gauge strong')).to_have_text('28')
    page.unroute(zones)
    for method in ('network', 'direct'):
        if method == 'direct':
            page.route(zones, lambda r: r.fulfill(status=503))
            page.goto(URL + '/' + TJ)
            expect(page.get_by_role('alert')).to_contain_text('jarak garis lurus')
            expect(page.locator('.tj-score .gauge strong')).to_have_text('63')
        query = parse_qs(urlsplit(copy_link(page)).query)
        assert query['w'] == [method]
    page.unroute(zones)


def walking(page):
    page.goto(URL + '/' + RAIL)
    expect(page.locator('.score h2')).to_have_text('Skor Kedekatan Transit')
    expect(page.locator('.score .gauge strong')).to_have_text('70')
    expect(page.locator('.score + .access-warning')).to_contain_text('1,2 km')
    expect(page.locator('.access-warning')).to_be_in_viewport(ratio=1)
    page.route('**/data/walk-isochrones.geojson*', lambda r: r.fulfill(status=503))
    page.goto(URL + '/' + RAIL + ',%3Cb%3ERumah%3C%2Fb%3E')
    expect(page.locator('.access-warning')).to_contain_text('gagal dimuat')
    if page.viewport_size['width'] < 760:
        button(page, 'Buka laporan lengkap').click()
    button(page, 'Bagikan').click()
    expect(page.locator('.share-body h3')).to_have_text('<b>Rumah</b>')
    expect(page.locator('.share-body h3 b')).to_have_count(0)


def local_data(page):
    page.goto(URL)
    page.locator('.map.leaflet-container').wait_for()
    page.evaluate("""() => {
        localStorage.setItem('jangkau.addresses.v1', JSON.stringify({
            version: 1, addresses: [{name: '<b>Pribadi</b>', point: [106.78, -6.16]}]
        }))
    }""")
    page.locator('#search').click()
    saved = page.locator('.saved-address strong')
    expect(saved).to_have_text('<b>Pribadi</b>')
    expect(saved.locator('b')).to_have_count(0)
    saved.click()
    button(page, 'Bagikan').click()
    button(page, 'Salin Link').click()
    expect(page.locator('.share-panel')).to_contain_text('Link disalin')
    link = page.evaluate('navigator.clipboard.readText()')
    assert parse_qs(urlsplit(link).query)['p'] == ['-6.16,106.78']
    button(page, 'Tutup panel bagikan').click()

    page.evaluate("""() => new Promise((resolve, reject) => {
        const req = indexedDB.open('transitscope')
        req.onsuccess = () => {
            const db = req.result
            const tx = db.transaction('favorites', 'readwrite')
            const store = tx.objectStore('favorites')
            store.put({id: 'invalid'})
            store.put({id:'valid', name:'A', a:[106.78,-6.16], b:null,
                       modes:['KRL'], updatedAt:new Date().toISOString()})
            tx.oncomplete = () => { db.close(); resolve() }
            tx.onabort = () => reject(tx.error)
        }
    })""")
    button(page, 'Favorit').click()
    expect(page.locator('.open-favorite small')).to_have_text('Satu lokasi · Pin A')
    expect(page.locator('dialog [role=alert]')).to_contain_text('1 favorit tidak valid')
    page.once('dialog', lambda dialog: dialog.dismiss())
    button(page, 'Unduh cadangan').click()
    expect(page.get_by_role('dialog', name='Favorit')).to_contain_text('Unduhan cadangan dibatalkan.')


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    for w, h in [(390, 844), (360, 740), (1440, 900), (1280, 720), (1280, 800)]:
        page = browser.new_page(viewport={'width': w, 'height': h}, has_touch=w < 760,
                                reduced_motion='reduce', service_workers='block',
                                permissions=['clipboard-read', 'clipboard-write'])
        errors = []
        page.set_default_timeout(5000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('https://**/*', lambda r: r.abort())
        if w < 760:
            ranking(page)
        else:
            desktop_pin(page)
            direct(page)
            methods(page)
            local_data(page)
        walking(page)
        assert not errors, errors
        page.close()
        print('PASS', w, h)
    browser.close()
