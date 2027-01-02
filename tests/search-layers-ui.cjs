// Run with Vite on localhost:5173 and Playwright available on NODE_PATH.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

async function check(browser, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  await page.route('**/*', route => {
    if (route.request().url().startsWith('http://127.0.0.1:5173/')) return route.continue()
    return route.fulfill(route.request().resourceType() === 'image'
      ? { contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>' }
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
  await page.goto('http://127.0.0.1:5173/')
  await page.locator('.station').first().waitFor({ state: 'attached' })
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
  assert.deepEqual(errors, [])
  console.log(width, height, 'PASS, overflow 0px')
  await page.close()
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
