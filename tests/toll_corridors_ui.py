import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

URL = os.getenv('TEST_URL', 'http://127.0.0.1:4173')
OUT = Path(os.getenv('TOLL_SCREENSHOTS', 'tmp/verify-v7.10.0'))
OUT.mkdir(exist_ok=True, parents=True)
MAIN = '.leaflet-toll-main-fill-pane canvas'
LINKS = '.leaflet-toll-links-pane canvas'
CASING = '.leaflet-toll-main-casing-pane canvas'
MEDIAN = '.leaflet-toll-main-median-pane canvas'
ROAD = 'toll-roads.geojson'
LINK = 'toll-road-links.geojson'


def verify(browser, width, height):
    page = browser.new_page(viewport=dict(width=width, height=height), reduced_motion='reduce',
                            has_touch=width < 760)
    page.add_init_script("""
      const stroke = CanvasRenderingContext2D.prototype.stroke
      CanvasRenderingContext2D.prototype.stroke = function(...args) {
        if (this.canvas.parentElement?.className.includes('leaflet-toll-'))
          this.canvas.lastStroke = [this.strokeStyle, this.lineWidth, this.globalAlpha, this.getLineDash()]
        return stroke.apply(this, args)
      }
    """)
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

    def zoom(label, level):
        button(label).click()
        page.wait_for_function("z => window.tollMap?.getZoom() === z && !tollMap._animatingZoom",
                               arg=level)

    def styles(weight, opacity, detailed=False):
        expected = [(CASING, 391, '#ffffff', weight + 2, 1),
                    (MAIN, 392, '#48443f', weight, opacity)]
        if detailed:
            expected.extend([(LINKS, 390, '#78716c', 1.7, 1), (MEDIAN, 393, '#ffffff', 1, 1)])
        else:
            for selector in (MEDIAN, LINKS):
                expect(page.locator(selector)).to_have_count(0)
        for selector, order, color, size, alpha in expected:
            page.wait_for_function("""([selector,order,color,size,alpha]) => {
              const c = document.querySelector(selector)
              if (!c?.lastStroke) return false
              const [stroke, width, opacity, dash] = c.lastStroke
              return Number(c.parentElement.style.zIndex) === order && stroke === color &&
                Math.abs(size-width)<0.001 && Math.abs(alpha-opacity)<0.001 && !dash.length
            }""", arg=[selector, order, color, size, alpha])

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
    expect(switch('Jalur tol aktif')).not_to_be_checked()
    assert ROAD not in files and LINK not in files
    layers(False)
    page.evaluate("""() => L.Canvas.addInitHook(function() {
      if (this.options.pane === 'toll-main-fill') this.once('add', () => window.tollMap = this._map)
    })""")
    button('Tol').click()
    page.wait_for_selector(MAIN)
    assert ROAD in files
    styles(3.8, 1)
    snapshot('tol')
    button('Kereta + Tol').click()
    layers(True)
    expect(switch('Jalur tol aktif')).to_be_checked()
    switch('Akses masuk tol').check()
    layers(False)
    styles(3.4, 1)
    snapshot('overview')
    zoom('Perkecil', 10)
    styles(3.4, 1)
    zoom('Perbesar', 11)
    styles(3.4, 1)
    assert LINK not in files
    expect(page.locator(LINKS)).to_have_count(0)
    zoom('Perbesar', 12)
    zoom('Perbesar', 13)
    page.wait_for_selector(LINKS)
    assert LINK in files
    styles(5.2, 1, True)
    layers(True)
    switch('Jalur tol aktif').click()
    for pane in (MAIN, LINKS, MEDIAN, CASING):
        expect(page.locator(pane)).to_have_count(0)
    expect(switch('Akses masuk tol')).to_be_checked()
    layers(False)
    button('Tol').click()
    layers(True)
    expect(switch('Jalur tol aktif')).not_to_be_checked()
    switch('Jalur tol aktif').click()
    layers(False)
    page.wait_for_selector(LINKS)
    zoom('Perkecil', 12)
    expect(page.locator(LINKS)).to_have_count(0)

    for name, point in [('tomang', '-6.1802147,106.7960184'),
                        ('kosambi-2', '-6.0760696,106.6898241'),
                        ('rangkasbitung', '-6.3475494,106.2257311'),
                        ('gt-parungkuda', '-6.8581067,106.7665529'),
                        ('parungkuda', '-6.8584,106.7883')]:
        mode = 'gabungan' if name == 'parungkuda' else 'tol'
        page.goto(f'{URL}/?m={mode}&p={point}')
        page.wait_for_selector(LINKS)
        page.wait_for_selector(MAIN)
        if mode == 'gabungan':
            if width < 760:
                button('Buka laporan lengkap').click()
            expect(page.locator('.arterial')).to_have_text('Jalan utama 2,1 km')
            expect(page.locator('.index-score strong')).to_have_text('20/100')
            expect(page.locator('.component-scores')).to_contain_text('Tol52')
            page.locator('.calculation summary').click()
            details = page.locator('.calculation section')
            expect(details).to_contain_text('Kereta 0 · Tol 52')
            expect(details).to_contain_text('Jalan utama 2,1 km (potongan maks. 25% mulai 2.000 m)')
            expect(details).to_contain_text('Skor akhir: 20')
            details.scroll_into_view_if_needed()
            snapshot(name)
            button('Tol').click()
            expect(page.locator('.index-score strong')).to_have_text('52/100')
            continue
        else:
            layers(True)
            switch('Akses masuk tol').check()
            layers(False)
        styles(5.6, 1, True)
        if name == 'rangkasbitung':
            expect(page.locator('.gate-tag').first).to_contain_text('Rangkasbitung')
            ramp = page.evaluate('''async () => (await (await fetch('/data/toll-road-links.geojson')).json())
              .features.some(f => f.geometry.coordinates.some(([x,y]) => x===106.22573 && y===-6.34755))''')
            assert ramp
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
        if name == 'gt-parungkuda':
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
