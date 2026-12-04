import { createServer } from 'node:http'
import { mkdir, readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

let api
let base
let redirectTarget
let redirectHits = 0
let originalHits = 0
const example = {
  id: 1, name: 'Leanne Graham', username: 'Bret',
  address: { street: 'Kulas Light', city: 'Gwenborough', zipcode: '92998-3874' },
  company: { name: 'Romaguera-Crona', catchPhrase: 'Multi-layered client-server neural-net' },
}

test.beforeAll(async () => {
  redirectTarget = createServer((request, response) => {
    redirectHits += 1
    response.writeHead(204, { 'access-control-allow-origin': '*' }).end()
  })
  await new Promise(resolve => redirectTarget.listen(0, '127.0.0.1', resolve))
  api = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1')
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'accept, authorization, content-type, x-project',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-expose-headers': 'x-apiforge-demo',
      'x-apiforge-demo': 'controlled test endpoint',
      'x-private-fixture': 'not exposed to the app',
      'set-cookie': 'fixture=example; HttpOnly',
    }
    if (request.method === 'OPTIONS') return response.writeHead(204, headers).end()
    if (url.pathname === '/redirect-response') {
      originalHits += 1
      return response.writeHead(307, { ...headers, location: 'http://127.0.0.1:' + redirectTarget.address().port + '/' }).end()
    }
    if (url.pathname === '/large-response') {
      response.writeHead(200, { ...headers, 'content-type': 'application/json' })
      const chunk = Buffer.alloc(64 * 1024, 32)
      let sent = 0
      const timer = setInterval(() => {
        if (sent++ < 36) response.write(chunk)
        else { clearInterval(timer); response.end() }
      }, 5)
      response.on('close', () => clearInterval(timer))
      return
    }
    if (url.pathname === '/slow') {
      const timer = setTimeout(() => response.writeHead(200, headers).end('Slow result'), 5000)
      response.on('close', () => clearTimeout(timer))
      return
    }
    if (url.pathname === '/html') return response.writeHead(404, { ...headers, 'content-type': 'text/html' }).end('<script>window.fixtureExecuted = true</script>')
    if (url.pathname === '/blocked') return response.writeHead(200).end('no CORS permission')
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const raw = Buffer.concat(chunks).toString()
    const payload = request.method === 'POST'
      ? { id: 101, content: JSON.parse(raw), project: request.headers['x-project'] }
      : { ...example, ...(url.searchParams.has('tag') ? { tags: url.searchParams.getAll('tag') } : {}) }
    response.writeHead(request.method === 'POST' ? 201 : 200, { ...headers, 'content-type': 'application/json' }).end(JSON.stringify(payload))
  })
  await new Promise(resolve => api.listen(0, '127.0.0.1', resolve))
  base = 'http://127.0.0.1:' + api.address().port
})

test.afterAll(async () => {
  for (const server of [api, redirectTarget]) {
    if (!server) continue
    server.closeAllConnections()
    await new Promise(resolve => server.close(resolve))
  }
})

const go = (page, name) => page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name }).click()
const urlField = page => page.getByRole('textbox', { name: 'Request URL' })
const send = page => page.getByRole('button', { name: 'Send Request' }).click()
const response = page => page.getByRole('complementary', { name: 'Response inspector' })
const dialog = page => page.getByRole('dialog')
const sidebar = page => page.getByRole('complementary', { name: 'Saved collections' })
const preview = page => dialog(page).locator('[aria-label="Export preview"]')

