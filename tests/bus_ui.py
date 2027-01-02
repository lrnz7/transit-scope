"""Run from the repository root with Python Playwright and Chromium."""

import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright


SERVER = """
import { createServer } from 'vite'
for (const keys of [[], ['brt','transjabo','nonbrt']]) {
  const server = await createServer({
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0 },
    define: { 'import.meta.env.BUS_CATEGORIES': JSON.stringify(keys) },
  })
  await server.listen()
  console.log(server.resolvedUrls.local[0])
}
"""

# Track actual Leaflet canvas paths, including hitboxes that cannot be located in the DOM.
TRACK = """
() => {
  const paths = []
  L.Path.addInitHook(function () {
    if (['#007788', '#BE5821', '#64748b'].includes(this.options.color)) paths.push(this)
  })
  window.busPaths = () => paths.filter(p => p._map)
  window.stops = () => busPaths().filter(p => p instanceof L.CircleMarker)
  window.lines = () => busPaths().filter(p => p instanceof L.Polyline && p.options.opacity)
  window.styles = () => lines().map(p => [p.options.weight, p.options.opacity])
  window.clicks = []
  window.watch = () => busPaths().forEach(p => p.on('click', e => {
    clicks.push([p.options.weight, !!e.originalEvent._stopped])
  }))
}
"""


