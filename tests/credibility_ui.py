"""Production preview. Simulate missing datasets without changing files on disk."""
import os
from playwright.sync_api import expect, sync_playwright
from pins_addresses_ui import URL, button, start

TOMANG = '&p=-6.1802147,106.7960184'
OUTSIDE = 'Lokasi ini di luar cakupan penilaian Jangkau.'
WATER = 'Titik ini berada di perairan. Pilih lokasi di darat.'
ISLAND = 'Kepulauan Seribu belum dinilai karena akses kapal belum diperhitungkan.'


def rejected(page, message=OUTSIDE):
    expect(page.get_by_role('alert')).to_contain_text(message)
    expect(page.locator('.pin, .score, .ranking, .index-score, .walk-report, .calculation, '
                        '.save-address, .save, .share-open, .share-panel')).to_have_count(0)
    expect(button(page, 'Kembali')).to_be_in_viewport(ratio=1)


def clear_labels(page, distances):
    tags = page.locator('.gate-tag:visible')
    labels = [f'Akses {i} · Simpang Susun Tomang {distance} garis lurus'
              for i, distance in enumerate(distances, 1)]
    expect(tags).to_have_text(labels, use_inner_text=True)
    assert tags.evaluate_all("""tags => {
        const others = [...document.querySelectorAll('.station-tag, .pin, .ring-label')]
        return tags.every(tag => {
            const a = tag.getBoundingClientRect()
            return getComputedStyle(tag).pointerEvents === 'none' && others.every(el => {
                const b = el.getBoundingClientRect()
                return el === tag || getComputedStyle(el).visibility === 'hidden' ||
                    a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom
            })
        })
    }""")


def visual_patch(browser, width, height):
    page, errors = start(browser, width, height)

    def fits():
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert page.locator('.sheet-body').evaluate('e => e.scrollWidth <= e.clientWidth')

    page.goto(URL + '/?m=gabungan&t=25&p=-6.1754,106.8272')
    expect(page.locator('.index-score strong')).to_have_text('37/100')
    expect(page.locator('.active-profile')).to_have_text('Custom 25/75')
    expect(page.locator('.component-scores dd')).to_have_text(['49', '34'])
    expect(page.locator('.access-distances span')).to_have_text(['Jalan utama 339 m', 'Akses tol 3,3 km'])
    expect(page.locator('.access-distances')).to_be_in_viewport(ratio=1)
    assert page.locator('.access-distances').evaluate('e => e.children[0].offsetTop === e.children[1].offsetTop')
    fits()
    clear_labels(page, ['3,3 km'])
    page.locator('.active-profile').click()
    if width < 760:
        expect(page.locator('main')).to_have_attribute('data-sheet', 'full')
    expect(page.locator('.profiles')).to_be_in_viewport(ratio=1)
    slider = page.get_by_role('slider', name='Bobot kereta')
    toggle = button(page, 'Atur bobot sendiri')
    expect(toggle).to_have_attribute('aria-expanded', 'false')
    expect(slider).to_have_count(0)
    expect(page.get_by_text('Kereta 25% · Tol 75%', exact=True)).to_be_visible()
    options = page.locator('.profiles button')
    expect(options).to_have_count(3)
    assert options.evaluate_all("""buttons => buttons.every(b =>
        b.offsetTop === buttons[0].offsetTop && b.offsetWidth >= 44 && b.offsetHeight >= 44 &&
        b.scrollWidth <= b.clientWidth && b.innerText.trim().split('\\n').length === 2)""")
    toggle.press('Enter')
    expect(slider).to_have_value('25')
    pill = page.locator('.profiles .pill-thumb')
    for rail in (25, 69):
        slider.fill(str(rail))
        expect(pill).to_have_count(0)
        expect(page.locator('.weight-labels span')).to_have_text([f'Kereta {rail}%', f'Tol {100-rail}%'])
        expect(slider).to_have_attribute('aria-valuetext', f'Kereta {rail}%, Tol {100-rail}%')
        assert slider.evaluate('e => getComputedStyle(e).backgroundImage').count(f'{rail}%') == 2
    slider.press('ArrowRight')
    expect(page.locator('.active-profile')).to_have_text('Fokus kereta 70/30')
    expect(pill).to_be_visible()
    assert abs(pill.bounding_box()['x'] - options.first.bounding_box()['x']) < 1
    slider.fill('27')
    slider.press('ArrowLeft')
    expect(page.locator('.active-profile')).to_have_text('Custom 26/74')
    toggle.click()
    expect(slider).to_have_count(0)
    expect(page.get_by_text('Kereta 26% · Tol 74%', exact=True)).to_be_visible()
    options.nth(1).click()
    assert abs(pill.bounding_box()['x'] - options.nth(1).bounding_box()['x']) < 1
    expect(page.locator('.active-profile')).to_have_text('Seimbang 50/50')
    expect(page.locator('.index-score strong')).to_have_text('41/100')
    fits()
    page.keyboard.press('/')
    search = page.locator('#search')
    expect(search).to_be_focused()
    assert search.evaluate("""input => {
        const field = getComputedStyle(input), wrapper = input.closest('label'), ring = getComputedStyle(wrapper)
        return field.outlineStyle === 'none' && field.boxShadow === 'none' &&
            wrapper.matches(':focus-within') && parseFloat(ring.borderRadius) > 0 &&
            ring.outlineColor === 'rgb(20, 33, 55)' && ring.outlineWidth === '2px' &&
            ring.boxShadow.includes('rgb(255, 255, 255)')
    }""")
    fits()
    page.goto(URL + '/?m=gabungan&p=-6.224175,106.82')
    expect(page.locator('.arterial')).to_have_text('Jalan utama >250 m')
    expect(page.locator('.calculation')).to_contain_text('potongan <0,01%')

    page.goto(URL + '/?m=tol' + TOMANG)
    clear_labels(page, ['0 m'])
    button(page, 'Kereta + Tol').click()
    clear_labels(page, ['0 m'])
    pin = page.locator('.pin').bounding_box()
    page.mouse.move(pin['x'] + pin['width'] / 2, pin['y'] + pin['height'])
    for delta in (-430, -200):
        page.evaluate("""() => {
            const pane = document.querySelector('.leaflet-marker-pane')
            window.zoomDone = new Promise(resolve => {
                const observer = new MutationObserver(() => {
                    if (!pane.classList.contains('moving')) {
                        observer.disconnect()
                        resolve()
                    }
                })
                observer.observe(pane, {attributes: true, attributeFilter: ['class']})
            })
        }""")
        page.mouse.wheel(0, delta)
        page.wait_for_function('window.zoomDone.then(() => true)')
    clear_labels(page, ['0 m', '58 m', '79 m'])
    fits()
    button(page, 'Transit').click()
    expect(page.locator('.gate-tag')).to_have_count(0)
    assert not errors, errors
    page.close()
    print(width, 'search focus, Monas, rounding and Tomang 1 → 3 labels OK')


