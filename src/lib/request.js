export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']
export const BODY_MODES = ['text', 'json', 'form']
export const MAX_RESPONSE_BYTES = 2 * 1024 * 1024
const redirectStatuses = new Set([301, 302, 303, 307, 308])
export const ASSERTIONS = {
  status: 'Status is',
  exists: 'Response has',
  equals: 'JSON property equals',
  duration: 'Duration below',
  header: 'Response header contains',
}

export const makeId = () => globalThis.crypto?.randomUUID?.()
  ?? Array.from(globalThis.crypto.getRandomValues(new Uint32Array(4)), value => value.toString(16).padStart(8, '0')).join('')
export const makeRow = (key = '', value = '', description = '') => ({ id: makeId(), key, value, description, enabled: true })
export const blankRequest = () => ({
  id: null, name: 'Untitled Request', method: 'GET', url: '', params: [], headers: [],
  body: '', bodyMode: 'json', assertions: [],
})
export const allowsBody = method => method !== 'GET' && method !== 'HEAD'

export function validateUrl(input) {
  const raw = input.trim()
  let url
  try {
    url = new URL(raw)
  } catch {
    throw new Error('Enter a complete HTTP or HTTPS URL, including the scheme.')
  }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only HTTP and HTTPS URLs are supported.')
  if (!/^https?:\/\/[^/\\\s]/i.test(raw)) throw new Error('Enter a complete HTTP or HTTPS URL, including the scheme.')
  if (url.username || url.password) throw new Error('Remove credentials from the URL and use an authentication header instead.')
  return url
}

// Leave hand-entered query text and its encoding intact when appending table rows.
export function effectiveUrl(request) {
  const raw = request.url.trim()
  const params = new URLSearchParams(request.params.filter(row => row.enabled && row.key.trim()).map(row => [row.key, row.value]))
  if (!params.size) return raw
  const hashIndex = raw.indexOf('#')
  const beforeHash = hashIndex < 0 ? raw : raw.slice(0, hashIndex)
  const hash = hashIndex < 0 ? '' : raw.slice(hashIndex)
  const separator = /[?&]$/.test(beforeHash) ? '' : beforeHash.includes('?') ? '&' : '?'
  return beforeHash + separator + params.toString() + hash
}

const splitQuery = input => {
  const index = input.indexOf('#')
  const beforeHash = index < 0 ? input : input.slice(0, index)
  const hash = index < 0 ? '' : input.slice(index)
  const question = beforeHash.indexOf('?')
  return question < 0 ? [beforeHash, '', hash] : [beforeHash.slice(0, question), beforeHash.slice(question + 1), hash]
}

export function editUrl(request, input) {
  const [base, query, hash] = splitQuery(input)
  const [, oldQuery] = splitQuery(effectiveUrl(request))
  if (query === oldQuery) {
    const [, storedQuery] = splitQuery(request.url)
    return { ...request, url: base + (storedQuery ? '?' + storedQuery : '') + hash }
  }
  const previous = request.params.filter(row => row.enabled && row.key.trim())
  const rows = [...new URLSearchParams(query)].map(([key, value]) => {
    const index = previous.findIndex(row => row.key === key && row.value === value)
    return index < 0 ? makeRow(key, value) : previous.splice(index, 1)[0]
  })
  return { ...request, url: base + hash, params: [...rows, ...request.params.filter(row => !row.enabled || !row.key.trim())] }
}

