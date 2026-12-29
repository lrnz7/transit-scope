import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

URL = os.getenv('TEST_URL', 'http://127.0.0.1:4173')
OUT = Path(os.getenv('TOLL_SCREENSHOTS', 'tmp/verify-v7.10.0'))
OUT.mkdir(exist_ok=True, parents=True)
MAIN = '.leaflet-tollMain-pane canvas'
LINKS = '.leaflet-tollLinks-pane canvas'
ROAD = 'toll-roads.geojson'
LINK = 'toll-road-links.geojson'


def verify(browser, width, height):
    page = browser.new_page(viewport=dict(width=width, height=height), reduced_motion='reduce',
                            has_touch=width < 760)
    errors, files = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: files.append(r.url.split('/')[-1]))
    page.set_default_timeout(10000)

    def button(label):
        return page.get_by_role('button', name=label, exact=True)

    def layers(opened):
        control = button('Lapisan peta')
        if control.get_attribute('aria-expanded') != str(opened).lower():
            control.click()

    def switch(label):
        return page.get_by_role('switch', name=label, exact=True)

    def snapshot(name):
        page.evaluate('document.fonts.ready')
        page.wait_for_timeout(450)
        assert page.locator('.sheet-body').evaluate('e => e.scrollWidth <= e.clientWidth')
        page.screenshot(path=OUT / f'{name}-{width}x{height}.png')

    page.goto(URL)
    button('Tol').wait_for()
    page.wait_for_function('navigator.serviceWorker.ready.then(() => true)')
    assert page.evaluate(r'''async () => {
      const cache = await caches.keys()
      for (const name of cache) {
        const entries = await (await caches.open(name)).keys()
        if (entries.some(r => /toll-road(s|-links)\.geojson/.test(r.url))) return false
      }
      return true
    }''')
    layers(True)
    expect(switch('Jalur tol')).not_to_be_checked()
    assert ROAD not in files and LINK not in files
    layers(False)
    button('Tol').click()
    page.wait_for_selector(MAIN)
    assert ROAD in files
    button('Kereta + Tol').click()
    layers(True)
    expect(switch('Jalur tol')).to_be_checked()
    switch('Akses masuk tol').check()
    layers(False)
    snapshot('overview')
    assert LINK not in files
    expect(page.locator(LINKS)).to_have_count(0)
    for _ in range(2):
        button('Perbesar').click()
        page.wait_for_timeout(400)
    page.wait_for_selector(LINKS)
    assert LINK in files
    layers(True)
    switch('Jalur tol').click()
    for pane in (MAIN, LINKS):
        expect(page.locator(pane)).to_have_count(0)
    expect(switch('Akses masuk tol')).to_be_checked()
    layers(False)
    button('Tol').click()
    layers(True)
    expect(switch('Jalur tol')).not_to_be_checked()
    switch('Jalur tol').click()
    layers(False)
    page.wait_for_selector(LINKS)
    button('Perkecil').click()
    expect(page.locator(LINKS)).to_have_count(0)

    for name, point in [('tomang', '-6.1802147,106.7960184'),
                        ('kosambi-2', '-6.0760696,106.6898241'),
                        ('parungkuda', '-6.8581067,106.7665529')]:
        mode = 'gabungan' if name == 'parungkuda' else 'tol'
        page.goto(f'{URL}/?m={mode}&p={point}')
        page.wait_for_selector(LINKS)
        page.wait_for_selector(MAIN)
        if mode == 'gabungan':
            expect(page.locator('.arterial')).to_have_text('Di luar cakupan jalan utama')
            expect(page.locator('.index-score strong')).to_have_text('38/100')
            expect(page.locator('.component-scores')).to_contain_text('Tol100')
        else:
            layers(True)
            switch('Akses masuk tol').check()
            layers(False)
        snapshot(name)
        joint = page.evaluate("""([main, links]) => {
          const a = document.querySelector(main), b = document.querySelector(links)
          const pixels = c => c.getContext('2d').getImageData(0,0,c.width,c.height).data
          const m = pixels(a), l = pixels(b), box = a.getBoundingClientRect()
          for (let i=3; i<m.length; i+=4) {
            const x = box.x + (i>>2)%a.width, y = box.y + Math.floor((i>>2)/a.width)
            if (m[i]>180 && m[i-3]<130 && l[i]>90 && x>0 && x<innerWidth && y>0 && y<innerHeight)
              return [x,y]
          }
        }""", [MAIN, LINKS])
        assert joint, (name, width)
        if name == 'tomang' and width == 1440:
            page.mouse.click(*joint)
            expect(page.locator('.leaflet-popup-content')).to_contain_text('Beroperasi')
        if mode == 'gabungan':
            button('Tol').click()
            expect(page.locator('.index-score strong')).to_have_text('100/100')
    assert not errors, errors
    page.close()
    print(width, 'OK')


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
    for size in [(1440, 900), (390, 844)]:
        verify(browser, *size)
    page = browser.new_page(service_workers='block', reduced_motion='reduce')
    page.route('**/toll-road-links.geojson', lambda route: route.abort(), times=1)
    page.goto(URL + '/?m=tol&p=-6.1802147,106.7960184')
    page.wait_for_selector(MAIN)
    control = page.get_by_role('button', name='Lapisan peta')
    if control.get_attribute('aria-expanded') == 'false':
        control.click()
    page.get_by_role('button', name='Coba lagi', exact=True).click(timeout=6000)
    page.wait_for_selector(LINKS)
    print('Retry OK')
    browser.close()
