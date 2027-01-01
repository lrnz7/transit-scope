"""Run against the production preview with Python Playwright and Chromium."""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

URL = os.getenv("TEST_URL", "http://127.0.0.1:4173")
FILE = "/data/admin-boundaries.topojson"
PARSER = "/adminBoundaries-"
CANVAS = "/AdminLayer-"
LINES = ".leaflet-admin-lines-pane canvas"
TINT = ".leaflet-admin-tint-pane canvas"
HIGHLIGHT = ".leaflet-admin-highlight-pane canvas"
PIN = "-6.355722,106.8312697"


def start(browser, width=1440, height=900, offline=False):
    page = browser.new_page(viewport=dict(width=width, height=height), reduced_motion="reduce",
                            has_touch=width < 760, service_workers="allow" if offline else "block")
    page.set_default_timeout(8000)
    errors, requests = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: requests.append(r.url) if any(k in r.url for k in (FILE, PARSER, CANVAS)) else None)
    page.route("https://**/*", lambda r: r.fulfill(content_type="image/svg+xml",
               headers={"access-control-allow-origin": "*"},
               body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'))
    page.route("**/_vercel/**", lambda r: r.fulfill(content_type="application/javascript", body=""))
    return page, requests, errors


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def counts(requests):
    return tuple(sum(key in url for url in requests) for key in (FILE, PARSER, CANVAS))


def layers(page, show=True):
    menu = button(page, "Lapisan peta")
    if menu.get_attribute("aria-expanded") != str(show).lower():
        menu.click()
    return page.get_by_role("switch", name="Batas wilayah", exact=True)


def observe(page):
    page.evaluate("""() => {
      L.Canvas.addInitHook(function() {
        if (['admin-lines','admin-highlight'].includes(this.options.pane))
          this.once('add', () => window.view = this._map)
      })
      window.paths = pane => Object.values(view._layers)
        .filter(l => l instanceof L.Path && l.options.pane === pane)
    }""")


def check(browser, width, height):
    page, requests, errors = start(browser, width, height)
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.goto(URL)
    for label in ["TransJakarta saja", "Tol", "Kereta + Tol", "Transit", "Kereta"]:
        button(page, label).click()
        expect(button(page, label)).to_have_attribute("aria-pressed", "true")
        assert not requests, requests
    print(width, "empty map, switching tabs: 0 dataset and 0 parser requests")
    for mode, selector in [("tol", ".index-score strong"), ("gabungan", ".index-score strong"),
                           ("tj", ".tj-score"), ("rel", ".gauge strong")]:
        requests.clear()
        page.goto(f"{URL}/?m={mode}&p={PIN}")
        expect(page.locator(selector).first).to_be_visible()
        expect(page.locator(".pin-region")).to_have_text("Jakarta Selatan · DKI Jakarta")
        switch = layers(page)
        expect(switch).not_to_be_checked()
        assert counts(requests) == (1, 1, 0), requests
    print(width, "pin via URL, Tol, Gabungan, TJ, rail: each fetched dataset and parser once, no Canvas module")
    assert switch.evaluate("el => el.clientHeight >= 44 && el.scrollWidth <= el.clientWidth")
    assert page.locator(".admin-control").evaluate("e => [e, ...e.children].every(n => n.scrollWidth <= n.clientWidth)")
    expect(page.locator(".admin-legend span")).to_have_text(["Provinsi", "Kab./Kota"])
    observe(page)
    switch.press("Space")
    for selector, z in [(LINES, "360"), (TINT, "355")]:
        expect(page.locator(selector)).to_have_count(1)
        expect(page.locator(selector)).to_have_css("pointer-events", "none")
        expect(page.locator(selector).locator("..")).to_have_css("z-index", z)
    assert page.evaluate("""() => [...paths('admin-lines'), ...paths('admin-tint')]
        .every(p => !p.options.interactive && p.options.renderer instanceof L.Canvas)""")
    osm = button(page, "Peta detail").get_attribute("aria-pressed") == "true"
    assert page.evaluate("a => paths('admin-tint').every(p => !p.options.stroke && p.options.fillOpacity === a)", .08 if osm else .05)
    switch.click()
    expect(page.locator(LINES + "," + TINT)).to_have_count(0)
    switch.click()
    expect(page.locator(LINES)).to_have_count(1)
    assert counts(requests) == (1, 1, 1), requests
    switch.press("Escape")
    expect(button(page, "Lapisan peta")).to_be_focused()
    for zoom, opacity in [(10, [.3, .65]), (12, [.66, .68]), (15, [.54, .46])]:
        page.evaluate("z => {view.setView([-6.35594,106.83131], z, {animate:false})}", zoom)
        if osm:
            opacity.insert(0, .72 if zoom >= 11 else 0)
        expect(page.locator(".admin-label")).to_have_count(22 if not osm and 11 <= zoom < 14 else 0)
        assert page.evaluate("paths('admin-lines').map(p=>p.options.opacity)") == opacity
    target = page.evaluate("""() => {
      const pt = L.latLng(-6.3561649,106.83136)
      view.setView(view.unproject(view.project(pt).add([0, 140])),15,{animate:false})
      return view.latLngToContainerPoint(pt)
    }""")
    tap = page.touchscreen.tap if width < 760 else page.mouse.click
    tap(target["x"], target["y"])
    page.wait_for_function("paths('admin-tint').some(p=>p.feature.properties.osm_id===14525364)")
    layers(page)
    button(page, "Hanya ini, Jalan dan Tol").click()
    expect(switch).not_to_be_checked()
    expect(page.locator(LINES + "," + TINT)).to_have_count(0)
    assert not errors, errors
    print(width, "ON/OFF/ON: 1 request, zoom, keyboard, click-through, Hanya ini OK")
    page.close()


def highlight(browser, width, height):
    page, requests, errors = start(browser, width, height)
    mobile = width < 760
    page.goto(URL)
    expect(page.locator(".station").first).to_be_attached()
    assert counts(requests) == (0, 0, 0)
    observe(page)
    page.evaluate("""() => {
      window.fits = []
      const fit = L.Map.prototype.fitBounds
      L.Map.prototype.fitBounds = function(bounds, options) {
        fits.push(options)
        return fit.call(this, bounds, options)
      }
    }""")
    search = page.locator("#search")
    search.fill("Bekasi")
    expect(page.locator(".region-result")).to_have_count(2)
    assert counts(requests) == (1, 1, 0)
    search.fill("Kabupaten Bogor")
    page.locator(".region-result").press("Enter")
    expect(page.locator(HIGHLIGHT)).to_have_count(1)
    expect(page.locator(".pin")).to_have_count(0)
    page.wait_for_function("fits.length === 1")
    assert counts(requests) == (1, 1, 1)
    expect(page.locator(LINES + "," + TINT)).to_have_count(0)
    close = button(page, "Tutup sorotan")
    expect(close).to_be_focused()
    close.click()
    expect(page.locator(HIGHLIGHT)).to_have_count(0)
    search.fill("Jakarta Pusat")
    page.locator(".region-result").click()
    expect(page.locator(HIGHLIGHT)).to_have_count(1)
    search.fill("Depok")
    expect(page.locator(HIGHLIGHT)).to_have_count(0)
    search.press("Escape")
    # Place a Pin at Monas without reloading the resources.
    page.evaluate("() => {view.setView([-6.1754,106.8272],15,{animate:false}); fits.length = 0}")
    page.locator(".map").press("Enter")
    chip = page.locator(".region-chip:visible")
    expect(chip).to_have_text("Jakarta Pusat · DKI Jakarta")
    before = page.locator(".pin-location").text_content()
    score = page.locator(".gauge strong").text_content()
    chip.press("Space")
    expect(chip).to_have_attribute("aria-pressed", "true")
    page.wait_for_function("fits.length === 1")
    assert page.evaluate("""mobile => {
      const p = paths('admin-highlight')[0], b = p.getBounds()
      const nw = view.latLngToContainerPoint(b.getNorthWest())
      const se = view.latLngToContainerPoint(b.getSouthEast())
      const box = sel => document.querySelector(sel).getBoundingClientRect()
      return !p.options.interactive && p.options.fillOpacity === .12 &&
        nw.y > box('.region-notice').bottom && se.x < box('.map-tools').left &&
        (mobile ? se.y < box('.sheet').top : nw.x > box('.panel').right)
    }""", mobile)
    chip.click()
    expect(page.locator(HIGHLIGHT)).to_have_count(0)
    chip.press("Enter")
    expect(page.locator(HIGHLIGHT)).to_have_count(1)
    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r())))")
    assert page.evaluate("fits.length") == 1
    page.keyboard.press("Escape")
    expect(chip).to_be_focused()
    expect(chip).to_have_attribute("aria-pressed", "false")
    if not mobile:
        switch = layers(page)
        switch.click()
        layers(page, False)
        expect(page.locator(TINT)).to_have_count(1)
        styles = """() => paths('admin-lines').map(p => {
          const {color, weight, opacity, dashArray} = p.options
          return [color, weight, opacity, dashArray]
        })"""
        before_styles = page.evaluate(styles)
        before_labels = page.locator(".admin-label").count()
        chip.click()
        expect(page.locator(TINT)).to_have_count(0)
        expect(page.locator(HIGHLIGHT)).to_have_count(1)
        close.click()
        expect(page.locator(TINT)).to_have_count(1)
        assert page.evaluate(styles) == before_styles
        assert page.locator(".admin-label").count() == before_labels
    if mobile:
        button(page, "Buka laporan lengkap").click()
        page.locator(".pin-region button").tap()
    else:
        chip.click()
    expect(page.locator(HIGHLIGHT)).to_have_count(1)
    tap = page.touchscreen.tap if mobile else page.mouse.click
    x, y = page.evaluate("() => view.latLngToContainerPoint([-6.19,106.84])").values()
    tap(x, y)
    expect(page.locator(HIGHLIGHT)).to_have_count(0)
    assert page.locator(".pin-location").text_content() == before
    assert page.locator(".gauge strong").text_content() == score
    tap(x, y)
    expect(page.locator(".pin-location")).not_to_have_text(before)
    page.goto(f"{URL}/?m=rel&p={PIN}&p=-6.395033,106.845205")
    if mobile:
        button(page, "Buka laporan lengkap").click()
    expect(page.locator("button button")).to_have_count(0)
    page.locator(".slot-pair .region-chip").last.click()
    expect(page.locator(".region-notice")).to_contain_text("Kota Depok")
    expect(button(page, "Pin A")).to_have_attribute("aria-pressed", "true")
    button(page, "Pin B").click()
    expect(page.locator(".region-notice")).to_have_count(0)
    assert not errors, errors
    page.close()
    print(width, "0/0/0, search, padded fit once, single and A/B chips, double tap, keyboard OK")


