"""Run against vite preview. Use CHROMIUM to point at a system Chromium."""
import os
from pathlib import Path
import struct
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

URL = os.getenv('TEST_URL', 'http://127.0.0.1:4173')
OUT = Path('tmp/verify-v7.4.0')
PNG = 'Unduh PNG'
SHARE = 'Bagikan PNG'
STOPS = 'tj-stops.geojson'
ZONES = 'tj-isochrones.geojson'
REL = 'stations.geojson'
RAIL = '?m=rel&p=-6.204,106.82,Kost+Setiabudi'
FIVE = RAIL + '&p=-6.228,106.856,Rumah+Tebet&p=-6.246,106.8,Kost+Blok+M&p=-6.32,106.82,D&p=-6.37,106.83,E'


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def start(browser, query, width=390, height=844, missing=False):
    page = browser.new_page(viewport={'width': width, 'height': height}, has_touch=width < 760,
                            reduced_motion='reduce', service_workers='block',
                            permissions=['clipboard-read', 'clipboard-write'])
    page.set_default_timeout(15000)
    errors, requests = [], []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.on('request', lambda req: requests.append(req.url.split('/')[-1]) if '/data/' in req.url else None)
    page.route('https://**/*', lambda r: r.fulfill(content_type='image/svg+xml',
               body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'))
    page.route('**/_vercel/**', lambda r: r.fulfill(content_type='application/javascript', body=''))
    if missing:
        page.route('**/data/' + STOPS, lambda r: r.fulfill(content_type='application/json', body='{}'))
    page.goto(URL + '/' + query)
    page.locator('.map.leaflet-container').wait_for()
    if width < 760:
        button(page, 'Buka laporan lengkap').click()
    return page, requests, errors


def panel(page):
    button(page, 'Bagikan').click()
    expect(button(page, PNG)).to_be_enabled()
    assert page.locator('.share-panel').evaluate('''e => [e,...e.querySelectorAll('div, th, td, button')]
        .every(n => n.scrollWidth <= n.clientWidth + 1) && e.getBoundingClientRect().bottom <= innerHeight + 1''')
    return page.locator('.share-panel')


def save(page, name, errors):
    with page.expect_download() as download:
        button(page, PNG).click()
    path = OUT / (name + '.png')
    download.value.save_as(path)
    data = path.read_bytes()
    assert data[:8] == bytes.fromhex('89 50 4E 47 0D 0A 1A 0A') and data[12:16] == b'IHDR'
    w, h = struct.unpack('>II', data[16:24])
    assert w == 1080 and 1200 <= h <= 2400 and len(data) > 1000
    assert not errors, errors
    print(name, w, h, len(data), 'bytes, PNG OK, console clean', flush=True)


def pegangsaan(browser, width):
    page, _, errors = start(browser, '?m=rel&p=-6.15407,106.91347', width)
    warning = page.locator('.score + .access-warning')
    expect(warning).to_contain_text('Data jalan kaki terbatas')
    expect(warning).to_contain_text('Jalur di sekitar stasiun ini belum terpetakan dengan baik. '
                                    'Waktu berjalan sebenarnya belum dapat dipastikan.')
    expect(warning).not_to_contain_text('di luar zona')
    expect(page.locator('.score .gauge strong')).to_have_text('70')
    expect(page.locator('.walk-report')).to_contain_text('356 m')
    expect(page.locator('.nearest .walk-time').first).to_contain_text('5 menit jika jalurnya langsung')
    assert warning.evaluate('e => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight')
    p = panel(page)
    lines = ['Pegangsaan Dua · 356 m garis lurus', 'Akses jalan kaki belum dapat dipastikan.',
             'Data jaringan di sekitar stasiun terbatas.']
    for line in lines:
        expect(p).to_contain_text(line)
    button(page, 'Salin Teks WA').click()
    expect(p).to_contain_text('Teks WA disalin')
    text = page.evaluate('navigator.clipboard.readText()')
    assert all(line in text for line in lines) and 'di luar zona' not in text.lower()
    save(page, 'pegangsaan-' + str(width), errors)
    page.close()


def verify(browser):
    for width in (360, 1440):
        pegangsaan(browser, width)

    page, requests, errors = start(browser, '?m=tj&p=-6.2,106.8,%ZZ&p=NaN,0')
    expect(button(page, 'Kereta')).to_have_attribute('aria-pressed', 'true')
    expect(button(page, 'Bagikan')).to_have_count(0)
    page.locator('.map').press('Enter')
    button(page, 'Buka laporan lengkap').click()
    page.get_by_label('Label Pin A').fill('  Kost   Menteng  ')
    assert STOPS not in requests and ZONES not in requests
    p = panel(page)
    assert 'toll-gates.geojson' not in requests and 'arterial-roads.geojson' not in requests, requests
    expect(p).to_contain_text('Kost Menteng')
    expect(p).to_contain_text('TransJakarta terdekat')
    page.screenshot(path=OUT / 'panel-bagikan.png')
    button(page, 'Salin Link').click()
    expect(p).to_contain_text('Link disalin')
    link = page.evaluate('navigator.clipboard.readText()')
    assert parse_qs(urlsplit(link).query)['p'][0].endswith(',Kost Menteng')
    button(page, 'Salin Teks WA').click()
    expect(p).to_contain_text('Teks WA disalin')
    text = page.evaluate('navigator.clipboard.readText()')
    assert text.endswith(link) and 'garis lurus' in text and 'Mikrotrans' in text
    save(page, 'rel', errors)
    page.keyboard.press('Escape')
    expect(p).to_have_count(0)
    panel(page)
    page.evaluate("() => { navigator.clipboard.writeText = async () => { throw new Error('denied') } }")
    button(page, 'Salin Link').click()
    expect(page.get_by_label('Salin manual')).to_have_value(link)
    assert requests.count(STOPS) == 1 and ZONES not in requests, requests
    print('Rel, malformed URL, copy, cache OK', requests)
    page.goto(link)
    button(page, 'Buka laporan lengkap').click()
    expect(page.get_by_label('Label Pin A')).to_have_value('Kost Menteng')
    assert not errors and ZONES not in requests
    page.close()

    for raw, name, expected in [
        ('-6.2035,106.8225,Kost+Galunggung', 'tj-osm', 'Masuk zona jalan kaki ≤800 m'),
        ('-6.2567,106.9417,Rumah+Jatibening', 'tj-lurus', 'Garis lurus saja'),
    ]:
        page, requests, errors = start(browser, '?m=tj&p=' + raw)
        expect(button(page, 'TransJakarta saja')).to_have_attribute('aria-pressed', 'true')
        expect(page.locator('.tj-score')).to_be_visible()
        assert REL not in requests and ZONES not in requests
        page.get_by_role('switch', name='Zona jalan kaki TJ').click()
        expect(page.locator('.tj-zones')).to_contain_text('Zona hijau', timeout=15000)
        p = panel(page)
        print(p.inner_text(), requests, flush=True)
        expect(p).to_contain_text(expected)
        expect(p).to_contain_text('Kereta terdekat')
        assert requests.count(REL) == requests.count(ZONES) == 1 and 'lines.geojson' not in requests
        save(page, name, errors)
        button(page, 'Tutup panel bagikan').click()
        button(page, 'Kereta').click()
        expect(page.locator('.walk-report')).to_be_visible()
        assert requests.count(REL) == 1 and not errors
        page.close()

    page, requests, errors = start(browser, FIVE)
    page.evaluate("() => { navigator.canShare = () => true; navigator.share = async () => { throw new Error('denied') } }")
    expect(page.locator('.pin-header')).to_contain_text('5 lokasi')
    p = panel(page)
    expect(p.locator('thead th')).to_have_count(4)
    expect(p).to_contain_text('Rumah Tebet')
    assert p.locator('table').bounding_box()['y'] + p.locator('table').bounding_box()['height'] <= page.locator('.share-actions').bounding_box()['y']
    page.screenshot(path=OUT / 'tabel-komparasi.png')
    save(page, 'komparasi', errors)
    for slot in ['A', 'E', 'C', 'D']:
        button(p, slot).click()
    button(page, 'Salin Link').click()
    expect(p).to_contain_text('Link disalin')
    pins = parse_qs(urlsplit(page.evaluate('navigator.clipboard.readText()')).query)['p']
    assert [s.split(',')[-1] for s in pins] == ['Rumah Tebet', 'D', 'E']
    assert ZONES not in requests and not errors
    with page.expect_download() as fallback:
        button(page, SHARE).click()
    assert fallback.value.suggested_filename.endswith('.png')
    assert not errors
    page.close()

    for width, height in [(320, 844), (360, 740), (390, 844), (768, 844), (1280, 800), (1440, 844)]:
        page, requests, errors = start(browser, FIVE.replace('Rumah+Tebet', 'W'*24), width, height, missing=True)
        page.evaluate('''() => {
          window.fileSize = 0;
          navigator.canShare = ({files}) => files[0].type === "image/png";
          navigator.share = async ({files}) => window.fileSize = files[0].size;
        }''')
        coarse = page.evaluate("matchMedia('(pointer: coarse)').matches")
        assert coarse == (width < 760)
        p = panel(page)
        expect(p).to_contain_text('Data TJ belum tersedia')
        with page.expect_download() as direct:
            button(page, PNG).click()
        assert direct.value.suggested_filename.endswith('.png')
        assert page.evaluate('window.fileSize') == 0
        if coarse:
            button(page, SHARE).click()
            assert page.evaluate('window.fileSize') > 1000
        else:
            expect(button(page, SHARE)).to_have_count(0)
        assert not errors and ZONES not in requests
        page.close()
        print(width, 'long label, missing partner, native share stub OK')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
        verify(chromium)
        chromium.close()