def mobile(browser, width, height):
    page, errors = start(browser, width, height)
    page.goto(URL + '/?m=rel' + TOMANG)
    expect(page.locator('.score')).to_be_visible()
    expect(page.locator('.walk-report')).to_have_count(1)
    expect(page.locator('.calculation, .arterial')).to_have_count(0)
    for label in ('Tol', 'Kereta + Tol'):
        tab = button(page, label)
        tab.click()
        expect(page.locator('main')).to_have_attribute('data-sheet', 'half')
        assert tab.evaluate("""e => {
            const range = document.createRange()
            range.selectNodeContents(e)
            return range.getClientRects().length === 1 && e.scrollWidth <= e.clientWidth &&
              e.offsetHeight === 44 && e.offsetWidth >= 44
        }""")
        expect(page.locator('.index-score strong')).to_contain_text('/100')
        if label == 'Tol':
            expect(page.locator('.index-score')).to_contain_text('garis lurus')
            expect(page.locator('.walk-report, .calculation, .arterial')).to_have_count(0)
            routes = page.locator('.gate-list a')
            expect(routes).to_have_count(3)
            for i in range(3):
                expect(routes.nth(i)).to_have_attribute('aria-label',
                    f'Rute ke Akses {i+1} · Simpang Susun Tomang dari Pin A, pilihan {i+1}')
    expect(page.locator('.arterial')).to_be_in_viewport(ratio=1)
    expect(page.locator('.index-score span')).to_be_in_viewport(ratio=1)
    expect(page.locator('.walk-report, .calculation')).to_have_count(2)
    button(page, 'Lapisan peta').click()
    switches = page.locator('.layer-list button[role=switch]:has(.swatch)')
    assert switches.count() > 0
    for switch in switches.all():
        switch.click()
    button(page, 'Lapisan peta').click()
    expect(button(page, 'Aktifkan kereta')).to_be_in_viewport(ratio=1)
    expect(page.locator('.calculation, .share-open')).to_have_count(0)
    button(page, 'Aktifkan kereta').click()
    expect(page.locator('.index-score strong')).to_contain_text('/100')
    button(page, 'Buka laporan lengkap').click()
    for name, percent in [('Fokus kereta', 70), ('Seimbang', 50), ('Fokus mobil', 30)]:
        option = page.get_by_role('group', name='Profil penilaian').get_by_role('button', name=name)
        option.click()
        expect(option).to_have_attribute('aria-pressed', 'true')
        expect(page.locator('.calculation')).to_contain_text(f'Bobot kereta {percent}%')
    grade = page.locator('.index-score span').inner_text()
    button(page, 'Bagikan').click()
    expect(page.locator('.share-panel')).to_contain_text(grade)
    expect(page.locator('.share-panel')).to_contain_text('Kereta 30%')
    expect(button(page, 'Unduh PNG')).to_be_enabled()
    page.context.grant_permissions(['clipboard-read', 'clipboard-write'])
    button(page, 'Salin Teks WA').click()
    expect(page.locator('.share-feedback')).to_contain_text('disalin')
    message = page.evaluate('navigator.clipboard.readText()')
    assert 'Akses 1 · Simpang Susun Tomang' in message and grade in message and 't=30' in message
    button(page, 'Salin Teks WA').press('Shift+Tab')
    link = button(page, 'Salin Link')
    expect(link).to_be_focused()
    assert link.evaluate("""e => getComputedStyle(e).outlineColor === 'rgb(20, 33, 55)' &&
        getComputedStyle(e).boxShadow.includes('rgb(255, 255, 255)')""")
    page.keyboard.press('Escape')
    button(page, 'Tol').click()
    expect(page.locator('main')).to_have_attribute('data-sheet', 'full')
    button(page, 'Bagikan').click()
    expect(page.locator('.share-panel')).to_contain_text('Akses 1 · Simpang Susun Tomang')
    with page.expect_download() as download:
        button(page, 'Unduh PNG').click()
    assert download.value.path().read_bytes().startswith(b'\x89PNG')
    button(page, 'Tutup panel bagikan').click()

    page.goto(URL + '/?m=rel' + TOMANG + ',ABCDEFGHIJKLMNOPQRSTUVWXYZ&p=-6.2035,106.8225')
    active = page.locator('.slot-pair button[aria-pressed=true]')
    expect(active).to_be_visible()
    assert active.evaluate("""b => {
        const label = b.querySelector('span')
        const right = label.getBoundingClientRect().right - parseFloat(getComputedStyle(label).paddingRight)
        return right <= b.querySelector(':scope > svg').getBoundingClientRect().left
    }""")
    page.goto(URL + '/?m=tol' + TOMANG + '&p=-6,106.8')
    rejected(page, WATER)
    button(page, 'Kembali').click()
    page.locator('.map').press('Enter')
    expect(page.locator('.score')).to_be_visible()
    page.context.grant_permissions(['geolocation'])
    page.context.set_geolocation({'latitude': -6.91, 'longitude': 107.61})
    button(page, 'Posisi Saat Ini').click()
    rejected(page)
    button(page, 'Kembali').click()
    page.route('**/search?**', lambda r: r.fulfill(json=[
        {'display_name': 'Bandung, Jawa Barat', 'lon': '107.61', 'lat': '-6.91'}]))
    page.locator('#search').fill('Contoh Bandung')
    expect(page.get_by_text('Belum ada stasiun yang cocok. Cari sebagai alamat?')).to_be_visible()
    page.locator('.address-search').click()
    page.get_by_text('Bandung, Jawa Barat', exact=True).click()
    rejected(page)
    assert not errors, errors
    page.close()
    print(width, height, 'tabs, badge, filters, Tomang, PNG, link, GPS and address OK')


