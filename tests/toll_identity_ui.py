"""Run against the production preview. Set GT_SCREENSHOTS to capture the views."""
import json
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from tj_ui import URL, button, start

GATES = json.loads(Path("public/data/toll-gates.geojson").read_bytes())["features"]
UNNAMED = [g for g in GATES if not g["properties"]["name"]]
UNKNOWN, = [g for g in UNNAMED if not g["properties"].get("highway_name")]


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

    page.evaluate("""() => L.Marker.addInitHook(function() {
        if (this.options.pane === 'toll-gates') this.once('add', () => window.view = this._map)
    })""")
    button(page, "Tol").click()
    layers(True)
    gates = page.get_by_role("switch", name="Akses masuk tol", exact=True)
    active = page.get_by_role("switch", name="Jalur tol aktif", exact=True)
    future = page.get_by_role("switch", name="Konstruksi & rencana tol", exact=True)
    gates.check()
    expect(active).to_be_checked()
    future.check()
    expect(page.locator(".leaflet-future-fill-pane canvas")).to_have_count(1)
    icons = page.locator(".leaflet-toll-gates-pane .gate-symbol")
    expect(icons).to_have_count(280)
    expect(page.locator(".leaflet-toll-gates-pane")).to_have_css("z-index", "455")
    actual = page.evaluate("""() => Object.values(view._layers)
        .filter(l => l.options?.pane === 'toll-gates').map(l => {
          const {lat,lng} = l.getLatLng()
          return [lng, lat, l.getTooltip().getContent().textContent]
        })""")
    assert len(UNNAMED) == 79
    for gate, (x, y, label) in zip(GATES, actual, strict=True):
        assert [x, y] == gate["geometry"]["coordinates"]
        p = gate["properties"]
        assert label == (p["name"] or ("Akses masuk · " + p["highway_name"]
                         if p.get("highway_name") else "Akses masuk tol tanpa nama"))
    for zoom, size, weights in [(11, 14, [5.8, 3.8]), (16, 20, [7.6, 5.6, 1])]:
        page.evaluate("""z => { view.setView([-6.1802147,106.7960184],z,{animate:false}) }""", zoom)
        swatch = gates.locator(".gate-symbol")
        expect(swatch).to_have_css("background-size", f"{size}px auto")
        for prop in ("background-image", "background-size"):
            value = swatch.evaluate("(el,k) => getComputedStyle(el).getPropertyValue(k)", prop)
            assert value != "none"
            expect(icons.first).to_have_css(prop, value)
        if mobile:
            expect(icons.first).to_have_css("width", "44px")
            expect(icons.first).to_have_css("height", "44px")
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
        capture(f"map-z{zoom}")
        if zoom == 11:
            layers(True)

    lon, lat = UNKNOWN["geometry"]["coordinates"]
    target = page.evaluate("""([lat,lon]) => {
      const offset = innerWidth < 760 ? L.point(0,-110) : L.point(120,0)
      view.setView(view.unproject(view.project([lat,lon],17).subtract(offset),17),17,{animate:false})
      return view.latLngToContainerPoint([lat,lon])
    }""", [lat, lon])
    tap = page.touchscreen.tap if mobile else page.mouse.move
    tap(target["x"], target["y"])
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
        chromium.close()
