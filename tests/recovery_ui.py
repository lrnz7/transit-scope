"""Run against npm run preview with Chromium."""
import os
from playwright.sync_api import expect, sync_playwright
from tj_ui import URL, button, start


def recover(browser, width, height):
    page = start(browser, width, height)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    point = '&p=-6.2035,106.8225'
    held = []
    page.route('**/data/lines.geojson', lambda route: held.append(route))
    page.goto(URL + '/?m=tj' + point)
    if width < 760:
        button(page, 'Buka laporan lengkap').click()
    with page.expect_request('**/data/lines.geojson'):
        button(page, 'Kereta').click()
    expect(page.get_by_text('Memuat data kereta…')).to_be_visible()
    button(page, 'TransJakarta saja').click()
    held.pop().continue_()
    expect(page.get_by_text('Memuat data kereta…')).to_have_count(0)
    expect(button(page, 'TransJakarta saja')).to_have_attribute('aria-pressed', 'true')
    page.unroute('**/data/lines.geojson')

    page.route('**/data/arterial-roads.geojson', lambda r: r.fulfill(status=503), times=1)
    page.goto(URL + '/?m=gabungan' + point)
    if width < 760:
        button(page, 'Buka laporan lengkap').click()
    expect(page.get_by_role('alert')).to_contain_text('sementara')
    page.locator('.calculation summary').click()
    expect(button(page, 'Unduh CSV')).to_be_disabled()
    button(page, 'Coba lagi').click()
    expect(button(page, 'Unduh CSV')).to_be_enabled()
    expect(page.locator('.calculation')).to_contain_text('Skor akhir')
    expect(page.get_by_role('alert')).to_have_count(0)

    def corrupt(route):
        data = route.fetch().json()
        p = data['features'][0]['properties']
        p['neighbors'][p['corridors'][0]]['next'] = 'unknown'
        route.fulfill(json=data)

    # Simulate failure on both the original fetch and the integrity refresh.
    page.route('**/data/stations.geojson*', corrupt, times=2)
    page.goto(URL)
    expect(page.get_by_role('alert')).to_contain_text('Data kereta gagal dimuat')
    expect(page.locator('.map')).to_be_visible()
    button(page, 'Coba lagi').click()
    expect(page.get_by_text('Memuat data kereta…')).to_have_count(0)
    page.locator('#search').fill('Manggarai')
    page.locator('.result-list button').first.click()
    expect(page.locator('.inspector')).to_contain_text('Manggarai')
    assert not errors, errors
    page.close()
    print(width, 'late rail, arterial retry, CSV and inspector recovery OK')


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
        for size in [(1366, 820), (1280, 800), (390, 844), (360, 740)]:
            recover(browser, *size)
        browser.close()
