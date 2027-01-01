"""Run against the production preview. Set GT_SCREENSHOTS to capture the views."""
import json
import os
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import expect, sync_playwright
from tj_ui import URL, button, start

GATES = json.loads(Path("public/data/toll-gates.geojson").read_bytes())["features"]
UNNAMED = [g for g in GATES if not g["properties"]["name"]]
UNKNOWN, = [g for g in UNNAMED if not g["properties"].get("highway_name")]


def kosambi(browser, width, height):
    page = start(browser, width, height)
    east = "Jl. M. Husni Thamrin"
    west = "Jl. Raya Kosambi Barat"
    coords = {g["properties"]["osm_ref"]: g["geometry"]["coordinates"] for g in GATES}
    for node, order, meters in [
        ("7946410271", ["7946410271", "13962275667", "12254426164"], ["0 m", "35 m", "1,2 km"]),
        ("12254426164", ["12254426164", "13962275667", "7946410271"], ["0 m", "1,2 km", "1,2 km"]),
    ]:
        lon, lat = coords["node/" + node]
        page.goto(f"{URL}/?m=tol&p={lat},{lon}")
        expect(page.locator(".index-score strong")).to_have_text("100/100")
        labels = page.locator(".gate-tag:visible")
        expect(labels).to_have_count(2)
        expect(labels.filter(has_text=east)).to_contain_text("2 akses")
        expect(labels.filter(has_text=west)).to_have_count(1)
        if width < 760:
            button(page, "Buka laporan lengkap").click()
        rows = page.locator(".gate-list li")
        expect(rows).to_have_count(2)
        expect(rows.filter(has_text=east).locator("a")).to_have_count(2)
        expect(rows.filter(has_text=east)).to_contain_text("Jarak antarakses 34,7 m")
        expect(rows.filter(has_text=west).locator("a")).to_have_count(1)
        routes = page.locator(".gate-route")
        expect(routes.locator("span:last-of-type")).to_have_text(meters)
        for index, target in enumerate(order):
            link = routes.nth(index).get_by_role("link")
            expect(link).to_be_visible()
            x, y = coords["node/" + target]
            url = urlparse(link.get_attribute("href"))
            assert (url.scheme, url.netloc, url.path) == ("https", "www.google.com", "/maps/dir/")
            assert parse_qs(url.query) == {
                "api": ["1"], "origin": [f"{lat},{lon}"], "destination": [f"{y},{x}"],
                "travelmode": ["driving"],
            }
            assert url.query.endswith("&travelmode=driving")
            assert f"pilihan {index + 1}" in link.get_attribute("aria-label")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.close()
    print(width, "Kosambi east/west labels, distances, route order and scores OK")


