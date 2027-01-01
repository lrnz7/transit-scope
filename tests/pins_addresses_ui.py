"""Exercise the production map with local data and a stubbed geocoder."""
import os
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

URL = os.getenv('TEST_URL', 'http://127.0.0.1:4173')
COLORS = ['#2568ed', '#ed6710', '#087461', '#8046a0', '#805525']


def start(browser, width, height):
    page = browser.new_page(viewport={'width': width, 'height': height}, has_touch=width < 760,
                            reduced_motion='reduce', service_workers='block')
    page.set_default_timeout(12000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.route('**/_vercel/**', lambda r: r.fulfill(content_type='application/javascript', body=''))
    page.route('https://**/*', lambda r: r.fulfill(
        content_type='image/svg+xml', headers={'access-control-allow-origin': '*'},
        body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'))
    page.goto(URL)
    page.locator('.map.leaflet-container').wait_for()
    return page, errors


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def layers(browser):
    page, errors = start(browser, 1366, 768)
    page.evaluate("""() => {
      L.Canvas.addInitHook(function() {
        if (this.options.pane === 'pinAccess') this.once('add', () => window.pinMap = this._map)
      })
      window.shapes = pane => Object.values(pinMap._layers).filter(l =>
        l instanceof L.Path && l.options.pane === pane && l.options.color !== '#fff')
    }""")
    page.locator('.map').press('Enter')
    page.wait_for_function('!!window.pinMap')

    def drop(lat, lon):
        page.evaluate("""xy => {
          pinMap.fire('click', {latlng: L.latLng(xy), layerPoint: pinMap.latLngToLayerPoint(xy),
            originalEvent: {buttons: 0}})
        }""", [lat, lon])
        page.wait_for_function("""xy => shapes('pinAccess').some(l => l instanceof L.Polyline &&
            l.getLatLngs()[0].equals(xy))""", arg=[lat, lon])

    def snapshot(pane, count):
        page.wait_for_function('([pane,n]) => shapes(pane).length === n', arg=[pane, count])
        expect(page.locator(f'.leaflet-{pane}-pane canvas')).to_have_count(int(count > 0))
        return page.evaluate("""pane => shapes(pane).map(l =>
            [L.stamp(l), l.options.color, l.options.weight, l.options.opacity])""", pane)

    def emphasis(rows, slot, per_pin):
        active = [row for row in rows if row[1] == COLORS[slot]]
        others = [row for row in rows if row[1] != COLORS[slot]]
        assert len(active) == per_pin and others
        for i in (2, 3):
            assert min(row[i] for row in active) > max(row[i] for row in others)

    def choose_ranked(label):
        table = page.locator('.ranking')
        row = table.get_by_role('row').filter(has=page.get_by_text(label, exact=True))
        detail = row.locator('.rank-detail')
        expect(detail).to_be_visible()
        button(row, label + ' ' + detail.text_content()).click()

    def ids(rows):
        return {row[0] for row in rows}

    button(page, 'Bandingkan').click()
    snapshot('pinRadius', 3)
    drop(-6.2035, 106.8225)
    for n, point in enumerate([(-6.195, 106.818), (-6.18, 106.813), (-6.185, 106.83)], 2):
        button(page, '+ Tambah pin').click()
        snapshot('pinAccess', n * 3)
        snapshot('pinRadius', n * 3)
        drop(*point)
    lines = snapshot('pinAccess', 15)
    circles = snapshot('pinRadius', 15)
    emphasis(lines, 4, 3)
    choose_ranked('Pin A')
    emphasis(snapshot('pinAccess', 15), 0, 3)
    for pin in page.locator('.pin').all():
        expect(pin).to_be_in_viewport(ratio=1)
    assert ids(snapshot('pinRadius', 15)) == ids(circles)
    page.get_by_role('switch', name='Zona 3 stasiun terdekat').click()
    snapshot('pinRadius', 0)
    zones = snapshot('walking', 45)
    emphasis(zones, 0, 9)
    choose_ranked('Pin C')
    assert ids(snapshot('walking', 45)) == ids(zones)
    toggle = page.get_by_role('switch', name='Tampilkan zona semua pin')
    toggle.press('Space')
    assert all(row[1] == COLORS[2] for row in snapshot('walking', 9))
    assert ids(snapshot('pinAccess', 15)) == ids(lines)
    toggle.click()
    snapshot('walking', 45)
    button(page, 'Tol').click()
    emphasis(snapshot('pinAccess', 45), 2, 9)
    button(page, 'Transit').click()
    button(page, 'TransJakarta saja').click()
    snapshot('walking', 0)
    snapshot('pinAccess', 0)
    snapshot('tjAccess', 35)
    page.get_by_role('switch', name='Zona jalan kaki TJ').click()
    tj_zones = snapshot('tjZones', 45)
    button(page, 'Pin D').click()
    assert ids(snapshot('tjZones', 45)) == ids(tj_zones)
    emphasis(snapshot('tjZones', 45), 3, 9)
    toggle.click()
    snapshot('tjZones', 9)
    snapshot('tjAccess', 31)
    toggle.click()
    button(page, 'Kereta').click()
    snapshot('tjAccess', 0)
    snapshot('tjZones', 0)
    before = snapshot('pinAccess', 15)
    drop(-6.181, 106.821)
    assert len(ids(before) & ids(snapshot('pinAccess', 15))) == 12
    before = snapshot('pinAccess', 15)
    button(page, 'Hapus Pin B').click()
    remaining = snapshot('pinAccess', 12)
    assert ids(remaining) == {row[0] for row in before if row[1] != COLORS[1]}
    assert COLORS[4] not in [row[1] for row in remaining]
    button(page, 'Hapus Pin D').click()
    button(page, 'Hapus Pin C').click()
    first = snapshot('pinAccess', 6)
    button(page, 'Tukar A ↔ B').click()
    swapped = snapshot('pinAccess', 6)
    assert ids(first) == ids(swapped)
    assert {r[0] for r in first if r[1] == COLORS[0]} == {r[0] for r in swapped if r[1] == COLORS[1]}
    button(page, 'Satu lokasi').click()
    snapshot('walking', 9)
    button(page, 'Bandingkan').click()
    snapshot('walking', 18)
    button(page, 'Hapus semua').click()
    snapshot('pinAccess', 0)
    snapshot('walking', 0)
    assert not page.evaluate("""Object.values(pinMap._layers).some(l =>
        l instanceof L.LayerGroup && !l.getLayers().length)""")
    assert not errors, errors
    page.close()
    print('A–E, focus, radii, walking, toll, TJ, move, delete, swap and cleanup OK')


def addresses(browser, width, height):
    page, errors = start(browser, width, height)
    queries = []

    def geocode(route):
        term = parse_qs(urlsplit(route.request.url).query)['q'][0]
        queries.append(term)
        results = [{'display_name': 'Jalan Jakarta', 'lat': '-6.19', 'lon': '106.83'}]
        route.fulfill(json=results if term == 'Jakarta' else [],
                      headers={'access-control-allow-origin': '*'})

    page.route('https://nominatim.openstreetmap.org/**', geocode)
    search = page.locator('#search')
    dropdown = page.locator('.results')
    pick = button(page, 'Pilih alamat di peta')
    save = button(page, 'Simpan alamat Pin A')
    dialog = page.get_by_role('dialog')
    saved = page.locator('.saved-address')
    page.keyboard.press('/')
    expect(search).to_be_focused()
    expect(dropdown).to_contain_text('Belum ada alamat pribadi')
    search.press('Tab')
    expect(pick).to_be_focused()
    pick.press('Enter')
    expect(page.locator('.map')).to_be_focused()
    page.keyboard.press('Escape')
    expect(page.locator('.pin')).to_have_count(0)
    expect(button(page, 'Bandingkan')).to_have_count(0)
    search.click()
    pick.click()
    expect(page.locator('.address-pick')).to_contain_text('Pin A')
    if width < 760:
        page.locator('.map').tap(position={'x': width // 2, 'y': height // 2})
    else:
        page.locator('.map').press('Enter')
    save.click()
    expect(dialog.get_by_role('button', name='Simpan alamat')).to_be_disabled()
    page.get_by_label('Nama alamat').fill('Rumah / kos')
    page.get_by_label('Nama alamat').press('Enter')
    expect(saved).to_contain_text('Gunakan untuk Pin A')
    search.press('Escape')
    button(page, 'Bandingkan').click()
    expect(button(page, 'Pin B')).to_have_attribute('aria-pressed', 'true')
    search.click()
    expect(saved).to_contain_text('Gunakan untuk Pin B')
    expect(saved).to_contain_text('Rumah / kos')
    assert not queries
    # Load the report dependencies online. This test disables the service worker.
    page.goto(URL + '/?m=rel&p=-6.2035,106.8225')
    page.locator('.walk-report button').wait_for(state='attached')
    page.wait_for_load_state('networkidle')
    expect(page.locator('.calculation')).to_have_count(0)
    search.click()
    expect(saved).to_contain_text('Rumah / kos')
    page.context.set_offline(True)
    search.fill('rumah')
    expect(dropdown).to_contain_text('Offline')
    expect(page.locator('.address-search')).to_be_disabled()
    saved.locator('button').first.click()
    expect(page.locator('.pin-info')).not_to_contain_text('-6.20350, 106.82250')
    assert page.locator('.pin-tools input').input_value() == ''
    page.context.set_offline(False)
    search.fill('Jakarta')
    expect(dropdown).to_contain_text('Jakarta Kota')
    page.locator('.result-list').evaluate('e => e.scrollTop = e.scrollHeight')
    cta = page.locator('.address-search')
    expect(cta).to_be_in_viewport()
    page.wait_for_timeout(600)
    assert not queries
    cta.click()
    expect(dropdown).to_contain_text('Mencari alamat')
    page.get_by_text('Jalan Jakarta', exact=True).click()
    expect(page.locator('.pin-info')).to_contain_text('-6.19000, 106.83000')
    button(page, 'Tutup pilihan simpan alamat').click()
    search.click()
    save.click()
    page.get_by_label('Nama alamat').fill('Kantor')
    dialog.get_by_role('button', name='Simpan alamat').click()
    expect(saved).to_have_count(2)
    button(page, 'Hapus alamat Kantor').click()
    dialog.get_by_role('button', name='Batal').click()
    expect(saved).to_have_count(2)
    button(page, 'Hapus alamat Kantor').click()
    dialog.get_by_role('button', name='Hapus alamat').click()
    expect(saved).to_have_count(1)
    search.fill('Mencari')
    search.press('Enter')
    search.fill('Hasil kosong')
    search.press('Enter')
    expect(dropdown).to_contain_text('Alamat tidak ditemukan')
    assert queries == ['Jakarta', 'Hasil kosong'], queries
    search.fill('')
    expect(saved).to_contain_text('Rumah / kos')
    assert dropdown.evaluate("""e => [e, ...e.querySelectorAll('button')].every(b =>
      b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().height >= 44 &&
      b.getBoundingClientRect().width >= 44 && b.getBoundingClientRect().right <= innerWidth)""")
    search.fill('Manggarai')
    page.locator('.result-list button').first.click()
    expect(page.locator('.inspector')).to_contain_text('Manggarai')
    assert not errors, errors
    page.close()
    print(width, 'pick, save, search, offline, delete, cancel, geocoder and inspector OK')


if __name__ == '__main__':
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
        layers(chromium)
        for viewport in [(320, 568), (360, 740), (390, 844), (768, 820), (1280, 800), (1366, 768)]:
            addresses(chromium, *viewport)
        chromium.close()
