import { ASSERTIONS, BODY_MODES, METHODS, blankRequest, effectiveUrl, makeId, makeRow } from './request.js'

export const DEFAULT_SETTINGS = { historyEnabled: true, historyEndpointEnabled: false, timeout: 15 }
export const HISTORY_LIMIT = 100
const DB_NAME = 'apiforge'
const secretName = /auth|token|secret|pass(?:word|phrase|wd)?|api[-_. ]?key|private[-_. ]?key|cookie|credential|session|signature|(^|[-_.])(?:key|sig|jwt|sid|code|pin|otp)(?:$|[-_.])/i
const secretValue = /(?:\b(?:bearer|basic)\s+\S+|\beyJ[\w-]+\.[\w-]+\.[\w-]+|\b(?:sk|pk|ghp|github_pat|xox[baprs])[_-][\w-]+|-----BEGIN [^-]*PRIVATE KEY-----)/i
const commonlySafeHeaders = new Set(['accept', 'accept-language', 'cache-control', 'content-type', 'if-none-match', 'if-modified-since', 'pragma', 'prefer', 'range'])
const sanitizeRows = (rows, risky) => rows.map(row => risky(row) ? { ...row, value: '', description: '', enabled: false } : row)
const riskyParameter = row => Boolean((row.value || row.description) && (secretName.test(row.key) || secretValue.test(row.value + ' ' + row.description)))
export const riskyHeader = row => Boolean((row.value || row.description) && (!commonlySafeHeaders.has(row.key.toLowerCase()) || secretValue.test(row.value + ' ' + row.description)))

function cleanUrl(input) {
  try {
    const url = new URL(input)
    if (!['http:', 'https:'].includes(url.protocol)) return ''
    const hasCredentials = Boolean(url.username || url.password)
    url.username = ''
    url.password = ''
    let changed = hasCredentials
    if (url.hash) {
      url.hash = ''
      changed = true
    }
    const parts = url.pathname.split('/')
    const path = parts.map((part, index) => {
      const decoded = value => { try { return decodeURIComponent(value) } catch { return value } }
      if (part && (secretValue.test(decoded(part)) || (index > 1 && secretName.test(decoded(parts[index - 1]))))) {
        changed = true
        return '[redacted]'
      }
      return part
    }).join('/')
    if (path !== url.pathname) url.pathname = path
    for (const [key, value] of Array.from(url.searchParams)) {
      if (secretName.test(key) || secretValue.test(value)) {
        url.searchParams.delete(key)
        changed = true
      }
    }
    return changed ? url.href : input
  } catch {
    return ''
  }
}

export function redactRequest(request) {
  return {
    ...request,
    url: cleanUrl(request.url),
    params: sanitizeRows(request.params, riskyParameter),
    headers: sanitizeRows(request.headers, riskyHeader),
    body: '',
    assertions: request.assertions.map(rule => (
      rule.expected && (rule.type === 'equals' || rule.type === 'header') ? { ...rule, expected: '' } : rule
    )),
  }
}

export function hasSensitiveValues(request) {
  const safe = redactRequest(request)
  return request.url !== safe.url || Boolean(request.body) || request.params.some(riskyParameter) || request.headers.some(riskyHeader)
    || request.assertions.some((rule, index) => rule.expected !== safe.assertions[index].expected)
}

export function makeHistoryEntry(request, result, timestamp = new Date().toISOString(), keepEndpoint = false) {
  const entry = {
    id: makeId(),
    method: request.method,
    timestamp,
    status: result.status ?? null,
    duration: result.duration,
    outcome: result.outcome,
  }
  if (keepEndpoint) {
    const url = new URL(effectiveUrl(request))
    url.username = ''
    url.password = ''
    url.hash = ''
    entry.url = url.href
  }
  return entry
}

export function recordHistory(history, entry) {
  return [entry, ...history].slice(0, HISTORY_LIMIT)
}

export function reopenHistory(entry) {
  return { ...blankRequest(), method: entry.method, url: entry.url ?? '', name: 'History Request' }
}

function migrateWorkspace(state) {
  if (state.historyPrivacyVersion === 1) return state
  return {
    ...state,
    historyPrivacyVersion: 1,
    settings: { ...DEFAULT_SETTINGS, ...state.settings, historyEndpointEnabled: false },
    history: state.history.map(({ id, method, timestamp, status, duration, outcome }) => ({
      id, method, timestamp, status, duration, outcome,
    })),
  }
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open(DB_NAME, 2)
    opening.onupgradeneeded = event => {
      if (event.oldVersion === 0) opening.result.createObjectStore('workspace')
    }
    opening.onsuccess = () => { opening.result.onversionchange = () => opening.result.close(); resolve(opening.result) }
    opening.onerror = () => reject(opening.error)
    opening.onblocked = () => reject(new Error('Local storage is blocked by another tab.'))
  })
}