test('GET synchronizes duplicate parameters and shows status, data, assertions, metrics, and exports', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('No response yet')).toBeVisible()
  await urlField(page).fill(base + '/users/1?tag=a%2Bb&tag=first')
  await page.getByRole('textbox', { name: 'Parameter value 2', exact: true }).fill('edited value')
  await expect(urlField(page)).toHaveValue(base + '/users/1?tag=a%2Bb&tag=edited+value')
  await send(page)
  await expect(response(page).getByText('200 OK', { exact: true })).toBeVisible()
  await expect(response(page).getByText('"edited value"', { exact: true })).toBeVisible()
  await expect(response(page).getByText('(2 / 2 Passed)', { exact: true })).toBeVisible()
  await expect(response(page).getByText('Waiting for measurements')).toHaveCount(0)
  await response(page).getByRole('tab', { name: /^Headers/ }).click()
  await expect(response(page).getByText('x-apiforge-demo', { exact: true })).toBeVisible()
  await expect(response(page).getByText('x-private-fixture', { exact: true })).toHaveCount(0)
  await response(page).getByRole('tab', { name: 'Cookies' }).click()
  await expect(response(page).getByText('Browser-managed cookies')).toBeVisible()
  await response(page).getByRole('tab', { name: /^Test Results/ }).click()
  await expect(response(page).getByText('Received HTTP 200.').first()).toBeVisible()
  await response(page).getByRole('button', { name: 'Download data' }).click()
  await page.getByRole('button', { name: 'Download performance CSV' }).click()
  const csvText = await preview(page).textContent()
  expect(csvText).toMatch(/sequence,timestamp,method,http_status,duration_ms,outcome[\r\n]+1,.*?,GET,200,\d+\.\d+,success/)
  const csvPromise = page.waitForEvent('download')
  await dialog(page).getByRole('button', { name: 'Download', exact: true }).click()
  expect(await readFile(await (await csvPromise).path(), 'utf8')).toBe(csvText)
  await response(page).getByRole('button', { name: 'Download data' }).click()
  await page.getByRole('button', { name: 'Download response JSON' }).click()
  const jsonText = await preview(page).textContent()
  await expect(dialog(page).getByRole('button', { name: 'Download', exact: true })).toBeDisabled()
  await dialog(page).getByLabel('I reviewed the full response body').check()
  const jsonPromise = page.waitForEvent('download')
  await dialog(page).getByRole('button', { name: 'Download', exact: true }).click()
  expect(await readFile(await (await jsonPromise).path(), 'utf8')).toBe(jsonText)
  expect(JSON.parse(jsonText).tags).toEqual(['a+b', 'edited value'])
})

test('POST validates and formats JSON, sends custom headers, and checks JSON equality', async ({ page }) => {
  await page.goto('/')
  await sidebar(page).getByRole('button', { name: 'POST Create Post' }).click()
  await urlField(page).fill(base + '/posts')
  const editor = page.locator('.cm-content[aria-label="Request body editor"]')
  await editor.fill('{"ok":')
  await send(page)
  await expect(page.getByRole('alert')).toContainText('Invalid JSON')
  await editor.fill('{"ok":true}')
  await page.getByRole('button', { name: 'Format', exact: true }).click()
  await expect(page.getByText('JSON formatted.')).toBeVisible()
  await expect(editor.locator('.cm-line')).toHaveCount(3)
  await page.getByRole('tab', { name: /^Headers/ }).first().click()
  await page.getByRole('button', { name: 'Add Header' }).click()
  await page.getByRole('textbox', { name: 'Header key 1', exact: true }).fill('X-Project')
  await page.getByRole('textbox', { name: 'Header value 1', exact: true }).fill('portfolio')
  await response(page).getByRole('button', { name: 'Add Assertion' }).click()
  await page.getByLabel('Assertion 3', { exact: true }).selectOption('equals')
  await page.getByLabel('JSON path', { exact: true }).last().fill('content.ok')
  await page.getByRole('textbox', { name: 'Expected value', exact: true }).last().fill('true')
  await send(page)
  await expect(response(page).getByText('201 Created', { exact: true })).toBeVisible()
  await expect(response(page).getByText('"portfolio"', { exact: true })).toBeVisible()
  await expect(response(page).getByText('(3 / 3 Passed)', { exact: true })).toBeVisible()
})