def check(browser, url, folder, width, available):
    page = browser.new_page(viewport={"width": width, "height": 740}, reduced_motion="reduce")
    page.set_default_timeout(8000)
    requests, errors = [], []

    def respond(route):
        address = route.request.url
        if "/data/bus-" in address:
            name = address.split("/")[-1]
            requests.append(name)
            return route.fulfill(path=folder / name, content_type="application/geo+json")
        if address.startswith(url):
            return route.continue_()
        route.fulfill(content_type="image/svg+xml", headers={"access-control-allow-origin": "*"},
                      body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>')

    page.route("**/*", respond)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.route("https://va.vercel-scripts.com/**", lambda route: route.fulfill(
        content_type="application/javascript", body=""))
    page.goto(url)
    page.locator(".map").press("Enter")
    before = page.locator(".gauge").inner_text()
    brt = page.get_by_role("switch", name="Koridor utama (1–14)")
    other = page.get_by_role("switch", name="Lintas kota (B/D/S/T/P)")
    if not brt.is_visible():
        page.get_by_role("button", name="Lapisan peta").click()
    assert all(s.get_attribute("aria-checked") == "false" for s in [brt, other])
    assert not requests and not errors, errors
    if not available:
        note = page.locator(".bus-note", has_text="Data rute yang redup belum tersedia.")
        assert brt.is_disabled() and other.is_disabled() and note.is_visible()
        page.close()
        return

    page.evaluate(TRACK)
    brt.press("Space")
    page.wait_for_function("lines().length === 1")
    assert sorted(requests) == ["bus-brt-routes.geojson", "bus-brt-stops.geojson"]
    page.evaluate("""() => {
      window.originalRoute = lines()[0]
      originalRoute.fire('click', {latlng: originalRoute.getBounds().getCenter(),
                                   originalEvent: new MouseEvent('click')})
    }""")
    page.locator(".leaflet-popup-content").filter(has_text="Terminal A").wait_for()
    other.press("Space")
    page.wait_for_function("lines().length === 2")
    assert sorted(requests[2:]) == ["bus-transjabo-routes.geojson", "bus-transjabo-stops.geojson"]
    assert page.evaluate("lines()[0] === originalRoute && originalRoute.options.opacity === 1")
    page.locator(".leaflet-popup-content").filter(has_text="Terminal A").wait_for()
    page.locator(".leaflet-popup-close-button").evaluate("el => el.click()")
    other.press("Escape")
    page.evaluate("window.view = lines()[0]._map; void 0")
    for zoom, count in [(12, 0), (13, 2), (14.75, 2), (15, 3), (12, 0), (15, 3)]:
        page.evaluate("z => {view.setZoom(z, { animate: false })}", zoom)
        page.wait_for_function(f"stops().length === {count} && lines().length === 2")
    idle = [[4, 0.45], [3, 0.45]]
    assert page.evaluate("styles()") == idle
    page.evaluate("watch()")
    for point, offset, label, weight in [
        ("lines()[0].getBounds().getCenter()", 6, "1 · Terminal A, Terminal B", 14),
        ("lines()[1].getBounds().getCenter()", 0, "D11 · Terminal B ke C", 6),
        ("stops()[2].getLatLng()", 0, "Halte Uji C", 2),
    ]:
        xy = page.evaluate(f"""() => {{
          const pt = {point}
          view.setView(pt, 15, {{animate:false}})
          return view.latLngToContainerPoint(pt)
        }}""")
        x, y = xy["x"], xy["y"] + offset
        page.wait_for_timeout(100)
        page.mouse.move(x, y)
        page.locator(".bus-tooltip").filter(has_text=label).first.wait_for()
        focused = [[7, 1], [3, 0.15]] if weight == 14 else [[4, 0.15], [6, 1]]
        assert page.evaluate("styles()") == focused
        page.mouse.click(x, y)
        page.locator(".leaflet-popup-content").filter(has_text=label.split(" · ")[-1]).wait_for()
        assert page.evaluate("clicks.at(-1)") == [weight, True]
        # Use an exposed part of the map above the mobile sheet.
        clear = (125, 135) if width < 760 else (x, y + 70)
        page.mouse.move(*clear)
        assert page.evaluate("styles()") == focused
        page.mouse.click(*clear)
        page.locator(".leaflet-popup-content").wait_for(state="detached")
        assert page.evaluate("styles()") == idle
        assert page.locator(".gauge").inner_text() == before
    page.get_by_role("button", name="Bandingkan").click()
    page.get_by_role("button", name="Pin B", exact=True).wait_for(state="attached")
    page.evaluate("() => { view.setView(lines()[0].getBounds().getCenter(), 15, {animate:false}) }")
    page.wait_for_timeout(100)
    page.mouse.click(width / 2, 370 + 6)
    page.locator(".leaflet-popup-content").filter(has_text="Terminal A").wait_for()
    assert not page.locator('.pin[data-slot="B"]').count()
    page.mouse.click(width / 2, 440)
    page.locator(".leaflet-popup-content").wait_for(state="detached")
    assert not page.locator('.pin[data-slot="B"]').count()
    page.mouse.click(width / 2, 440)
    page.locator('.pin[data-slot="B"]').wait_for(state="attached")
    assert len(requests) == 4
    page.get_by_role("button", name="Lapisan peta").click()
    feeder = page.get_by_role("switch", name="Rute pengumpan")
    assert feeder.get_attribute("aria-checked") == "false"
    page.evaluate("view.setView([-6.24,106.81], 12, {animate:false});void 0")
    feeder.click()
    feeder.press("Escape")
    page.wait_for_function("performance.getEntriesByType('resource').filter(e => e.name.includes('bus-nonbrt')).length === 2")
    assert sorted(requests[4:]) == ["bus-nonbrt-routes.geojson", "bus-nonbrt-stops.geojson"]
    assert page.evaluate("lines().length") == 2
    page.evaluate("view.setZoom(13, {animate:false}); void 0")
    page.wait_for_function("lines().length === 3")
    assert page.evaluate("styles()[2]") == [2, 0.45]
    page.evaluate("watch()")
    page.mouse.move(width / 2, 376)
    page.locator(".bus-tooltip").filter(has_text="1A").wait_for()
    assert page.evaluate("lines()[2].options.color") == "#006aff"
    page.mouse.click(width / 2, 376)
    page.locator(".leaflet-popup-content").filter(has_text="1A").wait_for()
    assert page.evaluate("clicks.at(-1)") == [14, True]
    page.evaluate("view.setZoom(12, {animate:false}); void 0")
    assert page.evaluate("styles()[2]") == [5, 1]
    assert page.evaluate("lines()[2].options.color") == "#006aff"
    page.get_by_role("button", name="Tutup informasi bus").click()
    page.wait_for_function("lines().length === 2")
    page.get_by_role("button", name="Lapisan peta").click()
    brt.click()
    assert feeder.get_attribute("aria-checked") == "true"
    brt.click()
    assert feeder.get_attribute("aria-checked") == "true"
    assert not errors, errors
    page.close()


def main():
    with TemporaryDirectory() as folder, sync_playwright() as pw:
        source = Path(folder) / "input"
        shutil.copytree("tests/fixtures/gtfs", source)
        for name, rows in {
            "routes": "feeder,1A,Uji feeder,007788",
            "trips": "feeder,t4,s3",
            "shapes": "s3,-6.24,106.8,1\ns3,-6.24,106.82,2",
            "stop_times": "t4,a,1",
        }.items():
            with (source / (name + ".txt")).open("a") as file:
                print(rows, file=file)
        subprocess.run([sys.executable, "scripts/gtfs_to_geojson.py", source,
                        "--split-categories", "--output", folder], check=True)
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        server = subprocess.Popen(["node", "--input-type=module", "-e", SERVER],
                                  stdout=subprocess.PIPE, text=True)
        try:
            for available in (False, True):
                url = server.stdout.readline().strip()
                assert url.startswith("http"), url
                for width in (1366, 360):
                    check(browser, url, Path(folder), width, available)
                    print(f"PASS width={width} data={available}", flush=True)
        finally:
            server.terminate()
            server.wait()


if __name__ == "__main__":
    main()
