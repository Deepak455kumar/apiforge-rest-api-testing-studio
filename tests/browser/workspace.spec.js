import { createServer } from 'node:http'
import { mkdir, readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

let api
let base
const example = {
  id: 1, name: 'Leanne Graham', username: 'Bret',
  address: { street: 'Kulas Light', city: 'Gwenborough', zipcode: '92998-3874' },
  company: { name: 'Romaguera-Crona', catchPhrase: 'Multi-layered client-server neural-net' },
}

test.beforeAll(async () => {
  api = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1')
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'accept, content-type, x-project',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-expose-headers': 'x-apiforge-demo',
      'x-apiforge-demo': 'controlled test endpoint',
      'x-private-fixture': 'not exposed to the app',
      'set-cookie': 'fixture=example; HttpOnly',
    }
    if (request.method === 'OPTIONS') return response.writeHead(204, headers).end()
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
  api?.closeAllConnections()
  if (api) await new Promise(resolve => api.close(resolve))
})

const go = (page, name) => page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name }).click()
const urlField = page => page.getByRole('textbox', { name: 'Request URL' })
const send = page => page.getByRole('button', { name: 'Send Request' }).click()
const response = page => page.getByRole('complementary', { name: 'Response inspector' })
const dialog = page => page.getByRole('dialog')
const sidebar = page => page.getByRole('complementary', { name: 'Saved collections' })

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
  const csvPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download performance CSV' }).click()
  expect(await readFile(await (await csvPromise).path(), 'utf8')).toMatch(/sequence,timestamp,method,http_status,duration_ms,outcome[\r\n]+1,.*?,GET,200,\d+\.\d+,success/)
  await response(page).getByRole('button', { name: 'Download data' }).click()
  await page.getByRole('button', { name: 'Download response JSON' }).click()
  const jsonPromise = page.waitForEvent('download')
  await dialog(page).getByRole('button', { name: 'Download', exact: true }).click()
  expect(JSON.parse(await readFile(await (await jsonPromise).path(), 'utf8')).tags).toEqual(['a+b', 'edited value'])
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
  const downloadPromise = page.waitForEvent('download')
  await dialog(page).getByRole('button', { name: 'Export JSON' }).click()
  const contents = await readFile(await (await downloadPromise).path())
  expect(JSON.parse(contents).collection.requests[0]).toMatchObject({ name: 'Saved Test', body: '' })
  await page.getByRole('button', { name: 'Import JSON' }).click()
  await dialog(page).getByLabel('Collection JSON file').setInputFiles({ name: 'test.json', mimeType: 'application/json', buffer: contents })
  await dialog(page).getByRole('button', { name: 'Validate File' }).click()
  await dialog(page).getByRole('button', { name: 'Import Collection' }).click()
  await expect(page.getByRole('main').getByRole('heading', { name: 'Portfolio', exact: true })).toHaveCount(2)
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
  await expect(reopen).toContainText(base + '/users/1?visible=ok')
  await expect(page.getByRole('main')).not.toContainText('temporary')
  await reopen.click()
  await expect(urlField(page)).toHaveValue(base + '/users/1?visible=ok')
  await go(page, 'History')
  await page.getByRole('button', { name: 'Delete history entry' }).click()
  await expect(page.getByText('No request history')).toBeVisible()
  await go(page, 'Settings')
  const historySetting = page.getByRole('checkbox', { name: /request history/i })
  await historySetting.uncheck()
  await expect(historySetting).not.toBeChecked()
  await go(page, 'Workspace')
  await send(page)
  await expect(response(page).getByText('200 OK', { exact: true })).toBeVisible()
  await go(page, 'History')
  await expect(page.getByText('History recording is paused in Settings.')).toBeVisible()
  await expect(page.getByText('No request history')).toBeVisible()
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