def coverage_domain(browser, width, height):
    page, errors = start(browser, width, height)
    page.route('**/data/admin-boundaries.topojson', lambda route: route.fulfill(json={}))

    def check(selector):
        element = page.locator(selector)
        expect(element).to_be_in_viewport(ratio=1)
        assert element.evaluate("""e => {
            const root = document.documentElement, body = document.querySelector('.sheet-body')
            return [root, body, e].every(n => n.scrollWidth === n.clientWidth)
              && e.scrollHeight === e.clientHeight && e.getBoundingClientRect().bottom <= innerHeight
        }"""), (width, selector)

    for mode in ('rel', 'tj', 'tol', 'gabungan'):
        page.goto(URL + '/?m=' + mode + '&p=-6.467,107.063')
        score = '.score .gauge strong' if mode in ('rel', 'tj') else '.index-score strong'
        expect(page.locator(score)).to_have_text('0' if mode in ('rel', 'tj') else '0/100')
        page.evaluate('document.fonts.ready')
        expect(page.locator('.coverage-note')).to_contain_text('Angkutan lokal mungkin tersedia.')
        expect(page.locator('.walk-report, .walk-time')).to_have_count(0)
        check('.coverage-note')
        expect(page.locator(score)).to_be_in_viewport(ratio=1)
    for point, message in [('-6.07198,106.83883', WATER), ('-6.0335295,106.734901', ISLAND),
                           ('-6.94,106.76655', OUTSIDE)]:
        page.goto(URL + '/?m=tol' + TOMANG + '&p=' + point)
        rejected(page, message)
        check('.coverage-error')

    page.goto(URL + '/?m=rel&p=-6.467,107.063&p=-6.2,106.82')
    expect(page.locator('#score-A')).to_have_text('0/100')
    expect(page.locator('.coverage-note')).to_contain_text('Pin A di luar jangkauan')
    page.context.grant_permissions(['geolocation'])
    page.context.set_geolocation({'latitude': -6.1, 'longitude': 106.92})
    button(page, 'Posisi Saat Ini').click()
    rejected(page, WATER)
    button(page, 'Kembali').click()
    expect(page.locator('#score-A')).to_have_text('0/100')
    assert not errors, errors
    page.close()
    print(width, height, 'coverage, comparison, GPS, recovery and 0 px overflow OK')