const forbidden = new Set([
  'accept-charset', 'accept-encoding', 'access-control-request-headers', 'access-control-request-method',
  'connection', 'content-length', 'cookie', 'cookie2', 'date', 'dnt', 'expect', 'host', 'keep-alive',
  'origin', 'referer', 'set-cookie', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'via', 'user-agent',
])
const contentTypes = {
  json: 'application/json',
  text: 'text/plain;charset=UTF-8',
  form: 'application/x-www-form-urlencoded;charset=UTF-8',
}
const namePattern = /^[!#$%&'*+.^_\x60|~0-9a-z-]+$/i

export function prepareHeaders(rows) {
  const headers = new Headers()
  for (const row of rows) {
    if (!row.enabled || (!row.key && !row.value)) continue
    const name = row.key
    const key = name.toLowerCase()
    if (!namePattern.test(name)) throw new Error('A request header has an invalid name.')
    if (forbidden.has(key) || /^(proxy-|sec-)/.test(key) ||
        (/^x-http-method(?:-override)?$|^x-method-override$/.test(key) && /(^|,)\s*(connect|trace|track)\s*(,|$)/i.test(row.value))) {
      throw new Error('Remove or disable the browser-controlled header “' + name + '”.')
    }
    if (/[\x00-\x08\x0a-\x1f\x7f]|[^\x00-\xff]/.test(row.value)) throw new Error('A request header has an invalid value. Use single-line HTTP header values.')
    headers.append(name, row.value)
  }
  return headers
}

export function parseJson(text) {
  try {
    return JSON.parse(text)
  } catch (error) {
    const position = /\bposition (\d+)/i.exec(error.message)
    const location = position ? ' at character ' + (Number(position[1]) + 1) : ''
    throw new Error('Invalid JSON' + location + '. Check quotes, commas, and matching brackets.')
  }
}

export function prepareRequest(request) {
  const url = validateUrl(effectiveUrl(request))
  url.hash = ''
  if (!METHODS.includes(request.method)) throw new Error('Select a supported HTTP method.')
  const headers = prepareHeaders(request.headers)
  const options = { method: request.method, headers, credentials: 'omit', mode: 'cors', redirect: 'manual', referrerPolicy: 'no-referrer' }
  if (allowsBody(request.method) && request.body !== '') {
    if (request.bodyMode === 'json') parseJson(request.body)
    options.body = request.body
    if (!headers.has('content-type')) headers.set('content-type', contentTypes[request.bodyMode])
  }
  const hostname = url.hostname.replace(/\.$/, '')
  const loopback = hostname === 'localhost' || hostname.endsWith('.localhost')
    || /^127(?:\.\d{1,3}){3}$/.test(hostname) || hostname === '[::1]'
  const hasRequestData = url.pathname !== '/' || Boolean(url.search) || [...headers].length > 0 || Boolean(options.body)
  return { url: url.href, options, requiresHttpConfirmation: url.protocol === 'http:' && !loopback && hasRequestData }
}

async function readBoundedBody(body, signal) {
  const reader = body.getReader()
  const cancel = () => { void reader.cancel().catch(() => {}) }
  let size = 0
  let buffer = new Uint8Array()
  signal?.addEventListener('abort', cancel, { once: true })
  try {
    while (true) {
      signal?.throwIfAborted()
      const { done, value } = await reader.read()
      signal?.throwIfAborted()
      if (done) return { bytes: buffer.subarray(0, size) }
      const nextSize = size + value.byteLength
      if (nextSize > MAX_RESPONSE_BYTES) {
        cancel()
        return { observedBytes: nextSize }
      }
      if (nextSize > buffer.byteLength) {
        const expanded = new Uint8Array(Math.min(MAX_RESPONSE_BYTES, Math.max(nextSize, 8192, buffer.byteLength * 2)))
        expanded.set(buffer)
        buffer = expanded
      }
      buffer.set(value, size)
      size = nextSize
    }
  } finally {
    signal?.removeEventListener('abort', cancel)
    reader.releaseLock()
  }
}

export async function readResponse(response, method, signal) {
  const headers = [...response.headers.entries()]
  const contentType = response.headers.get('content-type') ?? ''
  const metadata = { status: response.status, statusText: response.statusText, ok: response.ok, headers }
  if (method === 'HEAD' || [204, 205, 304].includes(response.status) || response.body === null) {
    return { ...metadata, size: 0, text: '', kind: 'empty' }
  }
  if (!response.body?.getReader) {
    return { ...metadata, kind: 'body-unavailable', message: 'This browser could not provide a response stream for a bounded read.' }
  }
  const { bytes, observedBytes } = await readBoundedBody(response.body, signal)
  if (!bytes) {
    return {
      ...metadata, kind: 'body-limit', observedBytes,
      message: 'The response exceeded 2 MiB. Reading stopped and the incomplete body was discarded.',
    }
  }
  const size = bytes.byteLength
  if (!size) return { ...metadata, size, text: '', kind: 'empty' }
  const type = contentType.split(';')[0].trim().toLowerCase()
  const expectsJson = type.endsWith('/json') || type.endsWith('+json')
  if (type && !expectsJson && !type.startsWith('text/') && !/(?:\/|\+)xml$|javascript$|\/x-www-form-urlencoded$/.test(type)) {
    return { ...metadata, size, text: '', kind: 'binary' }
  }
  const charset = /charset\s*=\s*["']?([\w.-]+)/i.exec(contentType)?.[1] ?? 'utf-8'
  let decoder
  try { decoder = new TextDecoder(charset) } catch { decoder = new TextDecoder() }
  const text = decoder.decode(bytes)
  if (!type && /[\u0000\uFFFD]/.test(text)) return { ...metadata, size, text: '', kind: 'binary' }
  if (expectsJson || !type || /^[\s\uFEFF]*[{[]/.test(text)) {
    try {
      const json = JSON.parse(text)
      return { ...metadata, size, text, json, kind: 'json' }
    } catch {
      if (expectsJson) return { ...metadata, size, text, kind: 'invalid-json' }
    }
  }
  return { ...metadata, size, text, kind: 'text' }
}

export async function executeRequest(prepared, { controller, timeout, fetcher = fetch, now = () => performance.now() }) {
  const start = now()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeout)
  try {
    const response = await fetcher(prepared.url, { ...prepared.options, signal: controller.signal })
    controller.signal.throwIfAborted()
    if (response.type === 'opaqueredirect' || redirectStatuses.has(response.status)) {
      return {
        duration: now() - start, outcome: 'redirect-blocked',
        message: 'APIForge stopped at a redirect to keep the request at the address you approved. The browser may hide the destination.',
      }
    }
    const result = await readResponse(response, prepared.options.method, controller.signal)
    if (controller.signal.aborted) throw controller.signal.reason
    return { ...result, duration: now() - start, outcome: result.message ? result.kind : result.ok ? 'success' : 'http-error' }
  } catch {
    const details = timedOut
      ? { outcome: 'timeout', message: 'The request reached its timeout. You can change the limit in Settings.' }
      : controller.signal.aborted
        ? { outcome: 'cancelled', message: 'The request was cancelled.' }
        : { outcome: 'network-error', message: 'The browser could not read a response. Network, TLS, mixed-content, or CORS restrictions may be involved.' }
    return { ...details, duration: now() - start }
  } finally {
    clearTimeout(timer)
  }
}

function readPath(root, path) {
  const pattern = /(?:^|\.)([^.[\]]+)|\[(\d+)\]/g
  let offset = 0
  let value = root
  for (const match of path.matchAll(pattern)) {
    if (match.index !== offset || value === null || typeof value !== 'object' || !Object.hasOwn(value, match[1] ?? match[2])) {
      return { found: false }
    }
    offset += match[0].length
    value = value[match[1] ?? match[2]]
  }
  return { found: offset > 0 && offset === path.length, value }
}

function equalJson(left, right) {
  if (Object.is(left, right)) return true
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object' || Array.isArray(left) !== Array.isArray(right)) return false
  const keys = Object.keys(left)
  return keys.length === Object.keys(right).length && keys.every(key => Object.hasOwn(right, key) && equalJson(left[key], right[key]))
}

export function assertionLabel(rule) {
  if (rule.type === 'exists') return ASSERTIONS.exists + ' ' + (rule.path || 'property')
  if (rule.type === 'equals' || rule.type === 'header') return ASSERTIONS[rule.type] + (rule.path ? ' · ' + rule.path : '')
  return ASSERTIONS[rule.type] + (rule.expected ? ' ' + rule.expected + (rule.type === 'duration' ? ' ms' : '') : '')
}

export function evaluateAssertions(rules, response) {
  return rules.map(rule => {
    if ((response.outcome === 'body-limit' || response.outcome === 'body-unavailable') && ['exists', 'equals'].includes(rule.type)) {
      return { id: rule.id, label: assertionLabel(rule), skipped: true, detail: 'The full response body is unavailable.' }
    }
    let passed = false
    let detail = 'No HTTP response was available.'
    if (response.status !== undefined) {
      const expected = rule.expected.trim()
      const path = rule.path.trim()
      if (rule.type === 'status') {
        passed = /^\d{3}$/.test(expected) && response.status === Number(expected)
        detail = 'Received HTTP ' + response.status + '.'
      } else if (rule.type === 'duration') {
        passed = Boolean(expected) && Number.isFinite(Number(expected)) && Number(expected) > 0 && response.duration < Number(expected)
        detail = 'Measured ' + Math.round(response.duration) + ' ms.'
      } else if (rule.type === 'header') {
        const entry = response.headers.find(([name]) => name.toLowerCase() === path.toLowerCase())
        passed = Boolean(entry && expected && entry[1].includes(expected))
        detail = entry ? (passed ? 'Header contains the expected text.' : 'Header did not contain the expected text.') : 'Header is absent or unavailable to browser JavaScript.'
      } else {
        const { found, value } = readPath(response.json, path)
        passed = found && rule.type === 'exists'
        detail = found ? 'The property exists.' : 'The JSON property is missing.'
        if (found && rule.type === 'equals') {
          try {
            passed = equalJson(value, parseJson(expected))
            detail = passed ? 'Property matches the expected JSON value.' : 'Property differs from the expected JSON value.'
          } catch {
            detail = 'Enter an expected JSON value. Put quotation marks around strings.'
          }
        }
      }
    }
    return { id: rule.id, label: assertionLabel(rule), passed, detail }
  })
}

export function getPerformance(rows) {
  if (!rows.length) return null
  const durations = rows.map(row => row.duration)
  return {
    average: durations.reduce((total, duration) => total + duration, 0) / rows.length,
    min: Math.min(...durations),
    max: Math.max(...durations),
  }
}
