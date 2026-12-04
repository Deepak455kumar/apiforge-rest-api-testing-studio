import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  blankRequest, editUrl, effectiveUrl, evaluateAssertions, executeRequest, getPerformance,
  makeRow, MAX_RESPONSE_BYTES, parseJson, prepareHeaders, prepareRequest, readResponse, validateUrl,
} from '../../src/lib/request'

const base = { ...blankRequest(), url: 'https://example.test/resource' }
const prepared = prepareRequest(base)
const run = fetcher => executeRequest(prepared, { controller: new AbortController(), timeout: 1000, fetcher })
const rule = (type, path, expected) => ({ id: type + path, type, path, expected })

afterEach(() => { vi.useRealTimers() })

describe('request building', () => {
  it('accepts HTTP and HTTPS and rejects unsupported schemes, incomplete URLs, and credentials', () => {
    expect(validateUrl(' http://localhost:8080/test ').hostname).toBe('localhost')
    expect(validateUrl(base.url).protocol).toBe('https:')
    for (const input of ['example.test', 'https:example.test', 'javascript:alert(1)', 'file:///test', 'data:text/plain,x', 'https://a:b@example.test']) {
      expect(() => validateUrl(input)).toThrow()
    }
  })

  it('preserves existing query keys and encodes duplicate active table values before the fragment', () => {
    const request = { ...base, url: base.url + '?q=first%20value#anchor', params: [makeRow('q', 'a+b ∑'), { ...makeRow('q', 'disabled'), enabled: false }] }
    expect(effectiveUrl(request)).toBe(base.url + '?q=first%20value&q=a%2Bb+%E2%88%91#anchor')
    const updated = editUrl(request, base.url + '?q=one&q=two')
    expect(updated.params.map(row => [row.key, row.value])).toEqual([['q', 'one'], ['q', 'two'], ['q', 'disabled']])
    expect(prepareRequest(updated).url).toBe(base.url + '?q=one&q=two')
  })

  it('normalizes and combines duplicate enabled headers and rejects invalid or browser-controlled headers', () => {
    expect(prepareHeaders([makeRow('Accept', 'application/json'), makeRow('accept', 'text/plain'), { ...makeRow('Origin', 'ignored'), enabled: false }]).get('accept'))
      .toBe('application/json, text/plain')
    for (const row of [makeRow('bad name', 'example'), makeRow('X-Custom', 'first\nsecond'), makeRow('Cookie', 'example'), makeRow('Sec-Fetch-Site', 'example')]) {
      expect(() => prepareHeaders([row])).toThrow(/header/)
    }
  })

  it('validates JSON without exposing the input in errors', () => {
    expect(parseJson('{"ok":true}')).toEqual({ ok: true })
    expect(() => parseJson('private-value')).toThrow(/^Invalid JSON\b/)
  })

  it.each(['GET', 'HEAD'])('omits a request body for %s', method => {
    expect(prepareRequest({ ...base, method, body: 'invalid' }).options).not.toHaveProperty('body')
  })

  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])('prepares a JSON payload for %s', method => {
    const options = prepareRequest({ ...base, method, body: '{"id":1}' }).options
    expect(options).toMatchObject({ method, body: '{"id":1}', mode: 'cors', credentials: 'omit' })
    expect(options.headers.get('content-type')).toBe('application/json')
    expect(() => prepareRequest({ ...base, method, body: '{' })).toThrow('Invalid JSON')
  })

  it('supports raw text and URL-encoded form modes and honors an explicit content type', () => {
    const raw = prepareRequest({ ...base, method: 'POST', body: 'sample', bodyMode: 'text' }).options
    const form = prepareRequest({ ...base, method: 'POST', body: 'q=test+value', bodyMode: 'form' }).options
    expect(raw.headers.get('content-type')).toMatch(/^text\/plain/)
    expect(form.headers.get('content-type')).toMatch(/^application\/x-www-form-urlencoded/)
    expect(form.body).toBe('q=test+value')
    const custom = prepareRequest({ ...base, method: 'POST', body: '{}', headers: [makeRow('Content-Type', 'application/problem+json')] })
    expect(custom.options.headers.get('content-type')).toBe('application/problem+json')
  })

  it('requires confirmation for remote HTTP request data and allows ordinary HTTPS and loopback requests', () => {
    const payload = { ...base, method: 'POST', body: '{}', headers: [makeRow('X-Demo', 'fixture')] }
    for (const url of ['https://example.test/resource', 'http://localhost/resource', 'http://127.0.0.1/resource', 'http://[::1]/resource']) {
      expect(prepareRequest({ ...payload, url }).requiresHttpConfirmation).toBe(false)
    }
    expect(prepareRequest({ ...base, url: 'http://example.test/' }).requiresHttpConfirmation).toBe(false)
    expect(prepareRequest({ ...base, url: 'http://example.test/?filter=fixture' }).requiresHttpConfirmation).toBe(true)
    expect(prepareRequest({ ...base, url: 'http://localhost.example.test/path' }).requiresHttpConfirmation).toBe(true)
    expect(prepareRequest({ ...payload, url: 'http://example.test/' }).requiresHttpConfirmation).toBe(true)
  })
})