def recovery(browser):
    page, _ = start(browser, 360, 740)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def corrupt(route):
        data = route.fetch().json()
        data['features'][-1]['geometry'] = None
        route.fulfill(json=data)

    # At the initial zoom this tap falls north of the coastline.
    page.locator('.map').tap(position={'x': 180, 'y': 95})
    rejected(page, WATER)
    page.route('**/data/toll-gates.geojson', corrupt, times=1)
    page.goto(URL + '/?m=rel' + TOMANG)
    expect(page.locator('.score')).to_be_visible()
    expect(page.get_by_role('alert')).to_have_count(0)
    button(page, 'Tol').click()
    expect(page.get_by_role('alert')).to_contain_text('akses masuk tol gagal dimuat')
    expect(button(page, 'Coba lagi')).to_be_in_viewport(ratio=1)
    assert page.locator('.tj-error').evaluate('e => e.scrollWidth <= e.clientWidth')
    button(page, 'Coba lagi').click()
    expect(page.locator('.index-score strong')).to_have_text('100/100')
    page.route('**/data/lines.geojson', lambda r: r.fulfill(json={}), times=1)
    page.goto(URL + '/?m=rel' + TOMANG)
    expect(page.get_by_role('alert')).to_contain_text('Data kereta gagal dimuat')
    expect(page.locator('.score')).to_have_count(0)
    button(page, 'Tol').click()
    expect(page.locator('.index-score strong')).to_have_text('100/100')
    expect(page.get_by_role('alert')).to_have_count(0)
    button(page, 'Transit').click()
    button(page, 'Coba lagi').click()
    expect(page.locator('.score')).to_be_visible()
    page.route('**/data/bus-brt-routes.geojson', lambda r: r.fulfill(json={}), times=1)
    button(page, 'Lapisan peta').click()
    page.get_by_role('switch', name='Bus koridor utama (1–14)').click()
    button(page, 'Lapisan peta').click()
    expect(page.locator('.bus-error')).to_be_visible()
    with page.expect_response('**/data/bus-brt-routes.geojson') as response:
        button(page, 'Coba lagi').click()
    assert response.value.ok
    expect(page.locator('.bus-error')).to_have_count(0)
    assert not errors, errors
    page.close()
    print('Independent rail, toll geometry and bus retries OK')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
        for viewport in [(360, 740), (390, 844), (1280, 800)]:
            visual_patch(browser, *viewport)
        recovery(browser)
        for viewport in [(390, 844), (320, 568)]:
            coverage_domain(browser, *viewport)
        for viewport in [(360, 740), (390, 844)]:
            mobile(browser, *viewport)
        browser.close()
