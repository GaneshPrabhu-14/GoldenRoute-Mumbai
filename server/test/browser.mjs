import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
const child = spawn(process.execPath, ['server.js'], {
  env: {
    ...process.env,
    PORT: '0',
    DATABASE_URL: '',
    PGDATA_LOCAL: 'memory://',
  },
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser
try {
  const base = await new Promise((resolve, reject) => {
    child.once('exit', () => reject(Error('Server startup failed')))
    child.stdout.on('data', (buf) => {
      const url = buf.toString().match(/http:\/\/127.0.0.1:\d+/)
      if (url) resolve(url[0])
    })
  })
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({
    permissions: ['geolocation'],
    geolocation: { latitude: 19.021, longitude: 72.844 },
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(18000)
  const button = (name, p = page) =>
    p.getByRole('button', { name, exact: true }).first().click()
  const see = (text, p = page) =>
    p.getByText(text, { exact: true }).first().waitFor()
  async function portal(path) {
    const tab = await browser.newPage({
      viewport: { width: 1400, height: 960 },
    })
    tab.on('pageerror', (e) => errors.push(e.message))
    tab.setDefaultTimeout(15000)
    await tab.goto(base + '/' + path + '/')
    return tab
  }
  const dispatch = await portal('dispatch')
  const hospital = await portal('hospital')
  await see('Dispatch overview', dispatch)
  await button('Readiness', hospital)
  const count = hospital.getByLabel('Total free beds', { exact: true })
  const starting = Number(await count.inputValue())
  await button('Increase Total free beds', hospital)
  await button('History', hospital)
  await button('Overview', hospital)
  assert.equal(Number(await count.inputValue()), starting + 1)
  await button('Discard edits', hospital)
  await button('Readiness', hospital)
  await hospital.getByLabel('Receiving pre-alerts').uncheck()
  await button('Save readiness', hospital)
  await hospital
    .getByRole('alert')
    .filter({ hasText: 'Readiness updated' })
    .waitFor()
  await button('Overview', hospital)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base + '/ambulance/')
  await see('New emergency')
  await page.waitForTimeout(1200)
  assert.equal(
    await page
      .locator('.phone nav')
      .evaluate((n) => getComputedStyle(n).position),
    'fixed',
  )
  await page.screenshot({ path: '/private/tmp/gr-crew.png' })
  await button('Set pickup')
  await button('Edit case details')
  await button('Set pickup')
  await see('Pickup location')
  await button('Find hospitals')
  await button('Drive time')
  await page.screenshot({ path: '/private/tmp/gr-matches.png' })
  await button('Pre-alert')
  await button('Start journey')
  await see('En route', hospital)
  await see('Pending', hospital)
  await see('En route', dispatch)
  const opened = page.waitForEvent('popup')
  await page.getByText('Family view ↗').click()
  const family = await opened
  await see('En route', family)
  await see('Waiting for hospital confirmation', family)
  await see('Ambulance departed', family)
  assert.equal(
    await family
      .locator('.step.complete')
      .getByText('Hospital confirmed')
      .count(),
    0,
  )
  await page.bringToFront()
  await button('Update GPS & ETA')
  await see('Position · 19.021, 72.844')
  await button('Recent activity', hospital)
  await hospital.locator('.journal button').first().click()
  await hospital.getByRole('dialog', { name: 'Case details' }).waitFor()
  await button('Change hospital')
  await button('Withdraw alert')
  await see('Hospital matches')
  await hospital
    .getByRole('dialog', { name: 'Case details' })
    .waitFor({ state: 'hidden', timeout: 2000 })
  await button('Beds')
  await page.context().setGeolocation({ latitude: 19.022, longitude: 72.845 })
  await button('Update GPS for matching')
  await see('Position · 19.022, 72.845')
  await page.locator('.match').first().waitFor()
  assert.equal(
    await page
      .getByRole('button', { name: 'Beds', exact: true })
      .getAttribute('aria-pressed'),
    'true',
  )
  await page.context().setGeolocation({ latitude: 19.021, longitude: 72.844 })
  await button('Pre-alert')
  await see('Pending', dispatch)
  await hospital.screenshot({ path: '/private/tmp/gr-hospital.png' })
  await button('Recent activity', dispatch)
  await dispatch.locator('.journal button').first().click()
  await see('Case details', dispatch)
  await button('Close case', dispatch)
  await button('Decline', hospital)
  await button('Decline request', hospital)
  await see('En route without a destination. Select a replacement hospital.')
  await family
    .locator('.familyhero h2')
    .getByText('Finding a hospital')
    .waitFor()
  await page.reload()
  await see('Hospital matches')
  await hospital
    .getByRole('dialog', { name: 'Case details' })
    .waitFor({ state: 'hidden', timeout: 2000 })
  await button('Beds')
  await page.context().setGeolocation({ latitude: 19.022, longitude: 72.845 })
  await button('Update GPS for matching')
  await see('Position · 19.022, 72.845')
  await page.locator('.match').first().waitFor()
  assert.equal(
    await page
      .getByRole('button', { name: 'Beds', exact: true })
      .getAttribute('aria-pressed'),
    'true',
  )
  await page.context().setGeolocation({ latitude: 19.021, longitude: 72.844 })
  await button('Pre-alert')
  await button('Accept', hospital)
  await see('Hospital confirmed')
  await see('En route', family)
  await family.locator('.familyhero .estimate').waitFor()
  assert.equal(
    await page.getByRole('button', { name: 'Start journey' }).count(),
    0,
  )
  await family.screenshot({ path: '/private/tmp/gr-fam.png' })
  const entry = await portal('family')
  await entry.getByLabel('Family link').fill(family.url())
  await button('View updates', entry)
  await see('Travelling to hospital', entry)
  await entry.getByLabel('Language').selectOption('mr')
  await see('रुग्णालयाकडे प्रवास सुरू', entry)
  await entry.getByLabel('Language').selectOption('hi')
  await see('अस्पताल जा रहे हैं', entry)
  await page.bringToFront()
  await page.getByLabel(/Refresh GPS/).check()
  await see('Position · 19.021, 72.844')
  await page.getByLabel(/Refresh GPS/).uncheck()
  await page.locator('.leaflet-overlay-pane path').waitFor()
  await dispatch.locator('.leaflet-overlay-pane path').waitFor()
  await dispatch.screenshot({ path: '/private/tmp/gr-desk.png' })
  await dispatch.locator('.metric').nth(2).click()
  await dispatch.getByLabel('Filter status').waitFor()
  assert.equal(
    await dispatch.getByLabel('Filter status').inputValue(),
    'En route',
  )
  await dispatch.getByLabel('Search cases').fill('MH-01')
  await dispatch.locator('td button').first().click()
  await see('Case details', dispatch)
  await button('Close case', dispatch)
  await page.reload()
  await see('En route')
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= 390))
  await button('Mark arrived')
  await see('Arrived', family)
  await see('अस्पताल पहुँच गए', entry)
  await page.getByRole('link', { name: 'History' }).click()
  await see('Case history')
  await see('Arrived')
  for (const screen of [page, hospital, dispatch, entry]) {
    await screen.setViewportSize({ width: 360, height: 800 })
    await screen.waitForTimeout(250)
    assert(
      await screen.evaluate(() => document.documentElement.scrollWidth <= 360),
      screen.url().split('#')[0] + ' exceeds phone width',
    )
  }
  assert.deepEqual(errors, [])
  console.log('Browser handoff, family and dispatch passed')
} finally {
  await browser?.close()
  if (child.exitCode === null) {
    child.kill()
    await once(child, 'exit')
  }
}