describe('Fetch lifecycle and response processing', () => {
  it('returns measured bytes, exposed headers, and elapsed time for a real parsed response object', async () => {
    const start = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(37.5)
    const fetcher = vi.fn(async () => new Response('{"city":"Zürich"}', { status: 200, headers: { 'content-type': 'application/json', 'x-demo': 'visible' } }))
    const response = await executeRequest(prepared, { controller: new AbortController(), now: start, timeout: 500, fetcher })
    expect(response).toMatchObject({ status: 200, outcome: 'success', json: { city: 'Zürich' }, duration: 27.5, size: 18 })
    expect(response.headers).toContainEqual(['x-demo', 'visible'])
    expect(fetcher).toHaveBeenCalledWith(prepared.url, expect.objectContaining({ signal: expect.any(AbortSignal) }))
  })

  it('retains HTTP error bodies and reports ambiguous Fetch rejections without their raw message', async () => {
    expect(await run(async () => new Response('not found', { status: 404 }))).toMatchObject({ outcome: 'http-error', status: 404, text: 'not found' })
    const failed = await run(async () => { throw new TypeError('sensitive transport failure') })
    expect(failed.outcome).toBe('network-error')
    expect(failed.message).not.toContain('sensitive transport failure')
    expect(failed).not.toHaveProperty('status')
  })

  it.each([
    { type: 'opaqueredirect', status: 0 },
    Response.redirect('https://destination.example.test/', 307),
  ])('handles a redirect without reusing the request for another destination', async redirectResponse => {
    const draft = { ...base, method: 'POST', body: '{}', headers: [makeRow('Authorization', 'Bearer fixture')] }
    const fetcher = vi.fn(async () => redirectResponse)
    const stopped = await executeRequest(prepareRequest(draft), { controller: new AbortController(), timeout: 1000, fetcher })
    expect(stopped).toMatchObject({ outcome: 'redirect-blocked', message: expect.stringMatching(/may hide the destination/) })
    expect(stopped).not.toHaveProperty('status')
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(base.url, expect.objectContaining({ redirect: 'manual', body: '{}' }))
  })

  it.each([undefined, '1', '900000000'])('enforces the streamed limit with content length %s', async contentLength => {
    const cancel = vi.fn()
    let chunks = 0
    const body = new ReadableStream({
      pull(controller) {
        chunks += 1
        controller.enqueue(new Uint8Array(MAX_RESPONSE_BYTES / 4))
      },
      cancel,
    })
    const headers = { 'content-type': 'application/json' }
    if (contentLength) headers['content-length'] = contentLength
    const result = await run(async () => new Response(body, { headers }))
    expect(result).toMatchObject({ outcome: 'body-limit', status: 200, observedBytes: MAX_RESPONSE_BYTES * 1.25 })
    expect(result).not.toHaveProperty('size')
    expect(result).not.toHaveProperty('text')
    expect(result).not.toHaveProperty('json')
    expect(cancel).toHaveBeenCalledOnce()
    expect(chunks).toBeLessThanOrEqual(6)
  })

  it('parses a small stream even if the advertised content length is too large', async () => {
    const response = new Response('{"ok":true}', { headers: { 'content-type': 'application/json', 'content-length': '900000000' } })
    expect(await readResponse(response, 'GET')).toMatchObject({ kind: 'json', size: 11, json: { ok: true } })
  })

  const abortable = (_, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })
  it('distinguishes timeout and user cancellation', async () => {
    vi.useFakeTimers()
    const timed = executeRequest(prepared, { controller: new AbortController(), timeout: 25, fetcher: abortable })
    await vi.advanceTimersByTimeAsync(25)
    expect(await timed).toMatchObject({ outcome: 'timeout' })
    const controller = new AbortController()
    const cancelled = executeRequest(prepared, { controller, timeout: 100, fetcher: abortable })
    controller.abort()
    expect(await cancelled).toMatchObject({ outcome: 'cancelled' })
  })

  it('times out during body consumption', async () => {
    vi.useFakeTimers()
    const fetcher = async (_, { signal }) => new Response(new ReadableStream({ start(controller) {
      signal.addEventListener('abort', () => controller.error(signal.reason), { once: true })
    } }))
    const timed = executeRequest(prepared, { controller: new AbortController(), timeout: 20, fetcher })
    await vi.advanceTimersByTimeAsync(20)
    expect(await timed).toMatchObject({ outcome: 'timeout' })
  })

  it('identifies empty, invalid JSON, HTML, and unsupported binary responses', async () => {
    expect(await readResponse(new Response(null, { status: 204 }), 'GET')).toMatchObject({ size: 0, kind: 'empty' })
    expect(await readResponse(new Response(null), 'HEAD')).toMatchObject({ size: 0, kind: 'empty' })
    expect(await readResponse(new Response('{invalid}', { headers: { 'content-type': 'application/problem+json' } }), 'GET')).toMatchObject({ kind: 'invalid-json', text: '{invalid}' })
    expect(await readResponse(new Response('<script>example</script>', { headers: { 'content-type': 'text/html' } }), 'GET')).toMatchObject({ kind: 'text' })
    expect(await readResponse(new Response(new Uint8Array([0, 2]), { headers: { 'content-type': 'image/png' } }), 'GET')).toMatchObject({ kind: 'binary', size: 2, text: '' })
  })
})