test('distinguishes cancellation, HTTP errors, and browser-blocked responses and renders HTML as text', async ({ page }) => {
  await page.goto('/')
  await urlField(page).fill(base + '/slow')
  await page.getByRole('button', { name: 'Send Request' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Sending…', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cancel Request' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByText('The request was cancelled.')).toBeVisible()
  await urlField(page).fill(base + '/html')
  await send(page)
  await expect(response(page).getByText('404 Not Found')).toBeVisible()
  await expect(response(page).getByText('<script>window.fixtureExecuted = true</script>', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => Boolean(window.fixtureExecuted))).toBe(false)
  await urlField(page).fill(base + '/blocked')
  await send(page)
  await expect(response(page).getByText('The browser could not read a response.', { exact: false })).toBeVisible()
  await urlField(page).fill(base + '/slow')
  await send(page)
  await expect(page.getByText('Sending…', { exact: true })).toBeVisible()
  await sidebar(page).getByRole('button', { name: 'GET Get Single Post' }).click()
  await urlField(page).fill(base + '/posts/1')
  await send(page)
  await expect(response(page).getByText('200 OK', { exact: true })).toBeVisible()
})

test('persists saved collections, omits bodies by default, and round-trips an exported collection', async ({ page }) => {
  await page.goto('/#collections')
  await page.getByRole('button', { name: 'New Collection' }).click()
  await dialog(page).getByLabel('Collection name').fill('Portfolio')
  await dialog(page).getByRole('button', { name: 'Create Collection' }).click()
  await expect(page.getByRole('main').getByRole('heading', { name: 'Portfolio', exact: true })).toBeVisible()
  await go(page, 'Workspace')
  await sidebar(page).getByRole('button', { name: 'POST Create Post' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await dialog(page).getByLabel('Request name').fill('Saved Test')
  await dialog(page).getByLabel('Collection', { exact: true }).selectOption({ label: 'Portfolio' })
  await expect(dialog(page).getByLabel('Include bodies and potentially sensitive values')).not.toBeChecked()
  await dialog(page).getByRole('button', { name: 'Save Request' }).click()
  await expect(page.getByText('Request saved.')).toBeVisible()
  await page.reload()
  await sidebar(page).getByRole('button', { name: 'POST Saved Test' }).click()
  await expect(page.locator('.cm-content[aria-label="Request body editor"]')).not.toContainText('sample post')
  await sidebar(page).getByRole('button', { name: 'Actions for Saved Test', exact: true }).click()
  await page.getByRole('button', { name: 'Duplicate request', exact: true }).click()
  await dialog(page).getByRole('button', { name: 'Duplicate Request' }).click()
  const copyAction = sidebar(page).getByRole('button', { name: 'Actions for Saved Test Copy', exact: true })
  await copyAction.click()
  await page.getByRole('button', { name: 'Move request', exact: true }).click()
  await dialog(page).getByLabel('Destination collection').selectOption({ label: 'Users' })
  await dialog(page).getByRole('button', { name: 'Move Request' }).click()
  await expect(sidebar(page).locator('.tree-collection').filter({ hasText: 'Users' }).getByRole('button', { name: 'POST Saved Test Copy' })).toBeVisible()
  await go(page, 'Collections')
  await page.getByRole('main').getByRole('button', { name: 'Actions for Portfolio' }).click()
  await page.getByRole('button', { name: 'Export collection', exact: true }).click()
  await expect(preview(page)).not.toContainText('Saved Test')
  const downloadPromise = page.waitForEvent('download')
  await dialog(page).getByRole('button', { name: 'Export JSON' }).click()
  const contents = await readFile(await (await downloadPromise).path())
  expect(JSON.parse(contents).collection.requests[0]).toMatchObject({ name: 'Request 1', body: '', url: '', headers: [], params: [] })
  await page.getByRole('button', { name: 'Import JSON' }).click()
  await dialog(page).getByLabel('Collection JSON file').setInputFiles({ name: 'test.json', mimeType: 'application/json', buffer: contents })
  await dialog(page).getByRole('button', { name: 'Validate File' }).click()
  await dialog(page).getByRole('button', { name: 'Import Collection' }).click()
  await expect(page.getByRole('main').getByRole('heading', { name: 'Shared Collection', exact: true })).toBeVisible()
  const firstPortfolio = page.getByRole('main').locator('article').filter({ has: page.getByRole('heading', { name: 'Portfolio', exact: true }) }).first()
  await firstPortfolio.getByRole('button', { name: 'Actions for Saved Test' }).click()
  await page.getByRole('button', { name: 'Delete request', exact: true }).click()
  await dialog(page).getByRole('button', { name: 'Delete Request' }).click()
  await expect(firstPortfolio.getByRole('button', { name: 'POST Saved Test' })).toHaveCount(0)
  await firstPortfolio.getByRole('button', { name: 'Actions for Portfolio' }).click()
  await page.getByRole('button', { name: 'Rename collection', exact: true }).click()
  await dialog(page).getByLabel('Collection name').fill('Renamed Portfolio')
  await dialog(page).getByRole('button', { name: 'Rename Collection' }).click()
  await expect(page.getByRole('main').getByRole('heading', { name: 'Renamed Portfolio' })).toBeVisible()
  await page.getByRole('main').getByRole('button', { name: 'Actions for Renamed Portfolio' }).click()
  await page.getByRole('button', { name: 'Delete collection', exact: true }).click()
  await dialog(page).getByRole('button', { name: 'Delete Collection' }).click()
  await expect(page.getByRole('main').getByRole('heading', { name: 'Renamed Portfolio' })).toHaveCount(0)
})

test('records, reopens, deletes, and disables history', async ({ page }) => {
  await page.goto('/')
  await urlField(page).fill(base + '/users/1?token=temporary&visible=ok')
  await send(page)
  await expect(response(page).getByText('200 OK', { exact: true })).toBeVisible()
  await go(page, 'History')
  const reopen = page.getByRole('button', { name: /^Reopen GET/ })
  await expect(reopen).toContainText('Endpoint omitted')
  await expect(page.getByRole('main')).not.toContainText(base)
  await expect(page.getByRole('main')).not.toContainText('temporary')
  await reopen.click()
  await expect(urlField(page)).toHaveValue('')
  await go(page, 'History')
  await page.getByRole('button', { name: 'Delete history entry' }).click()
  await expect(page.getByText('No request history')).toBeVisible()
  await go(page, 'Settings')
  const historySetting = page.getByRole('checkbox', { name: /request history/i })
  await historySetting.uncheck()
  await expect(historySetting).not.toBeChecked()
  await go(page, 'Workspace')
  await urlField(page).fill(base + '/users/1?visible=ok')
  await send(page)
  await expect(response(page).getByText('200 OK', { exact: true })).toBeVisible()
  await go(page, 'History')
  await expect(page.getByText('History recording is paused in Settings.')).toBeVisible()
  await expect(page.getByText('No request history')).toBeVisible()
})

test('blocks redirects before any request reaches a second local origin', async ({ page }) => {
  await page.goto('/')
  await sidebar(page).getByRole('button', { name: 'POST Create Post' }).click()
  await urlField(page).fill(base + '/redirect-response')
  await page.getByRole('tab', { name: /^Headers/ }).first().click()
  await page.getByRole('button', { name: 'Add Header' }).click()
  await page.getByRole('textbox', { name: 'Header key 1', exact: true }).fill('Authorization')
  await page.getByRole('textbox', { name: 'Header value 1', exact: true }).fill('Bearer fixture')
  await send(page)
  await expect(response(page).getByText('Redirect blocked').first()).toBeVisible()
  await expect(response(page).getByText(/browser may hide the destination/i)).toBeVisible()
  expect(originalHits).toBe(1)
  expect(redirectHits).toBe(0)
})

test('confirms non-loopback HTTP data before calling Fetch and supports cancellation', async ({ page }) => {
  await page.addInitScript(() => {
    const fetch = window.fetch.bind(window)
    window.confirmationFetches = 0
    window.fetch = (url, options) => {
      if (new URL(url).hostname !== 'example.test') return fetch(url, options)
      window.confirmationFetches += 1
      return Promise.resolve(new Response('{"id":1}', {
        status: 200, statusText: 'OK', headers: { 'content-type': 'application/json' },
      }))
    }
  })
  await page.goto('/')
  await urlField(page).fill('http://example.test/fixture?filter=sample')
  await send(page)
  await expect(dialog(page)).toHaveAccessibleName('Send over HTTP?')
  await expect(dialog(page)).toContainText('intercepted or modified')
  expect(await page.evaluate(() => window.confirmationFetches)).toBe(0)
  await dialog(page).getByRole('button', { name: 'Cancel' }).click()
  expect(await page.evaluate(() => window.confirmationFetches)).toBe(0)
  await send(page)
  await dialog(page).getByRole('button', { name: 'Send over HTTP', exact: true }).click()
  await expect(response(page).getByText('200 OK', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => window.confirmationFetches)).toBe(1)
})

test('limits a large streamed response, skips body assertions and disables body downloads', async ({ page }) => {
  await page.goto('/')
  await urlField(page).fill(base + '/large-response')
  await send(page)
  await expect(response(page).getByText('Response limit reached', { exact: true })).toBeVisible()
  await expect(response(page).getByText('Skipped', { exact: true })).toBeVisible()
  await expect(response(page).getByRole('button', { name: 'Copy response' })).toBeDisabled()
  await response(page).getByRole('button', { name: 'Download data' }).click()
  await expect(page.getByRole('button', { name: 'Download response JSON' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Download response text' })).toBeDisabled()
})

test('migrates version 1 history without losing collection or request summary data', async ({ page }) => {
  await page.route('**/legacy-fixture', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Legacy fixture</title>' }))
  await page.goto('/legacy-fixture')
  await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('apiforge', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('workspace')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const transaction = request.result.transaction('workspace', 'readwrite')
      transaction.objectStore('workspace').put({
        settings: { historyEnabled: true, timeout: 15 },
        collections: [{ id: 'legacy', name: 'Legacy Collection', requests: [] }],
        history: [{ id: 'old', method: 'GET', url: 'https://example.test/old?filter=fixture', outcome: 'success', status: 200, duration: 22, timestamp: '2026-12-01T00:00:00.000Z' }],
      }, 'state')
      transaction.onabort = () => reject(transaction.error)
      transaction.oncomplete = () => { request.result.close(); resolve() }
    }
  }))
  await page.goto('/#history')
  await expect(sidebar(page).getByRole('button', { name: 'Legacy Collection (0)' })).toBeVisible()
  const reopen = page.getByRole('button', { name: 'Reopen GET request' })
  await expect(reopen).toContainText('Endpoint omitted')
  await expect(page.getByRole('main')).toContainText('22 ms')
  await expect(page.getByRole('main')).not.toContainText('example.test')
  await reopen.click()
  await expect(urlField(page)).toHaveValue('')
  await go(page, 'Settings')
  await page.getByRole('checkbox', { name: /Keep full endpoints/ }).check()
  await go(page, 'Workspace')
  await urlField(page).fill(base + '/users/1?filter=fixture')
  await send(page)
  await expect(response(page).getByText('200 OK', { exact: true })).toBeVisible()
  await go(page, 'History')
  await expect(page.getByRole('main')).toContainText(base + '/users/1?filter=fixture')
})

test('previews sharing and collection exports, cancelling without writing or downloading', async ({ page }) => {
  let downloads = 0
  page.on('download', () => { downloads += 1 })
  await page.addInitScript(() => {
    window.copiedFixture = null
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copiedFixture = text } } })
  })
  await page.goto('/')
  await urlField(page).fill('https://example.test/fixture?filter=demo')
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  const sharePreview = dialog(page).locator('[aria-label="Share preview"]')
  await expect(sharePreview).toHaveText('https://example.test/')
  await dialog(page).getByLabel('Include the path and query values').check()
  await expect(sharePreview).toHaveText('https://example.test/fixture?filter=demo')
  await dialog(page).getByRole('button', { name: 'Close', exact: true }).click()
  expect(await page.evaluate(() => window.copiedFixture)).toBeNull()
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  await dialog(page).getByRole('button', { name: 'Copy', exact: true }).click()
  expect(await page.evaluate(() => window.copiedFixture)).toBe('https://example.test/')
  await dialog(page).getByRole('button', { name: 'Close', exact: true }).click()

  await go(page, 'Collections')
  const openExport = async () => {
    await page.getByRole('main').getByRole('button', { name: 'Actions for Sample APIs' }).click()
    await page.getByRole('button', { name: 'Export collection', exact: true }).click()
  }
  await openExport()
  await expect(preview(page)).not.toContainText('jsonplaceholder')
  await expect(preview(page)).not.toContainText('sample post')
  await dialog(page).getByLabel('Include saved URLs, headers, bodies, and free text').check()
  await expect(preview(page)).toContainText('jsonplaceholder')
  await expect(preview(page)).toContainText('sample post')
  await dialog(page).getByRole('button', { name: 'Cancel', exact: true }).click()
  expect(downloads).toBe(0)
  await openExport()
  const optIn = dialog(page).getByLabel('Include saved URLs, headers, bodies, and free text')
  await expect(optIn).not.toBeChecked()
  await optIn.check()
  const exactJson = await preview(page).textContent()
  const completed = page.waitForEvent('download')
  await dialog(page).getByRole('button', { name: 'Export JSON' }).click()
  expect(await readFile(await (await completed).path(), 'utf8')).toBe(exactJson)
})

