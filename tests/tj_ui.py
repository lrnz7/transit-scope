"""Run against a production preview so Chromium also exercises Workbox."""
import json
import os
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import expect, sync_playwright

URL = os.getenv("TEST_URL", "http://127.0.0.1:4173")
DATA = "**/data/tj-stops.geojson"
CANVAS = ".leaflet-tjStops-pane canvas"
ACCESS = ".leaflet-tjAccess-pane canvas"


def start(browser, width=1440, height=900, offline=False):
    page = browser.new_page(viewport={"width": width, "height": height}, has_touch=width < 760,
                            reduced_motion="reduce", service_workers="allow" if offline else "block")
    page.set_default_timeout(8000)
    page.route("https://**/*", lambda r: r.fulfill(content_type="image/svg+xml",
               body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'))
    page.route("**/_vercel/**", lambda r: r.fulfill(content_type="application/javascript", body=""))
    page.goto(URL)
    page.locator(".map.leaflet-container").wait_for()
    expect(button(page, "Kereta")).to_have_attribute("aria-pressed", "true")
    return page


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def verify(browser, width, height):
    page = start(browser, width, height)
    errors, requests, zones = [], [], []
    page.route("**/data/tj-isochrones.geojson", lambda route:
               zones.append(route) or route.fulfill(content_type="text/html", body="<html/>"))
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route(DATA, lambda r: requests.append(r) or r.continue_())
    page.locator(".map").press("Enter")
    expect(page.locator(".score")).to_be_visible()
    before = page.locator(".score").inner_text()
    stations = page.locator(".station").count()
    assert stations and not requests
    assert not page.evaluate("performance.getEntriesByType('resource').some(r=>r.name.includes('tj-stops'))")
    button(page, "TransJakarta saja").click()
    expect(page.locator(".tj-score")).to_contain_text("Jarak garis lurus")
    expect(page.locator(ACCESS)).to_have_count(1)
    expect(page.locator(".station,.walk-report,.calculation")).to_have_count(0)
    expect(page.locator(".tj-details li")).to_have_count(3)
    assert page.locator(".sheet-body").evaluate("e=>e.scrollWidth<=e.clientWidth")
    if width < 760:
        page.wait_for_function("document.querySelector('.tj-score').getBoundingClientRect().bottom<=innerHeight")
        button(page, "Buka laporan lengkap").click()
        expect(page.locator(".tj-note")).to_be_visible()
    else:
        if page.locator(".layer-title").get_attribute("aria-expanded") == "false":
            page.locator(".layer-title").click()
        page.get_by_role("switch", name="Titik halte skor TJ").click()
        expect(page.locator(CANVAS)).to_have_count(1)
    switch = page.get_by_role("switch", name="Zona jalan kaki TJ")
    expect(switch).to_have_attribute("aria-checked", "false")
    expect(page.locator(".tj-details")).to_contain_text("Zona jalan kaki TJ nonaktif")
    assert not zones
    baseline = page.locator(".tj-score").inner_text()
    switch.click()
    expect(page.locator(".tj-zones")).to_contain_text("Zona belum tersedia")
    expect(page.locator(".tj-details")).to_contain_text("data gagal dimuat")
    assert len(zones) == 1 and page.locator(".tj-score").inner_text() == baseline
    button(page, "Coba lagi").click()
    expect(page.locator(".tj-zones")).to_contain_text("Zona belum tersedia")
    assert len(zones) == 2
    assert page.locator(".sheet-body").evaluate("e=>e.scrollWidth<=e.clientWidth")
    switch.click()
    expect(switch).to_have_attribute("aria-checked", "false")
    button(page, "Kereta").click()
    expect(page.locator(CANVAS)).to_have_count(0)
    expect(page.locator(ACCESS)).to_have_count(0)
    expect(page.locator(".station")).to_have_count(stations)
    assert page.locator(".score").inner_text() == before
    button(page, "TransJakarta saja").click()
    # An actual map click should change the results without a second HTTP request.
    if width < 760:
        button(page, "Ringkas laporan").click()
    old = page.locator(".tj-details").text_content()
    # Keep the tap on land and above the sheet and attribution on short phones.
    dx, dy = (85, -110) if height < 640 else (45, -40)
    page.locator(".map").click(position={"x": width // 2 + dx, "y": height // 2 + dy})
    expect(page.locator(".tj-details")).not_to_have_text(old)
    if width >= 760:
        button(page, "Bandingkan").click()
        page.locator(".map").press("Enter")
        expect(page.locator(".tj-pins button")).to_have_count(2)
        button(page, "Pin A").click()
        expect(page.locator(".tj-score")).to_be_visible()
        button(page, "Kereta").click()
        expect(page.locator(".comparison")).to_be_visible()
    assert len(requests) == 1 and not errors, (len(requests), errors)
    print("TJ pin, mode, viewport", width, height, "OK")
    page.close()


def coverage(browser, width):
    page = start(browser, width, 800)
    for coord, name, status, other, total in [
        ("-6.20535,106.84773", "Tugu Proklamasi", "belum masuk cakupan zona", "Pasar Rumput", "37"),
        ("-6.2567,106.9417", "Jatibening 2", "Zona halte ini gagal dibuat", "Jatibening 1", "40"),
    ]:
        page.goto(URL + "/?m=tj&w=network&p=" + coord)
        expect(page.locator(".tj-score strong")).to_have_text(total, timeout=20000)
        if width < 760:
            button(page, "Buka laporan lengkap").click()
        expect(page.locator(".tj-estimate")).to_contain_text("Bonus dengan zona")
        winner = page.locator(".tj-details section").first
        expect(winner).to_contain_text(name)
        expect(winner).to_contain_text(status)
        zones = page.locator(".tj-zones p")
        expect(zones).to_contain_text(other)
        expect(zones).to_contain_text("milik halte lain")
        if name == "Tugu Proklamasi":
            expect(page.locator(".tj-details .breakdown dd").first).to_have_text("26,85 / 60")
        for block in (winner, zones):
            block.scroll_into_view_if_needed()
            expect(block).to_be_in_viewport(ratio=1)
            assert block.evaluate("""e => [e, ...e.querySelectorAll('p, div')].every(
                n => n.scrollWidth <= n.clientWidth && n.scrollHeight <= n.clientHeight)""")
        print(name, width, total, "hybrid, winner and map OK")
    page.close()


def recover(browser):
    page = start(browser)
    page.locator(".map").press("Enter")
    pending = []
    page.route(DATA, lambda r: pending.append(r))
    button(page, "TransJakarta saja").click()
    expect(page.locator(".sheet [role=status]")).to_contain_text("Memuat halte")
    expect(page.locator(ACCESS)).to_have_count(0)
    button(page, "Kereta").click()
    expect(page.locator(".score")).to_be_visible()
    button(page, "TransJakarta saja").click()
    assert len(pending) == 1
    pending[0].fulfill(status=503)
    expect(page.locator(".tj-error")).to_be_visible()
    expect(page.locator(ACCESS)).to_have_count(0)
    page.unroute(DATA)
    button(page, "Coba lagi").click()
    expect(page.locator(".tj-score")).to_be_visible()
    expect(page.locator(ACCESS)).to_have_count(1)
    print("TJ pending request and retry OK")
    page.close()


def geometry(browser):
    page = start(browser)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    # Inspect the real Leaflet layers without exposing the map in production code.
    page.evaluate("""() => {
      L.Canvas.addInitHook(function() {
        if (this.options.pane === 'tjAccess') this.once('add', () => window.tjMap = this._map)
      })
      window.tjLayers = () => Object.values(tjMap._layers).filter(l => l.options?.pane === 'tjAccess')
    }""")
    surface = page.locator(".map")
    surface.press("Enter")
    button(page, "TransJakarta saja").click()
    page.wait_for_function("!!window.tjMap")
    data = json.loads(Path("public/data/tj-stops.geojson").read_bytes())
    coords = {f["properties"]["stop_id"]: f["geometry"]["coordinates"] for f in data["features"]}

    def drop(lat, lon):
        # A same-zoom pan rounds the viewport center to a pixel. Supply the exact test pin.
        page.evaluate("""xy => {
          tjMap.setView(xy, 14, {animate:false})
          tjMap.fire('click', {latlng: L.latLng(xy), layerPoint: tjMap.latLngToLayerPoint(xy)})
        }""", [lat, lon])
        page.wait_for_function("""xy => tjLayers().some(l => l instanceof L.Circle &&
            l.getLatLng().equals(xy))""", arg=[lat, lon])

    def check(count):
        expect(page.locator(ACCESS)).to_have_count(int(count > 0))
        if not count:
            assert page.evaluate("tjLayers().length") == 0
            return
        rings, lines, ends = page.evaluate("""() => [
          tjLayers().filter(l => l instanceof L.Circle).map(l => [l.getRadius(), l.options.color]),
          tjLayers().filter(l => l instanceof L.Polyline).map(l => ({
            end: [l.getLatLngs()[1].lng, l.getLatLngs()[1].lat],
            color: l.options.color, dashed: !!l.options.dashArray, opacity: l.options.opacity
          })),
          tjLayers().filter(l => l instanceof L.CircleMarker && !(l instanceof L.Circle)).length
        ]""")
        assert len(rings) == count and all(radius == 1200 for radius, _ in rings)
        assert len(lines) == ends == 3 * count
        assert sum(not line["dashed"] for line in lines) == count
        return lines

    drop(-6.250507, 106.873562)
    expect(page.locator(".tj-score strong")).to_have_text("100")
    lines = check(1)
    assert all(line["color"] == "#2568ed" for line in lines)
    assert next(line["end"] for line in lines if not line["dashed"]) == coords["G00719"]

    if Path("public/data/tj-isochrones.geojson").exists():
        toggle = page.get_by_role("switch", name="Zona jalan kaki TJ")
        zone_canvas = page.locator(".leaflet-tjZones-pane canvas")
        distance = page.locator(".tj-details .breakdown dd").first.inner_text()
        toggle.click()
        expect(zone_canvas).to_have_count(1, timeout=20000)
        expect(page.locator(".tj-estimate")).to_contain_text("Bonus dengan zona")
        assert page.locator(".tj-details .breakdown dd").first.inner_text() == distance
        assert page.evaluate("""() => [3,6,9].includes(Object.values(tjMap._layers)
            .filter(l => l instanceof L.Polygon && l.options.pane === 'tjZones').length)""")
        toggle.click()
        expect(zone_canvas).to_have_count(0)
        expect(page.locator(".tj-score strong")).to_have_text("100")
        print("TJ network polygons and Euclidean rollback OK")
    else:
        print("SKIP: no full TJ GeoJSON for Canvas test")

    for lat, lon, name in [(-6.133377, 106.792730, "Jembatan Tiga"),
                           (-6.142928, 106.890928, "Sunter Kelapa Gading")]:
        drop(lat, lon)
        expect(page.locator(".tj-details ol li").first).to_contain_text(name + " Arah Selatan")
        if name == "Sunter Kelapa Gading":
            expect(page.locator(".tj-details section").nth(1)).to_contain_text(name + " Arah Selatan")
        toggle.click()
        expect(page.locator(".tj-zones")).to_contain_text(name)
        expect(page.locator(".tj-zones")).not_to_contain_text(name + " Arah")
        expected = "Pin masuk zona jalan kaki 800 m" if name == "Sunter Kelapa Gading" else "Pin di luar zona jalan kaki 1,2 km"
        expect(page.locator(".tj-details")).to_contain_text(expected)
        toggle.click()

    drop(-6.20535, 106.84773)
    expect(page.locator(".tj-score strong")).to_have_text("60")
    points = page.locator(".tj-details .breakdown dd").first
    expect(points).to_have_text("26,85 / 60")
    print("Tugu Proklamasi", points.inner_text(), flush=True)

    # At this pin, the weighted winner is outside the nearest three physical stops.
    drop(-6.185254, 106.90716)
    lines = check(1)
    assert next(line["end"] for line in lines if not line["dashed"]) == coords["G00171"]
    assert sorted(line["end"] for line in lines if line["dashed"]) == sorted([coords["B00041P"], coords["B02856P"]])
    expect(page.locator(".tj-details ol")).not_to_contain_text("G00171")

    route = page.locator(".tj-details a.directions")
    query = parse_qs(urlparse(route.get_attribute("href")).query)
    assert query["origin"] == ["-6.185254,106.90716"] and query["travelmode"] == ["walking"]
    assert list(map(float, query["destination"][0].split(","))) == coords["G00171"][::-1]

    drop(-6.406, 106.82466)
    expect(page.locator(".tj-score strong")).to_have_text("0")
    expect(route).to_have_count(0)
    lines = check(1)
    assert all(line["color"] == "#788394" and line["opacity"] < 0.7 for line in lines)
    assert next(line["end"] for line in lines if not line["dashed"]) == coords["B00106P"]
    end = page.evaluate("xy => tjMap.latLngToContainerPoint(xy)", coords["B00106P"][::-1])
    page.mouse.move(end["x"], end["y"])
    expect(page.locator(".tj-tooltip")).to_contain_text("Di luar 1,2 km")

    drop(-6.250507, 106.873562)
    button(page, "Bandingkan").click()
    drop(-6.2056, 106.8223)
    lines = check(2)
    for color in ("#2568ed", "#ed6710"):
        assert sum(line["color"] == color for line in lines) == 3
    button(page, "Hapus Pin B").click()
    check(1)
    button(page, "Hapus Pin A").click()
    check(0)
    expect(button(page, "Satu lokasi")).to_have_count(0)
    drop(-6.2056, 106.8223)
    button(page, "Satu lokasi").click()
    box = page.locator(".tj-pin").bounding_box()
    page.mouse.move(box["x"] + 20, box["y"] + 20)
    page.mouse.down()
    page.mouse.move(box["x"] + 80, box["y"] + 60, steps=5)
    page.mouse.up()
    expect(page.locator(".pin-info")).not_to_contain_text("-6.20560")
    check(1)
    for tab in ("Kereta", "Tol", "Kereta + Tol"):
        button(page, tab).click()
        check(0)
        expect(page.locator(".tj-tooltip")).to_have_count(0)
        expect(page.locator(".station").first).to_be_attached()
        if tab != "Kereta":
            button(page, "Transit").click()
        button(page, "TransJakarta saja").click()
        check(1)
    assert not errors, errors
    print("TJ radius, winner, outside, comparison, dragging and cleanup OK")
    page.close()


def offline(browser):
    page = start(browser, offline=True)
    page.wait_for_function("!!navigator.serviceWorker.controller")
    assert not page.evaluate("caches.match('/data/tj-stops.geojson').then(Boolean)")
    assert not page.evaluate("caches.match('/data/tj-isochrones.geojson').then(Boolean)")
    button(page, "TransJakarta saja").click()
    page.wait_for_function("caches.match('/data/tj-stops.geojson').then(Boolean)")
    page.context.set_offline(True)
    page.reload()
    page.locator(".map.leaflet-container").wait_for()
    expect(button(page, "Kereta")).to_have_attribute("aria-pressed", "true")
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
        for width in (360, 1440):
            coverage(chromium, width)
        recover(chromium)
        geometry(chromium)
        offline(chromium)
        chromium.close()