describe('assertions and metrics', () => {
  it('evaluates status, duration, headers and existing JSON paths, including null', () => {
    const response = { status: 201, duration: 23, json: { data: [{ value: null }], item: { b: true, a: 0 } }, headers: [['content-type', 'application/json; charset=utf-8']] }
    const results = evaluateAssertions([
      rule('status', '', '201'), rule('duration', '', '24'), rule('header', 'Content-Type', 'json'),
      rule('exists', 'data[0].value', ''), rule('equals', 'data[0].value', 'null'),
      rule('equals', 'item', '{"a":0,"b":true}'),
      rule('exists', 'data[0].missing', ''), rule('exists', 'data[0].value.child', ''),
      rule('exists', 'item.constructor', ''), rule('exists', 'data[0].value.', ''), rule('equals', 'item.a', '"0"'),
      rule('header', 'set-cookie', 'x'), rule('duration', '', '23'),
    ], response)
    expect(results.map(result => result.passed)).toEqual([true, true, true, true, true, true, false, false, false, false, false, false, false])
    expect(results[11].detail).toMatch(/unavailable/)
    expect(evaluateAssertions([rule('status', '', '200')], { outcome: 'timeout' })[0]).toMatchObject({ passed: false })
  })

  it('calculates averages and bounds from measured data, including zero', () => {
    expect(getPerformance([])).toBeNull()
    expect(getPerformance([{ duration: 0 }, { duration: 33 }, { duration: 3 }])).toEqual({ average: 12, min: 0, max: 33 })
  })

  it('skips body assertions when the stream limit was reached and still checks status', () => {
    const result = { status: 200, outcome: 'body-limit', duration: 20, headers: [] }
    expect(evaluateAssertions([rule('exists', 'data', ''), rule('equals', 'data', '1'), rule('status', '', '200')], result))
      .toMatchObject([{ skipped: true }, { skipped: true }, { passed: true }])
  })
})