def verify(browser, width, height):
    page = start(browser, width, height)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    menu = button(page, "Lapisan peta")
    mobile = width < 760

    def layers(show):
        if menu.get_attribute("aria-expanded") != str(show).lower():
            menu.click()

    def capture(name):
        if folder := os.getenv("GT_SCREENSHOTS"):
            page.evaluate("document.fonts.ready")
            page.screenshot(path=Path(folder) / f"{name}-{width}.png")

    page.evaluate("""() => {
      const draw = CanvasRenderingContext2D.prototype.drawImage
      CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
        if (this.canvas.closest('.leaflet-toll-gates-pane'))
          this.canvas.symbol = [image.src, ...args.slice(-2)]
        return draw.call(this, image, ...args)
      }
      L.Canvas.addInitHook(function() {
        if (this.options.pane === 'toll-gates') this.once('add', () => window.view = this._map)
      })
    }""")
    button(page, "Tol").click()
    layers(True)
    gates = page.get_by_role("switch", name="Akses masuk tol", exact=True)
    active = page.get_by_role("switch", name="Jalur tol aktif", exact=True)
    future = page.get_by_role("switch", name="Konstruksi & rencana tol", exact=True)
    gates.check()
    expect(active).to_be_checked()
    future.check()
    expect(page.locator(".leaflet-future-fill-pane canvas")).to_have_count(1)
    canvas = page.locator(".leaflet-toll-gates-pane canvas")
    expect(canvas).to_have_count(1)
    expect(page.locator(".leaflet-toll-gates-pane .gate-symbol")).to_have_count(0)
    expect(page.locator(".leaflet-toll-gates-pane")).to_have_css("z-index", "455")
    actual = page.evaluate("""() => {
      window.markers = () => Object.values(view._layers)
        .filter(l => l instanceof L.CircleMarker && l.options.pane === 'toll-gates')
      view.setView([-6.45,106.78],8,{animate:false})
      return markers().map(l => {
        const {lat,lng} = l.getLatLng()
        return [lng, lat, l.getTooltip().getContent().textContent]
      })
    }""")
    assert len(actual) == len(GATES) == 280
    assert len(UNNAMED) == 79
    ordered = sorted(GATES, key=lambda g: g["geometry"]["coordinates"])
    for gate, (x, y, label) in zip(ordered, sorted(actual), strict=True):
        assert [x, y] == gate["geometry"]["coordinates"]
        p = gate["properties"]
        assert label == (p["name"] or ("Akses masuk · " + p["highway_name"]
                         if p.get("highway_name") else "Akses masuk tol tanpa nama"))
    for zoom, size, weights in [(11, 8, [5.8, 3.8]), (12, 14, [5.8, 3.8]),
                                (13, 20, [7.6, 5.6, 1]), (16, 20, [7.6, 5.6, 1])]:
        page.evaluate("""z => { view.setView([-6.1802147,106.7960184],z,{animate:false}) }""", zoom)
        swatch = gates.locator(".gate-symbol")
        expect(swatch).to_have_css("background-size", "20px auto" if zoom >= 13 else "14px auto")
        source = swatch.evaluate("el => getComputedStyle(el).backgroundImage.slice(5,-2)")
        assert source
        page.wait_for_function("""([src,size]) => {
          const symbol = document.querySelector('.leaflet-toll-gates-pane canvas').symbol
          return symbol && symbol[0] === src && symbol[1] === size && symbol[2] === size
        }""", arg=[source, size])
        assert page.evaluate("""([points,radius]) => {
          const bounds = view.getBounds().pad(0.1)
          const expected = points.filter(([x,y]) => bounds.contains([y,x]))
          const paths = markers()
          return paths.length > 0 && paths.length === expected.length && paths.length < 280 &&
            paths.every(l => expected.some(([x,y]) => l.getLatLng().equals([y,x])) &&
              l._containsPoint(l._point.add([radius,0])) && !l._containsPoint(l._point.add([radius+1,0])))
        }""", [[g["geometry"]["coordinates"] for g in GATES], 22 if mobile else 10])
        lines = active.locator("svg line")
        assert lines.evaluate_all("els => els.map(el => +el.getAttribute('stroke-width'))") == weights
        assert lines.nth(1).get_attribute("stroke") == "#48443f"
        page.locator(".road-heading").evaluate("el => el.scrollIntoView({block:'start'})")
        assert page.locator(".layer-scroll").evaluate("el => el.scrollWidth <= el.clientWidth")
        for control in (gates, active, future):
            expect(control).to_be_in_viewport(ratio=1)
            assert control.bounding_box()["height"] >= 44
        capture(f"legend-z{zoom}")
        layers(False)
        labels = page.locator(".gate-tag:visible")
        if zoom < 13:
            expect(labels).to_have_count(0)
        else:
            expect(labels.first).to_be_visible()
        capture(f"map-z{zoom}")
        if zoom != 16:
            layers(True)
            if mobile:
                expect(labels).to_have_count(0)

    lon, lat = UNKNOWN["geometry"]["coordinates"]
    target = page.evaluate("""([lat,lon]) => {
      const offset = innerWidth < 760 ? L.point(0,-110) : L.point(120,0)
      view.setView(view.unproject(view.project([lat,lon],17).subtract(offset),17),17,{animate:false})
      return view.latLngToContainerPoint([lat,lon])
    }""", [lat, lon])
    tap = page.touchscreen.tap if mobile else page.mouse.move
    tap(target["x"] + (20 if mobile else 0), target["y"])
    if mobile:
        expect(page.locator(".gate-tag").first).to_contain_text("Akses masuk tol tanpa nama")
        expect(page.locator(".index-score strong")).to_have_text("100/100")
    else:
        expect(page.locator(".gate-tooltip")).to_have_text("Akses masuk tol tanpa nama")
    capture("tooltip")
    page.goto(f"{URL}/?m=tol&p={lat},{lon}")
    if mobile:
        button(page, "Buka laporan lengkap").click()
    expect(page.locator(".gate-list li").first).to_contain_text("Akses masuk tol tanpa nama")
    capture("fallback")
    button(page, "Metodologi").click()
    dialog = page.get_by_role("dialog", name="Metodologi")
    for phrase in ("jalur tol aktif", "79 belum", "belum diverifikasi BPJT",
                   "Tanggal sumber belum tersedia", "Cek OSM terakhir", "tidak memengaruhi skor",
                   "Batas utara tetap", "tiga sudut", "Kosambi 2"):
        expect(dialog).to_contain_text(phrase)
    assert all(word not in dialog.inner_text() for word in ("null", ".geojson", "unverified"))
    dialog.get_by_role("heading", name="Akses masuk tol").evaluate("el => el.scrollIntoView()")
    capture("method")
    assert not errors, errors
    page.close()
    print(width, "OK, 280 positions and tooltips, swatches, unnamed access and methodology")


if __name__ == "__main__":
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
        for size in [(1440, 900), (390, 844), (360, 740)]:
            verify(chromium, *size)
            kosambi(chromium, *size)
        chromium.close()
