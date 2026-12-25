"""Run against a production preview so Chromium also exercises Workbox."""
import os

from playwright.sync_api import expect, sync_playwright

URL = os.getenv("TEST_URL", "http://127.0.0.1:4173")
DATA = "**/data/tj-stops.geojson"
CANVAS = ".leaflet-tjStops-pane canvas"


def start(browser, width=1440, height=900, offline=False):
    page = browser.new_page(viewport={"width": width, "height": height}, has_touch=width < 760,
                            reduced_motion="reduce", service_workers="allow" if offline else "block")
    page.set_default_timeout(8000)
    page.route("https://**/*", lambda r: r.fulfill(content_type="image/svg+xml",
               body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'))
    page.route("**/_vercel/**", lambda r: r.fulfill(content_type="application/javascript", body=""))
    page.goto(URL)
    page.locator(".map.leaflet-container").wait_for()
    expect(button(page, "Rel Saja")).to_have_attribute("aria-pressed", "true")
    return page


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def verify(browser, width, height):
    page = start(browser, width, height)
    errors, requests = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route(DATA, lambda r: requests.append(r) or r.continue_())
    page.locator(".map").press("Enter")
    expect(page.locator(".score")).to_be_visible()
    before = page.locator(".score").inner_text()
    stations = page.locator(".station").count()
    assert stations and not requests
    assert not page.evaluate("performance.getEntriesByType('resource').some(r=>r.name.includes('tj-stops'))")
    button(page, "TransJakarta saja").click()
    expect(page.locator(".tj-score")).to_contain_text("Estimasi jarak lurus")
    expect(page.locator(".station,.walk-report,.calculation")).to_have_count(0)
    expect(page.locator(".tj-details li")).to_have_count(3)
    assert page.locator(".sheet-body").evaluate("e=>e.scrollWidth<=e.clientWidth")
    if width < 760:
        page.wait_for_function("document.querySelector('.tj-score').getBoundingClientRect().bottom<=innerHeight")
        button(page, "Buka laporan").click()
        expect(page.locator(".tj-note")).to_be_visible()
    else:
        if page.locator(".layer-title").get_attribute("aria-expanded") == "false":
            page.locator(".layer-title").click()
        page.get_by_role("switch", name="Titik halte skor TJ").click()
        expect(page.locator(CANVAS)).to_have_count(1)
    button(page, "Rel Saja").click()
    expect(page.locator(CANVAS)).to_have_count(0)
    expect(page.locator(".station")).to_have_count(stations)
    assert page.locator(".score").inner_text() == before
    button(page, "TransJakarta saja").click()
    # An actual map click should change the results without a second HTTP request.
    if width < 760:
        button(page, "Ringkas laporan").click()
    old = page.locator(".tj-details").text_content()
    page.locator(".map").click(position={"x": width // 2, "y": 150})
    expect(page.locator(".tj-details")).not_to_have_text(old)
    if width >= 760:
        button(page, "Bandingkan").click()
        page.locator(".map").press("Enter")
        expect(page.locator(".tj-pins button")).to_have_count(2)
        button(page, "Pin A").click()
        expect(page.locator(".tj-score")).to_be_visible()
        button(page, "Rel Saja").click()
        expect(page.locator(".comparison")).to_be_visible()
    assert len(requests) == 1 and not errors, (len(requests), errors)
    print("TJ pin, mode, viewport", width, height, "OK")
    page.close()


def recover(browser):
    page = start(browser)
    page.locator(".map").press("Enter")
    pending = []
    page.route(DATA, lambda r: pending.append(r))
    button(page, "TransJakarta saja").click()
    expect(page.locator(".sheet [role=status]")).to_contain_text("Memuat halte")
    button(page, "Rel Saja").click()
    expect(page.locator(".score")).to_be_visible()
    button(page, "TransJakarta saja").click()
    assert len(pending) == 1
    pending[0].fulfill(status=503)
    expect(page.locator(".tj-error")).to_be_visible()
    page.unroute(DATA)
    button(page, "Coba lagi").click()
    expect(page.locator(".tj-score")).to_be_visible()
    print("TJ pending request and retry OK")
    page.close()


def offline(browser):
    page = start(browser, offline=True)
    page.wait_for_function("!!navigator.serviceWorker.controller")
    assert not page.evaluate("caches.match('/data/tj-stops.geojson').then(Boolean)")
    button(page, "TransJakarta saja").click()
    page.wait_for_function("caches.match('/data/tj-stops.geojson').then(Boolean)")
    page.context.set_offline(True)
    page.reload()
    page.locator(".map.leaflet-container").wait_for()
    expect(button(page, "Rel Saja")).to_have_attribute("aria-pressed", "true")
    button(page, "TransJakarta saja").click()
    page.locator(".map").press("Enter")
    expect(page.locator(".tj-score")).to_be_visible()
    print("TJ runtime cache and offline reload OK")
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        for size in [(1440, 900), (768, 800), (360, 740), (320, 568)]:
            verify(chromium, *size)
        recover(chromium)
        offline(chromium)
        chromium.close()