def highlight_failure(browser):
    page, _, errors = start(browser)
    page.route("**/AdminLayer-*.js", lambda r: r.abort())
    page.goto(f"{URL}/?m=rel&p={PIN}")
    chip = page.locator(".pin-region button")
    expect(chip).to_be_visible()
    before = page.locator(".gauge strong").text_content()
    chip.click()
    expect(page.locator(".region-notice [role=alert]")).to_be_visible()
    expect(chip).to_have_attribute("aria-pressed", "false")
    assert page.locator(".gauge strong").text_content() == before
    button(page, "Tutup sorotan").click()
    expect(chip).to_be_focused()
    assert not errors, errors
    page.close()
    page, requests, errors = start(browser)
    page.goto(URL)
    expect(page.locator(".station").first).to_be_attached()
    page.context.set_offline(True)
    page.locator("#search").fill("Depok")
    expect(page.locator(".results")).to_contain_text("Wilayah belum termuat")
    expect(page.locator(".region-notice")).to_have_count(0)
    assert counts(requests)[2] == 0
    assert not errors, errors
    page.close()
    print("Canvas failure and offline search without cache OK")


def mobile_region(browser, width, height):
    page, requests, errors = start(browser, width, height)
    held = []
    page.route("**" + FILE, lambda route: held.append(route), times=1)
    page.goto(f"{URL}/?m=rel&p=-6.307846,106.713131")
    row = page.locator(".peek-region")
    score = page.locator(".gauge strong")
    expect(row).to_have_text("Memuat wilayah…")
    expect(score).to_be_visible()
    page.wait_for_function("!document.querySelector('.sheet').getAnimations().length")
    y = score.bounding_box()["y"]
    held[0].fulfill(status=503)
    expect(row).to_contain_text("Wilayah belum termuat")
    assert score.bounding_box()["y"] == y
    row.get_by_role("button", name="Coba lagi").click()
    expect(row).to_have_text("Kota Tangerang Selatan · Banten")
    assert score.bounding_box()["y"] == y
    expect(row).to_be_in_viewport(ratio=1)
    assert row.evaluate("e => e.scrollWidth <= e.clientWidth && document.documentElement.scrollWidth <= innerWidth")
    assert counts(requests) == (2, 1, 0) and not errors, (requests, errors)
    print(width, "mobile region loading, retry, stable score, full label OK")
    page.close()


