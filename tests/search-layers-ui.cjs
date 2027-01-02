// Run with Vite preview on port 4173 and Playwright available on NODE_PATH.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

async function check(browser, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block' })
  page.setDefaultTimeout(15000)
  const errors = []
  const tile = width === 390 ? '#172033' : '#f3f4f6'
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push([msg.location().url, msg.text()]) })
  await page.route('**/*', route => {
    if (route.request().url().includes('/_vercel/insights/')) return route.fulfill({ contentType: 'application/javascript', body: '' })
    if (route.request().url().startsWith('http://127.0.0.1:4173/')) return route.continue()
    return route.fulfill(route.request().resourceType() === 'image'
      ? { contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' },
          body: `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="${tile}"/></svg>` }
      : { contentType: 'application/javascript', body: '' })
  })
  const control = name => page.getByRole('switch', { name, exact: true })
  const button = name => page.getByRole('button', { name, exact: true })
  const checked = async (name, on) => assert.equal(await control(name).getAttribute('aria-checked'), String(on), name)
  async function layout() {
    const overflow = await page.evaluate(() => {
      const surfaces = document.querySelectorAll('html, main, .layer-scroll, .layer-heading, .result-list, .route-card')
      return Math.max(...Array.from(surfaces, el => el.scrollWidth - el.clientWidth))
    })
    assert.equal(overflow, 0)
    assert.deepEqual(await page.locator('.layer-scroll button:visible, .results button:visible, .route-card button:visible')
      .evaluateAll(els => els.filter(el => el.offsetHeight < 40 || el.offsetWidth < 40).map(el => el.outerHTML)), [])
  }
  await page.goto('http://127.0.0.1:4173/')
  await page.locator('.station').first().waitFor({ state: 'attached' })
  await page.evaluate(() => {
    window.camera = []
    for (const method of ['fitBounds', 'flyToBounds']) {
      const original = L.Map.prototype[method]
      L.Map.prototype[method] = function (bounds, options) {
        if (options?.maxZoom === 16) {
          window.view = this
          const call = { method, animate: options.animate, duration: options.duration }
          camera.push(call)
          this.once('moveend', () => { call.done = true })
        }
        return original.call(this, bounds, options)
      }
    }
  })
  if (width < 970) await button('Lapisan peta').click()
  await control('KRL').click()
  await control('Area dekat stasiun').click()
  await control('Kereta').click()
  await page.getByText('Tersembunyi saat Kereta nonaktif').waitFor()
  assert.equal(await page.locator('.map').getAttribute('data-hotspot'), 'false')
  await control('Kereta').click()
  await checked('KRL', false)
  await checked('MRT', true)
  assert.equal(await page.locator('.map').getAttribute('data-hotspot'), 'true')
  await control('Area dekat stasiun').click()
  await control('Rute pengumpan').click()
  await control('Koridor utama (1–14)').click()
  await control('Koridor utama (1–14)').click()
  await control('TransJakarta').click()
  await control('TransJakarta').click()
  await checked('Rute pengumpan', true)
  await checked('Koridor utama (1–14)', false)
  assert.deepEqual(await page.locator('.layer-heading > span').allTextContents(), ['3/4', '1/3'])
  await layout()
  await button('Hanya ini, TransJakarta').click()
  await checked('Kereta', false)
  await button('Hanya ini, Kereta').click()
  await checked('TransJakarta', false)
  await checked('KRL', false)
  await button('Lapisan peta').click()
  await page.locator('.map').press('Enter')
  const score = await page.locator('.score').innerText()
  const pin = page.locator('.pin[data-slot="A"]')
  assert.equal(await pin.count(), 1)
  const search = page.locator('#search')
  await search.focus()
  assert.deepEqual(await page.locator('.route-examples button').allTextContents(), ['1', '7C', 'P11', '1K'])
  await layout()
  await search.fill(' 7c ')
  assert.equal(await page.locator('.result-list button').first().locator('.route-badge').innerText(), '7C')
  await page.locator('.route-matches button').first().click()
  await page.getByRole('status').filter({ hasText: 'Rute pengumpan aktif' }).waitFor()
  await page.locator('.leaflet-routeFocus-pane canvas').waitFor()
  await page.waitForFunction(() => {
    const canvas = document.querySelector('.leaflet-routeFocus-pane canvas')
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
    let blue = false, white = false
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] !== 255 || pixels[i + 2] !== 255) continue
      if (pixels[i] === 0 && pixels[i + 1] === 106) blue = true
      if (pixels[i] === 255 && pixels[i + 1] === 255) white = true
      if (blue && white) return true
    }
  })
  const summary = page.locator('.route-summary')
  await summary.waitFor()
  assert.equal(await page.evaluate(() => camera.at(-1).animate), false)
  assert.equal(await page.locator('.route-card').evaluate(el => el.getAnimations().length), 0)
  assert.match(await page.locator('.route-card').innerText(), /Masuk skor/)
  assert.equal(await pin.count(), 1)
  await layout()
  await summary.click()
  const stop = page.locator('.route-card li button').first()
  const name = await stop.evaluate(el => el.firstChild.textContent)
  await layout()
  await stop.click()
  await page.locator('.leaflet-popup-content').filter({ hasText: name }).waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.route-card').waitFor({ state: 'detached' })
  assert.equal(await page.locator('.score').innerText(), score)
  await button('Lapisan peta').click()
  await checked('Rute pengumpan', true)
  await checked('Koridor utama (1–14)', false)
  await checked('Lintas kota (B/D/S/T/P)', false)
  await checked('KRL', false)
  await button('Lapisan peta').click()
  await search.focus()
  await button('1K').click()
  await summary.waitFor()
  assert.match(await page.locator('.route-card').innerText(), /Royaltrans · Visual saja, tidak masuk skor/)
  await button('Tutup rute').click()
  await search.focus()
  await search.fill('1')
  await search.press('Enter')
  await summary.waitFor()
  assert.equal(await page.locator('.route-card .route-badge').innerText(), '1')
  await button('Tutup rute').click()
  await page.locator('.leaflet-routeFocus-pane canvas').waitFor({ state: 'detached' })
  if (width === 320) {
    await page.route('**/data/bus-transjabo-stops.geojson', route =>
      route.fulfill({ contentType: 'application/json', body: '{}' }), { times: 1 })
    await search.focus()
    await button('P11').click()
    await page.locator('.bus-error button').click()
    await summary.waitFor()
    assert.match(await summary.innerText(), /20 halte/)
    await button('Lapisan peta').click()
    await checked('Koridor utama (1–14)', true)
    await checked('Rute pengumpan', true)
    await control('Lintas kota (B/D/S/T/P)').click()
    await page.locator('.route-card').waitFor({ state: 'detached' })
  }
  assert.equal(await page.locator('.score').innerText(), score)
  if (width !== 320) await checkMotion(page)
  assert.deepEqual(errors, [])
  console.log(width, height, 'PASS, overflow 0px')
  await page.close()
}