// Read and update inside one transaction so two open tabs cannot lose each other's changes.
export async function updateWorkspace(seed, change = value => value) {
  const db = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('workspace', 'readwrite')
      const store = transaction.objectStore('workspace')
      const read = store.get('state')
      let state
      let error
      read.onsuccess = () => {
        try {
          state = change(migrateWorkspace(read.result ?? seed))
          store.put(state, 'state')
        } catch (cause) {
          error = cause
          transaction.abort()
        }
      }
      transaction.oncomplete = () => resolve(state)
      transaction.onabort = () => reject(error ?? transaction.error ?? new Error('Local storage transaction cancelled.'))
    })
  } finally {
    db.close()
  }
}

export const collectionExport = (collection, includeValues = false) => JSON.stringify({
  format: 'apiforge-collection',
  version: 1,
  collection: includeValues ? collection : {
    name: 'Shared Collection',
    requests: collection.requests.map((request, index) => ({
      name: 'Request ' + (index + 1), method: request.method, url: '', params: [], headers: [],
      body: '', bodyMode: request.bodyMode, assertions: [],
    })),
  },
}, null, 2)

const isObject = value => Boolean(value && typeof value === 'object' && !Array.isArray(value))
const isString = (value, limit = 2000) => typeof value === 'string' && value.length <= limit
const validTitle = value => isString(value, 120) && Boolean(value.trim())

function importRows(rows) {
  if (!Array.isArray(rows) || rows.length > 100) throw new Error('A request contains an invalid parameters or headers list.')
  return rows.map(row => {
    if (!isObject(row) || !isString(row.key) || !isString(row.value, 100000) ||
      !isString(row.description ?? '') || typeof row.enabled !== 'boolean') {
      throw new Error('A request contains an invalid parameter or header.')
    }
    return { ...makeRow(row.key, row.value, row.description ?? ''), enabled: row.enabled }
  })
}

export function importCollection(text) {
  let payload
  try { payload = JSON.parse(text) } catch { throw new Error('This file does not contain valid JSON.') }
  const collection = payload?.collection
  if (payload?.format !== 'apiforge-collection' || payload.version !== 1 || !isObject(collection) ||
      !validTitle(collection.name) || !Array.isArray(collection.requests) || collection.requests.length > 250) {
    throw new Error('Choose a version 1 APIForge collection with a valid collection name and requests list.')
  }
  return {
    id: makeId(), name: collection.name.trim(), requests: collection.requests.map(request => {
      if (!isObject(request) || !validTitle(request.name) || !METHODS.includes(request.method) ||
          !isString(request.url, 10000) || (request.url && !/^https?:\/\//i.test(request.url)) ||
          !isString(request.body, 1000000) || !BODY_MODES.includes(request.bodyMode) ||
          !Array.isArray(request.assertions) || request.assertions.length > 100) {
        throw new Error('The collection contains an invalid request.')
      }
      if (request.url) {
        try { new URL(request.url) } catch { throw new Error('An imported request has an invalid HTTP or HTTPS URL.') }
      }
      const assertions = request.assertions.map(rule => {
        if (!isObject(rule) || !Object.hasOwn(ASSERTIONS, rule.type) || !isString(rule.path) || !isString(rule.expected, 100000)) {
          throw new Error('A request contains an invalid assertion.')
        }
        return { id: makeId(), type: rule.type, path: rule.path, expected: rule.expected }
      })
      return {
        id: makeId(), name: request.name.trim(), method: request.method, url: request.url,
        params: importRows(request.params), headers: importRows(request.headers), body: request.body, bodyMode: request.bodyMode, assertions,
      }
    }),
  }
}

export function performanceCsv(rows) {
  const heading = 'sequence,timestamp,method,http_status,duration_ms,outcome'
  return [heading, ...rows.map(row => [row.sequence, row.timestamp, row.method, row.status ?? '', row.duration.toFixed(2), row.outcome].join(','))].join('\r\n') + '\r\n'
}

export function downloadFile(name, contents, type) {
  const url = URL.createObjectURL(new Blob([contents], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const filename = input => input.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'apiforge'
