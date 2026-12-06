import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron } from 'playwright'

const live = process.argv.includes('--live')
const storage = await mkdtemp(join(tmpdir(), 'netscope-e2e-'))
const executablePath = process.env.NETSCOPE_TEST_EXECUTABLE
const args = executablePath ? [] : ['.']
args.push(`--user-data-dir=${storage}`)
if (process.env.NETSCOPE_TEST_PROXY) args.push(`--proxy-server=${process.env.NETSCOPE_TEST_PROXY}`)
const app = await electron.launch({ executablePath, args, timeout: 30_000 })

try {
  const page = await app.firstWindow()
  await page.setViewportSize({ width: 844, height: 640 })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.getByRole('heading', { name: 'Network analyzer', exact: true }).waitFor()
  await page.getByRole('heading', { name: 'Live signal', exact: true }).waitFor()
  await page.evaluate(() => document.fonts.ready)

  async function assertOneScreen() {
    const layout = await page.evaluate(() => {
      const root = document.documentElement
      const panels = [...document.querySelectorAll('.instrument-grid > section')]
      return {
        overflow: root.scrollHeight > root.clientHeight || root.scrollWidth > root.clientWidth,
        visible: panels.filter(panel => {
          const box = panel.getBoundingClientRect()
          return box.top >= 0 && box.left >= 0 && box.bottom <= root.clientHeight && box.right <= root.clientWidth
        }).length,
      }
    })
    assert.deepEqual(layout, { overflow: false, visible: 4 })
  }

  await assertOneScreen()
  const paint = () => page.locator('.gauge canvas, .signal-panel .plot-canvas canvas').evaluateAll(
    canvases => canvases.map(canvas => canvas.toDataURL()),
  )
  const darkPaint = await paint()
  assert.equal(darkPaint.length, 2)
  async function assertTheme(theme) {
    await page.waitForFunction(expected => document.documentElement.dataset.theme === expected &&
      getComputedStyle(document.documentElement).colorScheme === expected, theme)
  }
  await page.getByRole('button', { name: 'Display settings', exact: true }).click()
  const settings = page.getByRole('dialog', { name: 'Display settings' })
  await settings.getByRole('button', { name: 'TURN settings', exact: true }).waitFor()
  const theme = settings.getByLabel('Theme', { exact: true })
  assert.equal(await theme.inputValue(), 'dark')
  await theme.selectOption('light')
  await assertTheme('light')
  await page.waitForFunction(previous => {
    const gauges = document.querySelectorAll('.gauge canvas, .signal-panel .plot-canvas canvas')
    return gauges.length === previous.length && [...gauges].every((canvas, index) => canvas.toDataURL() !== previous[index])
  }, darkPaint)
  await settings.getByRole('button', { name: 'Done', exact: true }).click()
  await assertOneScreen()
  await page.reload()
  await assertTheme('light')
  await page.getByRole('button', { name: 'Display settings', exact: true }).click()
  assert.equal(await theme.inputValue(), 'light')
  await page.emulateMedia({ colorScheme: 'dark' })
  await theme.selectOption('system')
  await assertTheme('dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await assertTheme('light')
  await theme.selectOption('dark')
  await assertTheme('dark')
  await page.emulateMedia({ colorScheme: null })
  await settings.getByRole('button', { name: 'Done', exact: true }).click()
  const quality = page.getByRole('region', { name: 'Network quality', exact: true })
  const gaming = quality.getByRole('button', { name: /^Online Gaming/ })
  assert.equal(await quality.getByRole('button').count(), 9)
  assert.match(await gaming.textContent(), /N\/A/)
  await gaming.click()
  const gamingDetails = page.getByRole('dialog', { name: 'Online Gaming' })
  const gamingThresholds = gamingDetails.getByRole('table', { name: 'Online Gaming thresholds' })
  await gamingThresholds.getByRole('rowheader', { name: /Packet loss/ }).waitFor()
  await page.keyboard.press('Escape')
  await gamingDetails.waitFor({ state: 'hidden' })
  const security = await page.evaluate(async () => ({
    version: await window.netscope.version(),
    node: typeof window.require,
    popupDenied: window.open('https://example.org') === null,
    packagedOrigin: window.location.href,
  }))
  assert.match(security.version, /^\d+\.\d+\.\d+$/)
  assert.equal(security.node, 'undefined')
  assert.equal(security.packagedOrigin, 'app://netscope/index.html')
  assert.equal(security.popupDenied, true)
  assert.deepEqual(await app.evaluate(({ BrowserWindow }) => {
    const { sandbox, nodeIntegration, contextIsolation, webSecurity } = BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences()
    return { sandbox, nodeIntegration, contextIsolation, webSecurity }
  }), { sandbox: true, nodeIntegration: false, contextIsolation: true, webSecurity: true })

  await page.getByText('No samples yet', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Test details', exact: true }).click()
  const details = page.getByRole('dialog', { name: 'Test details' })
  await details.getByText('Public IP', { exact: true }).waitFor()
  await details.getByText('Packet loss', { exact: true }).waitFor()
  await details.getByText('What is TURN?', { exact: true }).click()
  await details.getByText(/TURN is a relay for real-time traffic/).waitFor()
  await page.keyboard.press('Escape')
  await details.waitFor({ state: 'hidden' })

  await page.getByRole('button', { name: 'Test details', exact: true }).click()
  await details.getByRole('button', { name: 'TURN settings', exact: true }).click()
  const turn = page.getByRole('dialog', { name: 'TURN settings', exact: true })
  await turn.getByLabel('Measure packet loss').check()
  assert.equal(await turn.getByRole('button', { name: 'Cloudflare key', exact: true }).getAttribute('aria-pressed'), 'true')
  await turn.getByLabel('TURN Key ID').fill('turn-key-fixture')
  assert.equal(await turn.getByLabel('TURN Key Secret').getAttribute('type'), 'password')
  await turn.getByRole('button', { name: 'Save TURN settings' }).click()
  await turn.getByRole('alert').getByText(/Enter the Key ID and Secret/).waitFor()
  await turn.getByRole('button', { name: 'Credentials URL', exact: true }).click()
  await turn.getByLabel('Credentials URL').fill('http://example.org/turn-credentials')
  await turn.getByRole('button', { name: 'Save TURN settings' }).click()
  await turn.getByRole('alert').getByText(/Enter an HTTPS credentials URL/).waitFor()
  await turn.getByLabel('Credentials URL').fill('https://example.org/turn-credentials')
  await turn.getByLabel('Endpoint access token').fill('fixture-access-token')
  await turn.getByRole('button', { name: 'Save TURN settings' }).click()
  assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('netscope.turn'))),
    { provider: 'endpoint', enabled: true, endpoint: 'https://example.org/turn-credentials', relay: '' })

  await page.getByRole('button', { name: 'Start test', exact: true }).click()
  const consent = page.getByRole('dialog', { name: 'Start Quick Test', exact: true })
  await consent.getByText(/NetScope contacts example.org for temporary credentials/).waitFor()
  await consent.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByRole('button', { name: 'Test details', exact: true }).click()
  await details.getByRole('button', { name: 'TURN settings', exact: true }).click()
  await turn.getByLabel('Endpoint access token').fill('')
  await turn.getByLabel('Measure packet loss').uncheck()
  await turn.getByRole('button', { name: 'Save TURN settings' }).click()

  await page.getByRole('button', { name: 'Sample stats', exact: true }).click()
  await page.getByRole('dialog', { name: 'Throughput sample statistics' }).getByRole('columnheader', { name: 'Max', exact: true }).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })

  await page.getByRole('button', { name: 'Expand graph' }).click()
  const expanded = page.getByRole('dialog', { name: 'Throughput · Mbps' })
  await expanded.getByText('Full-run sample statistics').waitFor()
  assert.equal(await expanded.getByRole('button', { name: 'Reset zoom' }).isDisabled(), true)
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })

  const isolateDownload = page.getByRole('button', { name: 'Isolate Download', exact: true })
  await isolateDownload.click()
  assert.equal(await isolateDownload.getAttribute('aria-pressed'), 'true')
  await isolateDownload.click()
  await page.getByRole('button', { name: 'Jitter', exact: true }).click()
  await page.getByRole('img', { name: 'Jitter by elapsed time in seconds' }).waitFor()
  await page.getByRole('button', { name: 'Loaded latency', exact: true }).click()
  await page.getByRole('img', { name: 'Loaded latency by elapsed time in seconds' }).waitFor()
  await page.getByRole('button', { name: 'Throughput', exact: true }).click()

  await page.getByLabel('Meter range', { exact: true }).selectOption('2500')
  assert.equal(await page.locator('.meter-range').textContent(), '2.5 Gbps SCALE')
  await page.getByLabel('Meter range', { exact: true }).selectOption('auto')
  if (process.env.NETSCOPE_TEST_CAPTURE) {
    await page.screenshot({ path: process.env.NETSCOPE_TEST_CAPTURE })
  }

  const requests = []
  let heldRoute
  let response = 'hold'
  let resolveRequest
  const firstRequest = new Promise(resolve => { resolveRequest = resolve })
  page.on('request', request => {
    if (request.url().startsWith('https:')) requests.push(new URL(request.url()).pathname)
  })
  if (!live) {
    await page.route('https://**/*', async route => {
      if (response === 'hold') {
        heldRoute = route
        resolveRequest()
        return
      }
      await route.fulfill({
        status: 503, body: '', headers: {
          'access-control-allow-origin': '*', 'timing-allow-origin': '*',
        },
      })
    })
  }

  await page.getByRole('button', { name: 'Start test', exact: true }).click()
  await page.getByRole('dialog', { name: 'Start Quick Test' }).getByText('Up to 12 MB', { exact: true }).waitFor()
  assert.equal(requests.length, 0, 'No requests before consent')
  await page.getByRole('button', { name: 'Start measurement', exact: true }).click()

  if (live) {
    const outcome = page.getByText('Measurement complete', { exact: true }).or(page.getByRole('alert'))
    await outcome.waitFor({ timeout: 75_000 })
    if (await page.getByRole('alert').isVisible()) throw new Error(await page.getByRole('alert').textContent())
    const readings = await page.locator('.metric-reading strong').allTextContents()
    for (const reading of readings) assert.match(reading, /^[0-9,.]+$/)
    assert.ok(requests.includes('/__down') && requests.includes('/__up'))
    assert.ok(requests.every(path => path === '/__down' || path === '/__up'))
    await page.getByRole('button', { name: 'Latency', exact: true }).click()
    await page.getByRole('button', { name: 'Sample stats', exact: true }).click()
    const latency = page.getByRole('table', { name: 'Latency sample statistics' }).getByRole('row', { name: /Idle latency/ })
    assert.match(await latency.locator('[role="cell"]').nth(1).textContent(), /^[0-9,.]+$/)
    await page.keyboard.press('Escape')
    const web = quality.getByRole('button', { name: /^Web Browsing/ })
    assert.match(await web.textContent(), /(?:EXCELLENT|GOOD|FAIR|POOR).*Provisional/)
    await web.click()
    const webDetails = page.getByRole('dialog', { name: 'Web Browsing' })
    await webDetails.getByText('2 of 3 criteria measured · Provisional rating').waitFor()
    await page.keyboard.press('Escape')
    await assertOneScreen()
    console.log('Cloudflare live Quick Test passed (core metrics, sample statistics and quality assessment).')
  } else {
    await Promise.race([firstRequest, new Promise((_, reject) => {
      const timeout = setTimeout(() => reject(new Error('No measurement request arrived')), 10_000)
      timeout.unref()
    })])
    await page.getByRole('button', { name: 'Stop test', exact: true }).click()
    await page.getByText('Measurement cancelled', { exact: true }).waitFor()
    await heldRoute.abort().catch(() => {})
    response = 'unavailable'
    await page.getByRole('button', { name: 'Start test', exact: true }).click()
    await page.getByRole('button', { name: 'Start measurement', exact: true }).click()
    await page.getByRole('alert').getByText('Measurement API error (HTTP 503)', { exact: true }).waitFor()
    assert.deepEqual(await page.locator('.metric-reading strong').allTextContents(), ['N/A', 'N/A', 'N/A', 'N/A'])
    assert.match(await gaming.textContent(), /N\/A/)
    await page.getByRole('button', { name: 'Retry test', exact: true }).waitFor()
    await assertOneScreen()
    console.log('Electron desktop smoke passed (consent, cancel, retry, graph, IPC and settings).')
  }
  assert.deepEqual(errors, [])
} finally {
  await app.close()
  await rm(storage, { recursive: true, force: true })
}