test('serves production security headers with styled CodeMirror and working API connections', async ({ page }) => {
  const violations = []
  page.on('console', message => { if (message.text().includes('Content Security Policy')) violations.push(message.text()) })
  const document = await page.goto('/')
  const headers = document.headers()
  expect(headers['content-security-policy']).toContain("script-src 'self'")
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(headers['x-content-type-options']).toBe('nosniff')
  expect(headers['referrer-policy']).toBe('no-referrer')
  expect(headers['permissions-policy']).toBe('camera=(), microphone=(), geolocation=()')
  await expect(page.locator('.cm-editor')).toHaveCSS('font-size', '13px')
  await urlField(page).fill(base + '/users/1')
  await send(page)
  await expect(response(page).getByText('200 OK', { exact: true })).toBeVisible()
  expect(violations).toEqual([])
})

test('supports keyboard navigation, lessons, and direct static hash navigation', async ({ page }) => {
  await page.goto('/#learning')
  await expect(page.getByRole('heading', { name: 'Learning', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Try Example', exact: true })).toHaveCount(10)
  await page.getByRole('button', { name: 'Try Example', exact: true }).first().click()
  await expect(urlField(page)).toHaveValue(/jsonplaceholder/)
  await expect(page.getByText('No response yet')).toBeVisible()
  await page.getByRole('tab', { name: /^Params/ }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('tab', { name: /^Headers/ }).first()).toBeFocused()
  await expect(page.getByRole('tab', { name: /^Headers/ }).first()).toHaveAttribute('aria-selected', 'true')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeFocused()
})

for (const [width, height] of [[1920, 1080], [1600, 900], [1366, 768], [390, 844], [320, 700]]) {
  test('fits ' + width + ' × ' + height + ' without horizontal page overflow', async ({ page }) => {
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'API Workspace' })).toBeVisible()
    await expect(urlField(page)).toBeVisible()
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
    expect(await fits()).toBe(true)
    if (width <= 390) {
      await page.getByRole('button', { name: 'Collection Browser' }).click()
      await expect(sidebar(page).getByRole('button', { name: 'POST Create Post' })).toBeVisible()
      await sidebar(page).getByRole('button', { name: 'POST Create Post' }).click()
      await expect(sidebar(page)).toBeHidden()
    }
    await urlField(page).fill(base + '/users/1?_expand=company')
    await send(page)
    await expect(response(page).getByText(/20[01] (OK|Created)/)).toBeVisible()
    expect(await fits()).toBe(true)
    expect(errors).toEqual([])
    if (process.env.APIFORGE_SCREENSHOTS && [1600, 390].includes(width)) {
      if (width === 1600) {
        for (let index = 0; index < 9; index += 1) {
          await send(page)
          await expect(response(page).getByText('200 OK', { exact: true })).toBeVisible()
        }
      }
      await mkdir('docs/screenshots', { recursive: true })
      await page.screenshot({ path: 'docs/screenshots/' + (width === 1600 ? 'desktop' : 'mobile') + '.png', fullPage: true })
    }
  })
}

test('runs a public JSONPlaceholder GET without interception when live verification is enabled', async ({ page }) => {
  test.skip(!process.env.APIFORGE_LIVE, 'Run with APIFORGE_LIVE=1 to verify the public network.')
  await page.goto('/')
  await expect(urlField(page)).toHaveValue('https://jsonplaceholder.typicode.com/users/1?_expand=company')
  await send(page)
  await expect(response(page).getByText(/^200(?: OK)?$/)).toBeVisible({ timeout: 18000 })
  await expect(response(page).getByText('"Leanne Graham"', { exact: true })).toBeVisible()
})
