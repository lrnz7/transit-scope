"""Run from the repository root with Python Playwright and Chromium."""
import os
import shutil
import subprocess
from playwright.sync_api import sync_playwright


def check(browser, url):
    page = browser.new_page(viewport={"width": 1366, "height": 768}, reduced_motion="reduce")
    errors, workers = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("worker", lambda worker: workers.append(worker.url))
    page.route("https://**", lambda route: route.fulfill(
        content_type="image/svg+xml", headers={"access-control-allow-origin": "*"},
        body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'))
    page.goto(url)
    switch = page.get_by_role("switch", name="Hotspot Akses (Hexbin)")
    osm = page.get_by_role("button", name="OSM (Standar)")
    carto = page.get_by_role("button", name="Bersih (CARTO)")
    tile = page.locator(".leaflet-tile-pane > .leaflet-layer")
    canvas = page.locator(".leaflet-hotspot-pane canvas")

    def filtered():
        return tile.evaluate("el => getComputedStyle(el).filter")

    osm.click()
    assert switch.get_attribute("aria-checked") == "false" and not workers
    assert filtered() == "none"
    switch.press("Space")
    canvas.wait_for()
    assert filtered() == "grayscale(0.8) brightness(1.05)"
    assert canvas.evaluate("el => getComputedStyle(el.parentNode).mixBlendMode") == "multiply"
    assert canvas.evaluate("el => getComputedStyle(el).filter") == "none"
    carto.click()
    assert filtered() == "none"
    osm.click()
    assert filtered() != "none"
    switch.click()
    canvas.wait_for(state="detached")
    assert filtered() == "none"
    switch.click()
    canvas.wait_for()
    assert len(workers) == 1
    page.mouse.move(538, 318)
    tip = page.locator(".hotspot-tooltip")
    assert "Stasiun terdekat" in tip.inner_text()
    print(tip.inner_text(), flush=True)
    pin = page.locator('.pin[data-slot="A"]')
    before = pin.bounding_box()
    page.mouse.click(538, 318)
    page.wait_for_function("x => Math.abs(document.querySelector('.pin').getBoundingClientRect().x-x)>5", arg=before["x"])

    # The actual GTFS line is on a canvas. Center one of its vertices for a real pointer hover.
    page.evaluate("""() => {
      L.Polyline.addInitHook(function () {
        this.once("add", () => { window.view = this._map })
      })
    }""")
    bus = page.get_by_role("switch", name="Transjabodetabek (B/D/S/T/P)")
    bus.click()
    bus.press("Escape")
    page.wait_for_function("!!window.view")
    page.evaluate("""() => {
      view.setView([-6.38382, 106.882], 17, {animate:false})
    }""")
    page.wait_for_timeout(250)
    page.mouse.move(683, 384)
    route = page.locator(".bus-tooltip")
    assert "D11 · Depok - Cawang Sentral via Cibubur" in route.inner_text()
    box = route.bounding_box()
    print(route.inner_text(), box, flush=True)
    assert 180 < box["width"] <= 280 and box["height"] <= 50
    assert not tip.count()

    for width in (1366, 768, 360, 320):
        page.set_viewport_size({"width": width, "height": 740})
        if width < 760:
            assert abs(page.locator(".sheet").bounding_box()["y"] - 504) < 1
        page.locator("#search").fill("Sudirman")
        page.locator(".result-list button").first.wait_for()
        for selector in (".results button", ".map-tools button", ".nearest button"):
            assert page.locator(selector).evaluate_all("""els => els.every(el =>
              !el.offsetWidth || (el.offsetWidth >= 44 && el.offsetHeight >= 44))"""), selector
        page.locator("#search").press("Escape")
        if not switch.is_visible():
            page.get_by_role("button", name="Lapisan peta").click()
        assert page.locator(".layer-list button").evaluate_all(
            "els => els.every(el => el.offsetHeight >= 44 && el.offsetWidth >= 44)")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        switch.press("Escape")
        print(f"PASS width={width}", flush=True)
    assert not errors, errors


if __name__ == "__main__":
    server = subprocess.Popen(["node", "--input-type=module", "-e", """
        import { createServer } from 'vite'
        const server = await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0}})
        await server.listen()
        console.log(server.resolvedUrls.local[0])
    """], env={**os.environ, "VITE_CARTO_API_KEY": "test"}, stdout=subprocess.PIPE, text=True)
    try:
        with sync_playwright() as pw:
            check(pw.chromium.launch(executable_path=shutil.which("chromium")),
                  server.stdout.readline().strip())
    finally:
        server.terminate()
        server.wait()
