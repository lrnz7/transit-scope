"""Run against the production preview with Playwright Chromium."""
import os
from pathlib import Path

from playwright.sync_api import TimeoutError as PlaywrightTimeoutError, expect, sync_playwright

URL = os.getenv("TEST_URL", "http://127.0.0.1:4173")
ZONES = "**/data/walk-isochrones.geojson*"
OVERLAY = ".leaflet-walking-pane canvas"


def start(browser, mobile=False, offline_test=False, query="", requests=None):
    page = browser.new_page(viewport={"width": 360, "height": 740} if mobile else
                            {"width": 1440, "height": 900}, has_touch=mobile,
                            service_workers="allow" if offline_test else "block")
    page.set_default_timeout(10000)
    page.route("**/_vercel/**", lambda r: r.fulfill(content_type="application/javascript", body=""))
    page.route("https://**/*", lambda r: r.fulfill(content_type="image/svg+xml",
               headers={"access-control-allow-origin": "*"},
               body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'))
    if requests is not None:
        page.on("request", lambda req: requests.append(req.url) if "walk-isochrones" in req.url else None)
    page.goto(URL + query)
    page.locator(".map.leaflet-container").wait_for()
    return page


def drop(page):
    page.locator(".map").press("Enter")
    expect(page.locator(".score")).to_be_visible()


def check_circles(page, count):
    page.wait_for_function("""count => Object.values(walkMap._layers).filter(p =>
        p instanceof L.Polygon && p.options.color === '#2568ed').length === count""", arg=count)
    if not count:
        expect(page.locator(".ring-label")).to_have_count(0)


def verify(page, mobile):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    requests = []
    page.on("request", lambda req: requests.append(req.url) if "walk-isochrones" in req.url else None)
    # Drive the actual pin handler at the east-bank coordinate without calling a geocoder.
    assert not page.evaluate("performance.getEntriesByType('resource').some(r=>r.name.includes('walk-isochrones'))")
    page.evaluate("""() => { L.Canvas.addInitHook(function(){
      if(this.options.pane==='jutpi') this.once('add',()=>window.walkMap=this._map)
    }) }""")
    title = page.locator(".layer-title")
    if title.get_attribute("aria-expanded") != "true":
        title.click()
    master = page.get_by_role("switch", name="Rencana jalur kereta 2045")
    master.click()
    page.wait_for_function("!!window.walkMap")
    master.click()
    title.click()
    page.evaluate("void walkMap.setView([-6.264298,106.85750],16,{animate:false})")
    drop(page)
    if mobile:
        page.locator(".grab").click()
    panel = page.locator(".walk-report")
    expect(panel).to_contain_text("Pasar Minggu Baru")
    expect(panel).to_contain_text("di luar zona 15 menit")
    expect(panel).to_contain_text("Sungai")
    assert len(requests) == 1
    score = page.locator(".score").inner_text()
    toggle = panel.get_by_role("switch")
    check_circles(page, 3)
    expect(page.locator(".nearest button .walk-time").first).to_contain_text("menit jika jalurnya langsung")
    expect(page.locator(".station-tag.detail span").first).to_contain_text("garis lurus")
    expect(page.locator(OVERLAY)).to_have_count(0)
    toggle.press("Space")
    expect(page.locator(OVERLAY)).to_have_count(1)
    check_circles(page, 0)
    assert page.evaluate("""Object.values(walkMap._layers).filter(
        p=>p instanceof L.Polygon && p.options.pane==='walking').length===9""")
    assert panel.evaluate("e=>e.scrollWidth<=e.clientWidth")
    assert toggle.bounding_box()["height"] >= 44
    assert score == page.locator(".score").inner_text()
    print(page.viewport_size, panel.locator("dl").inner_text(), flush=True)
    if not mobile:
        page.get_by_role("button", name="Tol", exact=True).click()
        page.get_by_role("button", name="Fokus akses masuk tol").click()
        expect(page.locator(OVERLAY)).to_have_count(0)
        page.get_by_role("button", name="Pulihkan lapisan peta").click()
        expect(page.locator(OVERLAY)).to_have_count(0)
        expect(panel).to_have_count(0)
        page.get_by_role("button", name="Transit", exact=True).click()
        expect(page.locator(OVERLAY)).to_have_count(1)
    toggle.press("Enter")
    expect(page.locator(OVERLAY)).to_have_count(0)
    check_circles(page, 3)
    if not mobile:
        page.get_by_role("button", name="Transit", exact=True).click()
        page.evaluate("void walkMap.setView([-6.21061,106.85015],16,{animate:false})")
        drop(page)
        expect(panel).to_contain_text("Manggarai")
        expect(panel).to_contain_text("Di luar zona terpetakan")
        expect(panel).to_contain_text("65 m dari jalan")
        # Lebak Bulus has more than 250 nodes but still covers less than 0.4 km².
        page.evaluate("void walkMap.setView([-6.289296,106.776488],16,{animate:false})")
        drop(page)
        expect(panel).to_contain_text("Lebak Bulus")
        expect(panel).to_contain_text("Ruas terdekat terputus")
        expect(panel).to_contain_text("Data jalan kaki terbatas")
        page.evaluate("void walkMap.setView([-6.245877,106.887297],16,{animate:false})")
        drop(page)
        expect(panel).to_contain_text("Halim")
        expect(panel).to_contain_text("149 m")
        expect(panel).to_contain_text("Data jalan kaki terbatas")
        page.evaluate("void walkMap.setView([-6.4,106.8],16,{animate:false})")
        drop(page)
        expect(panel).to_contain_text("Pin A ke Depok")
        expect(panel).to_contain_text("di luar zona 15 menit")
        expect(page.locator(".access-warning")).to_have_count(0)
        assert len(requests) == 1
    assert not errors, errors
    page.close()


def toll(browser):
    pin = "&p=-6.15407,106.91347"
    requests = []
    page = start(browser, query="/?m=tol" + pin, requests=requests)
    expect(page.locator(".access-index")).to_be_visible()
    expect(page.locator(".station").first).to_be_attached()
    expect(page.locator(".walk-report")).to_have_count(0)
    # The rail index can finish after the initial networkidle event.
    try:
        page.wait_for_event("request", predicate=lambda r: "walk-isochrones" in r.url, timeout=1500)
    except PlaywrightTimeoutError:
        pass
    assert not requests, requests
    pending = []
    page.route(ZONES, lambda route: pending.append(route), times=1)
    with page.expect_request(ZONES):
        page.get_by_role("button", name="Transit", exact=True).click()
    expect(page.locator(".walk-report")).to_contain_text("Memuat zona")
    page.get_by_role("button", name="Tol", exact=True).click()
    page.get_by_role("button", name="Transit", exact=True).click()
    pending.pop().continue_()
    expect(page.locator(".walk-report")).to_contain_text("Data jalan kaki terbatas")
    for tab in ("Tol", "Transit", "Tol", "Kereta + Tol"):
        page.get_by_role("button", name=tab, exact=True).click()
        if tab == "Tol":
            expect(page.locator(".walk-report")).to_have_count(0)
        else:
            expect(page.locator(".walk-report")).to_contain_text("Data jalan kaki terbatas")
        assert len(requests) == 1, (tab, requests)
    page.close()
    requests = []
    page = start(browser, query="/?m=gabungan" + pin, requests=requests)
    expect(page.locator(".walk-report")).to_contain_text("Data jalan kaki terbatas")
    assert len(requests) == 1, requests
    page.close()
    print("A12 cold Tol 0, Transit 1, reused on tab changes, cold Gabungan 1")


def loading(browser):
    page = start(browser)
    pending = []
    page.route(ZONES, lambda r: pending.append(r))
    with page.expect_request(ZONES):
        drop(page)
    expect(page.locator(".walk-report")).to_contain_text("Memuat zona")
    expect(page.locator(".access-warning")).to_have_count(0)
    pending.pop().continue_()
    expect(page.locator(".walk-report button")).to_be_visible()
    page.close()


def offline(browser):
    page = start(browser, offline_test=True)
    page.evaluate("navigator.serviceWorker.ready.then(()=>true)")
    page.reload()
    page.wait_for_function("!!navigator.serviceWorker.controller")
    assert not page.evaluate("caches.match('/data/walk-isochrones.geojson').then(Boolean)")
    drop(page)
    expect(page.locator(".walk-report button")).to_be_visible()
    page.wait_for_function("caches.match('/data/walk-isochrones.geojson').then(Boolean)")
    page.context.set_offline(True)
    page.reload()
    drop(page)
    page.locator(".walk-report button").click()
    expect(page.locator(OVERLAY)).to_have_count(1)
    print("Runtime cache and offline reload OK")
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        toll(browser)
        loading(browser)
        for status, body in [(404, "{}"), (200, "<html/>"), (200, "{}")]:
            page = start(browser)
            page.route(ZONES, lambda r: r.fulfill(status=status, body=body))
            drop(page)
            expect(page.locator(".walk-report")).to_contain_text("Belum tersedia")
            expect(page.locator(".walk-report button")).to_have_count(0)
            page.close()
        if Path("public/data/walk-isochrones.geojson").exists():
            for mobile in (False, True):
                verify(start(browser, mobile), mobile)
            offline(browser)
        else:
            print("SKIP real zones: optional file absent")
        browser.close()