def activation_order(browser, toggle_first):
    page, requests, errors = start(browser)
    page.goto(URL)
    surface = page.locator(".map")
    expect(page.locator(".station").first).to_be_attached()
    if toggle_first:
        layers(page).click()
        expect(page.locator(LINES)).to_have_count(1)
        layers(page, False)
    surface.press("Enter")
    expect(page.locator(".pin-region")).to_have_text("Jakarta Pusat · DKI Jakarta")
    assert counts(requests) == (1, 1, int(toggle_first)), requests
    layers(page).click()
    expect(page.locator(LINES)).to_have_count(int(not toggle_first))
    layers(page, False)
    button(page, "Bandingkan").click()
    surface.press("ArrowRight")
    surface.press("Enter")
    expect(page.locator(".slot-pair .pin-region")).to_have_count(2)
    assert counts(requests) == (1, 1, 1) and not errors, (requests, errors)
    print("ON, A, OFF, B" if toggle_first else "A, ON, B", "dataset/parser/Canvas", counts(requests))
    page.close()


def race(browser):
    page, requests, errors = start(browser)
    page.goto(URL)
    switch = layers(page)
    held = []
    page.route("**" + FILE, lambda r: held.append(r), times=1)
    with page.expect_request("**" + FILE):
        switch.click()
    expect(page.locator(".admin-control [role=status]")).to_be_visible()
    if folder := os.getenv("ADMIN_SCREENSHOTS"):
        page.locator(".admin-control").screenshot(path=Path(folder) / "loading.png")
    assert held
    switch.click()
    page.route("**" + FILE, lambda r: r.fulfill(status=503), times=1)
    switch.click()
    expect(page.locator(".admin-control [role=alert]")).to_be_visible()
    if folder := os.getenv("ADMIN_SCREENSHOTS"):
        page.locator(".admin-control").screenshot(path=Path(folder) / "retry.png")
    button(page, "Coba lagi").click()
    expect(page.locator(LINES)).to_have_count(1)
    held[0].fulfill(status=500)
    page.wait_for_timeout(100)
    expect(page.locator(".admin-control [role=alert]")).to_have_count(0)
    expect(page.locator(LINES)).to_have_count(1)
    assert not errors and sum(url.endswith(FILE) for url in requests) == 3, (requests, errors)
    print("Loading, cancel, 503, retry and stale response OK")
    page.close()


