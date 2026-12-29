"""Run against the production preview with Chromium."""
import os
from urllib.parse import parse_qs, urlsplit
from pins_addresses_ui import URL, start, button
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
    page, errors = start(browser, 1366, 768)
    page.add_init_script("delete HTMLElement.prototype.showPopover")
    page.goto(URL + '/?m=rel&p=-6.2,106.8&p=-6.3,106.9&keep=yes')
    button(page, 'Kereta + Tol').click()
    help_button = button(page, 'Tentang fokus penilaian')
    help_button.click()
    expect(page.locator('#priority-help')).to_be_visible()
    help_button.press('Escape')
    expect(page.locator('#priority-help')).to_be_hidden()
    button(page, 'Transit').click()
    page.get_by_role('switch', name='Area dekat stasiun').click()
    expect(page.get_by_text('Area ini mencakup semua jenis kereta.', exact=False)).to_be_visible()
    button(page, 'TransJakarta saja').click()
    stops = page.get_by_role('switch', name='Titik halte skor TJ')
    stops.click()
    expect(page.locator('.leaflet-tjStops-pane canvas')).to_be_attached()
    button(page, 'Hanya ini, Jalan dan Tol').click()
    expect(stops).to_have_attribute('aria-checked', 'false')
    expect(page.locator('.leaflet-tjStops-pane canvas')).to_have_count(0)
    button(page, 'Hapus semua').click()
    params = parse_qs(urlsplit(page.url).query)
    assert 'p' not in params and params['keep'] == ['yes']
    page.reload()
    page.locator('.map.leaflet-container').wait_for()
    expect(page.locator('.pin')).to_have_count(0)
    assert not errors, errors
    page.route('**/data/walk-isochrones.geojson', lambda route: route.fulfill(json={}))
    with page.expect_response(lambda response: 'walk-isochrones.geojson?refresh=' in response.url) as retry:
        page.goto(URL + '/?m=rel&p=-6.2,106.8')
    assert retry.value.ok
    browser.close()
