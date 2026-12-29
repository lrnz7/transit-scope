"""Run from the repository root with Python Playwright and Chromium."""
import os
import shutil
import subprocess
from playwright.sync_api import sync_playwright


def check(browser, url):
    page = browser.new_page(viewport={"width": 1366, "height": 768}, reduced_motion="reduce")
    errors, workers = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.on("worker", lambda worker: workers.append(worker.url))
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.fulfill(
        content_type="image/svg+xml", headers={"access-control-allow-origin": "*"},
        body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#dce6da"/></svg>'))
    page.route("https://va.vercel-scripts.com/**", lambda route: route.fulfill(
        content_type="application/javascript", body=""))
    page.goto(url)
    switch = page.get_by_role("switch", name="Area dekat stasiun", exact=True)
    osm = page.get_by_role("button", name="Peta detail")
    carto = page.get_by_role("button", name="Peta sederhana")
    tile = page.locator(".leaflet-tile-pane > .leaflet-layer")
    canvas = page.locator(".leaflet-hotspot-pane canvas")

    def filtered():
        page.wait_for_function("""() => {
          const layers = document.querySelectorAll('.map.leaflet-container .leaflet-tile-pane > .leaflet-layer')
          return layers.length === 1 && [...layers[0].querySelectorAll('img.leaflet-tile-loaded')]
            .some(img => img.naturalWidth && img.getBoundingClientRect().width > 100)
        }""", timeout=5000)
        return tile.evaluate("el => getComputedStyle(el).filter")

    assert not page.locator(".pin").count()
    page.evaluate("""() => {
      L.TileLayer.addInitHook(function () {
        this.once("add", () => { window.view = this._map })
      })
    }""")
    osm.click()
    page.wait_for_function("!!window.view")
    assert page.evaluate("view.getZoom() === 11 && view.getCenter().distanceTo([-6.1754,106.8272]) < 1")
    assert switch.get_attribute("aria-checked") == "false" and not workers
    assert filtered() == "none"
    duration = switch.evaluate("""button => new Promise(resolve => {
      const start = performance.now()
      button.click()
      function check() {
        const canvas = document.querySelector('.leaflet-hotspot-pane canvas')
        if (canvas && canvas.getContext('2d').getImageData(canvas.width/2,canvas.height/2,1,1).data[3])
          resolve(performance.now()-start)
        else if (performance.now()-start > 3000) resolve(-1)
        else requestAnimationFrame(check)
      }
      requestAnimationFrame(check)
    })""")
    print(f"First radial canvas: {duration:.1f} ms", flush=True)
    assert duration > 0, "Hotspot canvas did not paint within 3 seconds"
    canvas.wait_for()
    assert filtered() == "grayscale(0.8) brightness(1.05)"
    pane = page.locator(".leaflet-hotspot-pane")
    assert pane.evaluate("el => getComputedStyle(el).mixBlendMode") == "multiply"
    for zoom, expected in [(11, .42), (12, .42), (13.5, .33), (15, .24), (16, .24)]:
        page.evaluate("z => { view.setView([-6.2066,106.8187], z, {animate:false}) }", zoom)
        assert float(pane.evaluate("el => getComputedStyle(el).opacity")) == expected
        print(f"PASS zoom={zoom}, opacity={expected}", flush=True)
    assert canvas.evaluate("el => getComputedStyle(el).filter") == "none"
    for _ in range(3):
        carto.click()
        assert filtered() == "none"
        osm.click()
        assert filtered() != "none"
    switch.click()
    canvas.wait_for(state="detached")
    assert filtered() == "none"
    switch.click()
    canvas.wait_for()
    assert not workers
    page.mouse.move(538, 318)
    tip = page.locator(".hotspot-tooltip")
    assert "Stasiun terdekat" in tip.inner_text()
    print(tip.inner_text(), flush=True)
    pin = page.locator('.pin[data-slot="A"]')
    assert not pin.count()
    page.mouse.click(538, 318)
    pin.wait_for(state="attached")
    page.wait_for_timeout(300)
    bus = page.get_by_role("switch", name="Bus lintas kota (B/D/S/T/P)")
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
    page.mouse.move(1360, 400)
    page.wait_for_function("view.getCenter().lng > 106.8822", timeout=3000)
    page.mouse.move(680, 400)
    page.get_by_role("button", name="Lapisan peta").click()
    page.mouse.move(1338, 45)
    center = page.evaluate("view.getCenter()")
    page.wait_for_timeout(180)
    assert center == page.evaluate("view.getCenter()")
    brt = page.get_by_role("switch", name="Bus koridor utama (1–14)")
    brt.click()
    assert page.get_by_role("switch", name="Rute pengumpan").is_disabled()
    assert page.get_by_text("Data pengumpan belum tersedia.").is_visible()
    brt.click()
    assert not page.locator(".feeder").count()
    plan = page.get_by_role("switch", name="Rencana jalur kereta 2045")
    score = page.locator(".gauge").inner_text()
    plan.click()
    assert plan.get_attribute("aria-checked") == "true"
    assert page.locator(".gauge").inner_text() == score
    plan.click()
    assert plan.get_attribute("aria-checked") == "false"
    plan.press("Escape")

    for width in (1366, 768, 360, 320):
        page.set_viewport_size({"width": width, "height": 740})
        if width < 760:
            page.wait_for_function("""() => {
                const sheet = document.querySelector('main[data-sheet="half"] .sheet')
                if (!sheet?.querySelector('.score')) return false
                const peek = parseFloat(getComputedStyle(sheet).getPropertyValue('--peek'))
                return Math.abs(innerHeight - sheet.getBoundingClientRect().top - peek) < 1
            }""", timeout=5000)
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
        const server = await createServer({
          logLevel:'error', server:{host:'127.0.0.1',port:0},
          define: { 'import.meta.env.BUS_CATEGORIES': JSON.stringify(['brt','transjabo']) },
        })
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