async function checkMotion(page) {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.evaluate(() => {
    camera.length = 0
    view.setView([-6.2, 106.82], 12, { animate: false })
    window.cardTransitions = []
    document.addEventListener('transitionrun', event => {
      if (event.target.matches('.route-card')) cardTransitions.push(event.propertyName)
    })
  })
  const card = page.locator('.route-card')
  const pane = page.locator('.leaflet-routeFocus-pane')
  async function open(code, index) {
    await page.locator('#search').focus()
    await page.locator('.route-examples button').filter({ hasText: new RegExp('^' + code + '$') }).click()
    await page.waitForFunction(i => camera[i]?.done, index)
    await page.waitForFunction(() => document.querySelector('.leaflet-routeFocus-pane').style.opacity === '1')
    await card.evaluate(async el => { await Promise.all(el.getAnimations().map(animation => animation.finished)) })
  }
  await open('1', 0)
  assert.deepEqual(await page.evaluate(() => camera[0]),
    { method: 'fitBounds', animate: true, duration: 0.45, done: true })
  assert.deepEqual(await page.evaluate(() => cardTransitions.sort()), ['opacity', 'transform'])
  await page.evaluate(() => { view.setView([-6.55, 106.7], 15, { animate: false }) })
  await open('7C', 1)
  assert.deepEqual(await page.evaluate(() => camera[1]),
    { method: 'flyToBounds', animate: true, duration: 0.65, done: true })
  assert.equal(await pane.locator('canvas').count(), 1)
  const center = await page.evaluate(() => {
    const line = Object.values(view._layers).find(path => path.options?.className === 'brt' && path.options.opacity)
    window.backgroundLine = line
    return view.getCenter()
  })
  assert.equal(await page.evaluate(() => backgroundLine.options.opacity), 0.1)
  await page.keyboard.press('Escape')
  await card.waitFor({ state: 'detached' })
  await pane.locator('canvas').waitFor({ state: 'detached' })
  await page.waitForFunction(() => backgroundLine.options.opacity >= 0.45)
  assert.deepEqual(await page.evaluate(() => view.getCenter()), center)
  assert.equal(await page.evaluate(() => cardTransitions.at(-1)), 'opacity')
  const request = new Promise(resolve => {
    page.route('**/data/bus-transjabo-stops.geojson', resolve, { times: 1 })
  })
  await page.locator('#search').focus()
  await page.locator('.route-examples button').filter({ hasText: 'P11' }).click()
  await card.getByText('Memuat halte…').waitFor()
  const pending = await request
  await card.getByRole('button', { name: 'Tutup rute' }).click()
  await pending.continue()
  await card.waitFor({ state: 'detached' })
  assert.equal(await page.evaluate(() => camera.length), 2)
}

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    for (const [width, height] of [[320, 568], [390, 844], [1280, 800]]) await check(browser, width, height)
  } finally {
    await browser.close()
  }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
