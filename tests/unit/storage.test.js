import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { blankRequest, makeRow } from '../../src/lib/request'
import {
  collectionExport, DEFAULT_SETTINGS, hasSensitiveValues, HISTORY_LIMIT, importCollection, makeHistoryEntry, performanceCsv,
  recordHistory, redactRequest, reopenHistory, updateWorkspace,
} from '../../src/lib/storage'

const seed = { collections: [], history: [], settings: DEFAULT_SETTINGS, historyPrivacyVersion: 1 }
const draft = {
  ...blankRequest(), id: 'request', name: 'Try endpoint', method: 'POST',
  url: 'https://example.test/resource?token=sample-secret&filter=example#fragment',
  headers: [makeRow('Authorization', 'Bearer example'), makeRow('X-Custom', 'private'), makeRow('Accept', 'application/json')],
  params: [makeRow('api_key', 'key-value'), makeRow('userId', '1')],
  body: '{"sample":"body text"}',
  assertions: [{ id: 'eq', type: 'equals', path: 'id', expected: '42' }],
}
const collection = { id: 'collection', name: 'Examples', requests: [draft] }

beforeEach(async () => { await updateWorkspace(seed, () => seed) })

describe('IndexedDB and history', () => {
  it('persists collection edits and ordered concurrent changes across database connections', async () => {
    await Promise.all([
      updateWorkspace(seed, state => ({ ...state, collections: [...state.collections, collection] })),
      updateWorkspace(seed, state => ({ ...state, collections: [...state.collections, { id: 'other', name: 'Other', requests: [] }] })),
    ])
    const stored = await updateWorkspace(seed)
    expect(stored.collections.map(value => value.name).sort()).toEqual(['Examples', 'Other'])
    await updateWorkspace(seed, state => ({
      ...state, collections: state.collections.map(value => value.id === collection.id ? { ...value, name: 'Renamed', requests: [] } : value),
    }))
    expect((await updateWorkspace(seed)).collections.find(value => value.id === collection.id)).toMatchObject({ name: 'Renamed', requests: [] })
  })

  it('rolls back failed transactions', async () => {
    await expect(updateWorkspace(seed, () => { throw new Error('Rejected change') })).rejects.toThrow('Rejected change')
    expect(await updateWorkspace(seed)).toEqual(seed)
  })

  it('records sanitized metadata, reopens a clean draft, and caps history', () => {
    const entry = makeHistoryEntry(draft, { status: 201, outcome: 'success', duration: 37 }, '2026-12-04T00:00:00.000Z')
    expect(entry).toMatchObject({ method: 'POST', status: 201, duration: 37 })
    expect(entry).not.toHaveProperty('url')
    expect(entry).not.toHaveProperty('headers')
    expect(entry).not.toHaveProperty('body')
    expect(reopenHistory(entry)).toMatchObject({ headers: [], body: '', method: 'POST', url: '' })
    const history = recordHistory(Array.from({ length: 120 }, (_, id) => ({ id })), entry)
    expect(history).toHaveLength(HISTORY_LIMIT)
    expect(history[0]).toEqual(entry)
  })

  it('stores the endpoint only with opt-in and still omits headers, fragments, and bodies', () => {
    const result = { status: 201, outcome: 'success', duration: 37 }
    const retained = makeHistoryEntry(draft, result, '2026-12-04T00:00:00.000Z', true)
    expect(reopenHistory(retained)).toMatchObject({ url: 'https://example.test/resource?token=sample-secret&filter=example&api_key=key-value&userId=1', body: '', headers: [] })
  })

  it('minimizes legacy history in place and preserves existing collections and disabled history', async () => {
    const summary = { id: 'old', method: 'POST', timestamp: '2026-12-04T00:00:00.000Z', status: 201, duration: 20, outcome: 'success' }
    await updateWorkspace(seed, () => ({
      collections: [collection], settings: { historyEnabled: false, timeout: 30 },
      history: [{ ...summary, url: draft.url, headers: draft.headers, body: draft.body }],
    }))
    const migrated = await updateWorkspace(seed)
    expect(migrated).toEqual({
      collections: [collection], settings: { historyEnabled: false, historyEndpointEnabled: false, timeout: 30 },
      history: [summary], historyPrivacyVersion: 1,
    })
    expect(await updateWorkspace(seed)).toEqual(migrated)
  })
})

describe('import and export', () => {
  it('omits likely secrets by default and can include them with opt-in', () => {
    expect(hasSensitiveValues(draft)).toBe(true)
    const safe = redactRequest(draft)
    expect(safe).toMatchObject({ url: 'https://example.test/resource?filter=example', body: '' })
    expect(safe.headers.map(row => [row.value, row.enabled])).toEqual([['', false], ['', false], ['application/json', true]])
    expect(safe.params.map(row => [row.value, row.enabled])).toEqual([['', false], ['1', true]])
    expect(safe.assertions[0].expected).toBe('')
    for (const literal of ['example.test', 'filter', 'userId', 'Try endpoint', 'Examples', 'sample-secret', 'Bearer example', 'key-value', 'body text', 'fragment']) {
      expect(collectionExport(collection)).not.toContain(literal)
    }
    expect(collectionExport(collection, true)).toContain('Bearer example')
  })

  it('validates imports, regenerates IDs, and rejects malformed entries without touching IndexedDB', async () => {
    const raw = JSON.parse(collectionExport(collection))
    const imported = importCollection(JSON.stringify(raw))
    expect(imported).toMatchObject({ name: 'Shared Collection', requests: [{ name: 'Request 1', body: '', url: '', method: 'POST' }] })
    expect(imported.id).not.toBe(collection.id)
    expect(imported.requests[0].id).not.toBe(draft.id)
    expect(() => importCollection(JSON.stringify({ ...raw, version: 2 }))).toThrow(/version/)
    raw.collection.requests[0].headers.push({ key: 'Accept', value: 'application/json', enabled: 'yes' })
    expect(() => importCollection(JSON.stringify(raw))).toThrow(/invalid/)
    expect(await updateWorkspace(seed)).toEqual(seed)
  })

  it('accepts older version 1 collection files with complete request details', () => {
    const legacy = { ...collection, requests: [{ ...draft, headers: [], body: '', url: 'https://example.test/resource?filter=example' }] }
    const restored = importCollection(collectionExport(legacy, true))
    expect(restored.requests[0]).toMatchObject({ name: draft.name, method: draft.method, url: legacy.requests[0].url })
  })

  it('exports measurements as CSV without URLs, headers, or request bodies', () => {
    const csv = performanceCsv([{ sequence: 2, timestamp: '2026-12-04T00:00:00.000Z', method: 'GET', status: 404, duration: 33.234, outcome: 'http-error', url: draft.url }])
    expect(csv).toBe('sequence,timestamp,method,http_status,duration_ms,outcome\r\n2,2026-12-04T00:00:00.000Z,GET,404,33.23,http-error\r\n')
  })
})