def stalled_lookup(browser):
    page, requests, errors = start(browser)
    held = []
    page.route("**" + FILE, lambda route: held.append(route), times=1)
    page.goto(f"{URL}/?m=gabungan&p=-6.1754,106.8272")
    score = page.locator(".index-score strong")
    expect(score).to_have_text("41/100")
    expect(page.locator(".pin-region")).to_have_text("Memuat wilayah…")
    switch = layers(page)
    switch.click()
    expect(page.locator(".admin-control [role=status]")).to_be_visible()
    switch.click()
    held[0].fulfill(status=503)
    expect(page.locator(".pin-region")).to_have_text("Wilayah belum termuat")
    expect(score).to_have_text("41/100")
    switch.click()
    expect(page.locator(".admin-control [role=alert]")).to_be_visible()
    page.locator(".admin-control").get_by_role("button", name="Coba lagi").click()
    expect(page.locator(LINES)).to_have_count(1)
    expect(page.locator(".pin-region")).to_have_text("Jakarta Pusat · DKI Jakarta")
    expect(score).to_have_text("41/100")
    assert counts(requests) == (2, 1, 1) and not errors, (requests, errors)
    print("Score 41 before response, during 503 and after shared retry with toggle")
    page.close()


def coverage(browser):
    page, requests, errors = start(browser)
    for points, ids in [
        (["-6.1754,106.8272", "-6.183,106.823"], [7625977]),
        ([PIN, "-6.3561649,106.83136"], [5802438, 14525364]),
        (["-6.131,106.86"], [7626002]),
        (["-6.48,106.8"], [14762112]),
    ]:
        page.goto(URL + "/?m=rel&p=" + "&p=".join(points))
        expect(page.locator(".pin").first).to_be_visible()
        observe(page)
        switch = layers(page)
        switch.click()
        expect(page.locator(LINES)).to_have_count(1)
        assert page.evaluate("paths('admin-tint').map(p=>p.feature.properties.osm_id)") == ids
        if ids == [14762112]:
            page.evaluate("""() => {
              view.setView([-6.54,106.8], 12, {animate:false})
              window.alpha = lat => {
                const renderer = paths('admin-tint')[0].options.renderer
                const p = view.latLngToLayerPoint([lat,106.8]).subtract(renderer._bounds.min)
                return renderer._ctx.getImageData(p.x, p.y, 1, 1).data[3]
              }
            }""")
            page.wait_for_function("alpha(-6.48) > 0")
            assert page.evaluate("alpha(-6.595)") == 0
            print("Bogor pixel alpha, regency vs city", page.evaluate("[alpha(-6.48),alpha(-6.595)]"))
        if len(points) == 2:
            button(page, "Hapus semua").click()
            expect(switch).not_to_be_checked()
            expect(page.locator(LINES + "," + TINT)).to_have_count(0)
    for point, message in [("-6.055,106.85", "perairan"), ("-6.0335295,106.734901", "akses kapal")]:
        page.goto(URL + "/?m=rel&p=" + point)
        expect(page.get_by_role("alert")).to_contain_text(message)
        expect(page.locator(".pin, .score")).to_have_count(0)
        observe(page)
        layers(page).click()
        expect(page.locator(LINES)).to_have_count(1)
        assert page.evaluate("paths('admin-tint').map(p=>p.feature.properties.osm_id)") == []
    layers(page, False)
    page.locator("#search").fill("Kepulauan Seribu")
    page.locator(".region-result").click()
    expect(page.locator(HIGHLIGHT)).to_have_count(1)
    assert page.evaluate("paths('admin-highlight').map(p=>p.feature.properties.osm_id)") == [5802442]
    expect(page.locator(".pin, .score")).to_have_count(0)
    assert not errors, errors
    print("A/B dedup, different regions, clear all, islands, sea, Bogor OK")
    page.close()


