import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from tj_ui import start

URL = os.getenv("TEST_URL", "http://127.0.0.1:4173")
FILE = "/data/toll-roads-planned.geojson"
TITLE = "Konstruksi & rencana tol"


def capture(page, name):
    if folder := os.getenv("FUTURE_SCREENSHOTS"):
        page.screenshot(path=Path(folder) / f"{name}-{page.viewport_size['width']}.png")


def check(browser, width, height):
    page = browser.new_page(viewport=dict(width=width, height=height), has_touch=width < 760,
                            reduced_motion="reduce", service_workers="block")
    page.set_default_timeout(10000)
    errors, requests = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda req: requests.append(req.url) if req.url.endswith(FILE) else None)
    page.route("https://**/*", lambda route: route.fulfill(content_type="image/svg+xml",
               body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'))
    menu = page.get_by_role("button", name="Lapisan peta")
    switch = page.get_by_role("switch", name=TITLE, exact=True)

    def layers(show):
        if menu.get_attribute("aria-expanded") != str(show).lower():
            menu.click()

    for mode in ("tol", "gabungan", "rel"):
        page.goto(f"{URL}/?m={mode}&p=-6.1754,106.8272")
        expect(page.locator(".gauge strong" if mode == "rel" else ".index-score strong")).to_be_visible()
        layers(True)
        expect(switch).not_to_be_checked()
        assert not requests, requests
    print(width, "OFF Tol/Gabungan/Transit: 0 requests")
    switch.scroll_into_view_if_needed()
    assert switch.evaluate("""el => el.previousElementSibling.textContent.includes('Jalur tol aktif')
        && el.clientHeight >= 44 && el.scrollWidth <= el.clientWidth""")
    expect(switch.locator(".future-lines > span")).to_have_text(["Konstruksi", "Rencana (OSM)"])
    for label in ("Tanggal sumber belum tersedia", "tidak memengaruhi skor", "belum diverifikasi BPJT"):
        expect(page.locator("#future-note")).to_contain_text(label)
    assert switch.locator("svg line").evaluate_all("""lines => lines.map(l =>
        [l.getAttribute('stroke'), l.getAttribute('stroke-dasharray')])""") == [
            ["#a16207", "7 4"], ["#947348", "9 7"]]
    page.evaluate("""() => L.Canvas.addInitHook(function() {
        if (this.options.pane === 'future-fill') this.once('add', () => window.view = this._map)
    })""")
    with page.expect_response("**" + FILE) as response:
        switch.press("Space")
    assert response.value.ok and len(requests) == 1
    for pane, z in (("casing", "388"), ("fill", "389")):
        parent = page.locator(f".leaflet-future-{pane}-pane")
        expect(parent).to_have_css("z-index", z)
        expect(parent).to_have_css("pointer-events", "none")
        expect(parent.locator("canvas")).to_have_count(1)
    expect(switch).to_be_checked()
    capture(page, "legend")
    layers(False)
    page.wait_for_function("window.view && !view._animatingZoom")
    for status, title in (("construction", "Konstruksi"), ("proposed", "Rencana (OSM)")):
        point = page.evaluate("""status => {
          const line = Object.values(view._layers).find(l => l.options.pane === 'future-fill'
            && l.feature?.properties.status === status && (status === 'proposed' || l.feature.properties.check_date))
          const coords = line.getLatLngs()
          const target = coords[Math.floor(coords.length/2)]
          const offset = innerWidth < 760 ? L.point(0, -120) : L.point(120, 0)
          const center = view.unproject(view.project(target, 15).subtract(offset), 15)
          view.setView(center, 15, {animate:false})
          const {x,y} = view.latLngToContainerPoint(target)
          return {x,y, ...line.feature.properties, color:line.options.color, dash:line.options.dashArray}
        }""", status)
        assert (point["color"], point["dash"]) == (("#a16207", "7 4") if status == "construction"
                                                    else ("#947348", "9 7"))
        page.wait_for_function("!document.querySelector('.leaflet-zoom-anim')")
        tap = page.touchscreen.tap if width < 760 else page.mouse.click
        tap(point["x"], point["y"])
        popup = page.locator(".leaflet-popup-content")
        for label in (title, point["name"], "Tanggal sumber belum tersedia", "Belum diverifikasi BPJT",
                      "Tidak memengaruhi skor"):
            expect(popup).to_contain_text(label)
        if point.get("check_date"):
            expect(popup).to_contain_text("Cek OSM terakhir " + point["check_date"])
        expect(popup).to_be_in_viewport(ratio=1)
        capture(page, status)
        page.evaluate("void view.closePopup()")
    target = page.evaluate("""() => {
      const point = Object.values(view._layers).find(l => l.options.pane === 'future-fill'
        && l.feature?.properties.status === 'proposed').getLatLngs()[0]
      view.setView(point, 11, {animate:false})
      return view.latLngToContainerPoint(point)
    }""")
    tap(target["x"], target["y"])
    expect(page.locator(".leaflet-popup-content")).to_have_count(0)
    expect(page.locator(".gauge strong")).not_to_have_text("49")
    layers(True)
    switch.click()
    expect(page.locator(".leaflet-future-fill-pane canvas")).to_have_count(0)
    switch.click()
    expect(page.locator(".leaflet-future-fill-pane canvas")).to_have_count(1)
    assert len(requests) == 1 and not errors, (requests, errors)
    print(width, "ON: 1 request, legend, panes, popups and reuse OK")
    page.close()


def offline(browser):
    page = start(browser, offline=True)
    page.wait_for_function('!!navigator.serviceWorker.controller')
    assert not page.evaluate("async path => !!(await caches.match(path))", FILE)
    switch = page.get_by_role("switch", name=TITLE)
    switch.click()
    page.wait_for_function("async path => !!(await caches.match(path))", arg=FILE)
    page.context.set_offline(True)
    page.reload()
    expect(switch).not_to_be_checked()
    switch.click()
    expect(page.locator(".leaflet-future-fill-pane canvas")).to_have_count(1)
    print("PWA: no precache, cached after ON, restored offline")
    page.close()


def retry(browser):
    page = start(browser)
    page.route("**" + FILE, lambda route: route.fulfill(status=503), times=1)
    page.goto(URL + "/?m=gabungan&p=-6.1754,106.8272")
    score = page.locator(".index-score strong")
    expect(score).to_have_text("41/100")
    page.get_by_role("switch", name=TITLE).click()
    alert = page.locator(".layer-list [role=alert]")
    expect(alert).to_contain_text("belum tersedia")
    expect(score).to_have_text("41/100")
    alert.get_by_role("button", name="Coba lagi").click()
    expect(page.locator(".leaflet-future-fill-pane canvas")).to_have_count(1)
    expect(score).to_have_text("41/100")
    print("Gabungan: OFF, failed fetch and retry ON all score 41")
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        retry(browser)
        offline(browser)
        for size in [(1440, 900), (390, 844), (768, 1024), (360, 740)]:
            check(browser, *size)
        browser.close()
