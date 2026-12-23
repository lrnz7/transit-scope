"""Run after npm run build and npm run preview. Requires Playwright and Chromium."""
import os
import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url = os.getenv("TEST_URL", "http://127.0.0.1:4173")
pane = ".leaflet-jutpi-pane"
route = pane + " path.jutpi-DC"


def page_at(browser, width, height):
    page = browser.new_page(viewport={"width": width, "height": height}, service_workers="block",
                            has_touch=width < 760)
    page.set_default_timeout(5000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("https://**/*", lambda r: r.fulfill(
        content_type="image/svg+xml", headers={"access-control-allow-origin": "*"},
        body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>'))
    page.goto(url)
    page.locator(".map.leaflet-container").wait_for()
    return page


def layers(page):
    title = page.locator(".layer-title")
    if title.get_attribute("aria-expanded") != "true":
        title.click()


def inspect(page, expanded):
    layers(page)
    master = page.get_by_role("switch", name="Jaringan Rel 2045")
    master.press("Space")
    expect(page.locator(".jutpi-status")).to_contain_text("Tidak memengaruhi skor")
    page.get_by_role("switch", name="Tier 2").press("Space")
    expect(page.locator(route)).to_have_count(10)
    assert page.locator(".layer-scroll").evaluate("e=>e.scrollWidth<=e.clientWidth")
    assert page.locator(".jutpi-options").evaluate(
        "e=>[...e.querySelectorAll('button')].filter(b=>b.offsetParent).every(b=>b.offsetHeight>=44 && b.offsetWidth>=44)")
    if expanded:
        page.locator(".layer-title").click()
        page.locator(".grab").click()
        expect(page.locator("main")).to_have_attribute("data-sheet", "full")
        page.wait_for_timeout(500)
        layers(page)
    trigger = page.locator(".explore-plan")
    trigger.press("Enter")
    search = page.locator(".plan-explorer input")
    expect(search).to_be_focused()
    search.fill("DC-01>DC-02")
    search.press("Escape")
    expect(trigger).to_be_focused()
    trigger.press("Space")
    search.fill("DC-01>DC-02")
    search.press("ArrowDown")
    result = page.locator(".plan-results button")
    expect(result).to_have_count(1)
    expect(result).to_be_focused()
    expect(result).to_contain_text("LRT · DC · Depok–Cileungsi")
    result.press("Space" if expanded else "Enter")
    popup = page.locator(".plan-popup")
    expect(popup).to_be_visible()
    expect(popup.locator("strong")).to_have_text("LRT · DC · Depok–Cileungsi")
    expect(popup.locator("details")).not_to_have_attribute("open", "")
    assert page.locator(".pin").count() == 0
    page.wait_for_timeout(1000)
    check_bounds(page)
    popup.locator("summary").press("Enter")
    expect(popup).to_contain_text("indicative_pdf")
    page.wait_for_timeout(600)
    check_bounds(page)
    if expanded:
        popup.locator("summary").press("Escape")
        expect(page.locator(".layer-title")).to_be_focused()
    else:
        popup.locator(".leaflet-popup-close-button").click()
    expect(popup).to_have_count(0)


def check_bounds(page):
    overlaps = page.evaluate("""() => {
      const box = document.querySelector('.plan-popup').getBoundingClientRect()
      const hit = [...document.querySelectorAll('.panel,.sheet,.layers,.map-tools,.layer-list')].filter(e=>{
        const r=e.getBoundingClientRect()
        return getComputedStyle(e).visibility!=='hidden' && r.width && r.height &&
          r.left<box.right && r.right>box.left && r.top<box.bottom && r.bottom>box.top
      }).map(e=>e.className)
      if(box.left<0 || box.right>innerWidth || box.top<0 || box.bottom>innerHeight)hit.push('viewport')
      return hit
    }""")
    box = page.locator(".plan-popup").bounding_box()
    assert not overlaps, (overlaps, box)
    close = page.locator(".plan-popup .leaflet-popup-close-button").bounding_box()
    assert min(close["width"], close["height"]) >= 44
    print(page.viewport_size, box, flush=True)


def focus_and_teardown(page):
    page.locator(".map").press("Enter")
    page.get_by_role("button", name="Tol", exact=True).click()
    page.get_by_role("button", name="Fokus gerbang tol").click()
    expect(page.locator(pane+" svg")).to_have_count(0)
    expect(page.locator(".jutpi-status")).to_have_count(0)
    page.get_by_role("button", name="Pulihkan lapisan peta").click()
    expect(page.locator(route)).to_have_count(10)
    page.get_by_role("button", name="Fokus gerbang tol").click()
    layers(page)
    master = page.get_by_role("switch", name="Jaringan Rel 2045")
    master.click()
    expect(page.get_by_role("button", name="Fokus gerbang tol")).to_be_visible()
    expect(page.get_by_role("switch", name="Tier 2")).to_have_attribute("aria-checked", "true")
    expect(page.locator(route)).to_have_count(10)
    page.evaluate("window.savedPath=document.querySelector('path.jutpi-DC')")
    page.get_by_role("switch", name="Tier 3").click()
    page.get_by_role("switch", name="Tampilkan data").click()
    expect(page.locator(pane+" path")).to_have_count(1029)
    assert page.evaluate("savedPath===document.querySelector('path.jutpi-DC')")
    page.get_by_role("switch", name="LRT", exact=True).click()
    expect(page.locator(route)).to_have_count(0)
    master.click()
    stats = """() => [Object.keys(planMap._layers).length, Object.keys(planMap._targets).length,
       Object.values(planMap._events).reduce((n,events)=>n+events.length,0)]"""
    expect(page.locator(pane+" svg")).to_have_count(0)
    before = page.evaluate(stats)
    for _ in range(10):
        master.click()
        expect(page.locator(pane+" path")).to_have_count(138)
        master.click()
        expect(page.locator(pane+" svg")).to_have_count(0)
        expect(page.locator(".plan-popup")).to_have_count(0)
        assert page.evaluate(stats) == before
    print("Leaflet after 10 cycles", before, flush=True)


def recovery(page):
    master = page.get_by_role("switch", name="Jaringan Rel 2045")
    path = "**/data/jutpi3.geojson"
    page.route(path,lambda r: r.fulfill(json={"type":"FeatureCollection","features":[{"geometry":None}]}))
    master.click()
    status = page.locator(".jutpi-status")
    expect(status).to_contain_text("gagal dimuat")
    data = json.loads(Path("public/data/jutpi3.geojson").read_text())
    payload = "<img src=x onerror=alert(1)>"
    data["features"][0]["properties"]["stops"][0]["nama"] = payload
    page.unroute(path)
    page.route(path,lambda r: r.fulfill(json=data))
    status.get_by_text("Coba lagi").click()
    expect(status).to_contain_text("Tidak memengaruhi skor")
    tier = page.get_by_role("switch", name="Tier 1")
    tier.click()
    expect(status).to_contain_text("Tidak ada jalur")
    tier.click()
    page.locator(".explore-plan").click()
    page.locator(".plan-explorer input").fill(payload)
    result = page.locator(".plan-results button")
    expect(result).to_contain_text(payload)
    expect(result.locator("img")).to_have_count(0)
    result.click()
    expect(page.locator(".jutpi-popup")).to_contain_text(payload)
    expect(page.locator(".jutpi-popup img")).to_have_count(0)
    status.get_by_text("Matikan").click()
    expect(page.locator(".plan-popup")).to_have_count(0)


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"))
        for w,h,expanded in [(1440,900,False),(1024,768,False),(360,640,False),(360,640,True),(320,568,False)]:
            errors = []
            page = page_at(browser,w,h)
            page.evaluate("""() => { L.SVG.addInitHook(function(){
              if(this.options.pane==='jutpi')this.once('add',()=>window.planMap=this._map)
            }) }""")
            inspect(page,expanded)
            if w == 1440:
                focus_and_teardown(page)
                recovery(page)
            if w == 320:
                page.locator(".grab").press("ArrowDown")
                page.locator(".plan-compact-off").click()
                expect(page.locator(".jutpi-status")).to_have_count(0)
            assert not errors, errors
            page.close()
        browser.close()