def png(browser, mode):
    page, requests, errors = start(browser)
    page.goto(f"{URL}/?m={mode}&p={PIN}")
    expect(page.locator(".pin-region")).to_have_text("Jakarta Selatan · DKI Jakarta")
    files = []
    for state in ["off", "on", "off-again"]:
        if state != "off":
            layers(page).click()
            expect(page.locator(LINES)).to_have_count(int(state == "on"))
        button(page, "Bagikan").click()
        with page.expect_download() as result:
            button(page, "Unduh PNG").click()
        file = result.value
        files.append(file.path().read_bytes())
        if folder := os.getenv("ADMIN_SCREENSHOTS"):
            file.save_as(Path(folder) / f"{mode}-{state}.png")
        page.keyboard.press("Escape")
        assert sum(url.endswith(FILE) for url in requests) == 1
    assert files[0] == files[2] and files[0] != files[1] and not errors, errors
    print(mode, "PNG OFF, ON, OFF byte sizes", list(map(len, files)))
    page.close()


def offline(browser):
    page, _, errors = start(browser, offline=True)
    page.goto(URL)
    page.wait_for_function("!!navigator.serviceWorker.controller")
    check = """async () => (await Promise.all((await caches.keys()).map(async key =>
      (await (await caches.open(key)).keys()).map(r=>r.url)))).flat()
      .filter(u=>u.includes('/AdminLayer-')||u.includes('/adminBoundaries-')||u.endsWith('/admin-boundaries.topojson'))"""
    assert not page.evaluate(check)
    page.locator(".map").press("Enter")
    expect(page.locator(".gauge strong")).to_be_visible()
    expect(page.locator(".pin-region")).to_have_text("Jakarta Pusat · DKI Jakarta")
    page.wait_for_function(f"async () => (await ({check})()).length===2")
    assert counts(page.evaluate(check)) == (1, 1, 0)
    switch = layers(page)
    switch.click()
    expect(page.locator(LINES)).to_have_count(1)
    page.wait_for_function(f"async () => (await ({check})()).length===3")
    page.context.set_offline(True)
    page.reload()
    expect(switch).not_to_be_checked()
    page.locator(".map").press("Enter")
    expect(page.locator(".pin-region")).to_have_text("Jakarta Pusat · DKI Jakarta")
    page.locator(".pin-region button").click()
    expect(page.locator(HIGHLIGHT)).to_have_count(1)
    button(page, "Tutup sorotan").click()
    switch.click()
    expect(page.locator(LINES)).to_have_count(1)
    assert not errors, errors
    print("PWA: no dataset/chunk precache, offline after activation OK")
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        for size in [(360, 740), (390, 844), (1440, 900)]:
            highlight(browser, *size)
        highlight_failure(browser)
        for size in [(1440, 900), (390, 844), (768, 1024), (360, 740)]:
            check(browser, *size)
        for size in [(390, 844), (360, 740)]:
            mobile_region(browser, *size)
        for toggle_first in [False, True]:
            activation_order(browser, toggle_first)
        race(browser)
        stalled_lookup(browser)
        coverage(browser)
        for mode in ["rel", "tj"]:
            png(browser, mode)
        offline(browser)
        browser.close()
