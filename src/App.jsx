import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, CircleAlert, Folder, Plus, X } from 'lucide-react'
import { ActionDialog } from './components/ActionDialog'
import { CollectionsPage, destinations, Header, HistoryPage, LearningPage, SettingsPage, Sidebar } from './components/Library'
import { Response, responseText } from './components/Response'
import { newAssertion, Workspace } from './components/Workspace'
import { Button, IconButton } from './components/ui'
import { initialRequest, seedWorkspace } from './lib/examples'
import { blankRequest, editUrl, effectiveUrl, evaluateAssertions, executeRequest, makeId, prepareRequest, validateUrl } from './lib/request'
import {
  collectionExport, downloadFile, filename, hasSensitiveValues, importCollection, makeHistoryEntry, performanceCsv,
  recordHistory, redactRequest, reopenHistory, updateWorkspace,
} from './lib/storage'

const readPage = () => {
  const hash = window.location.hash.slice(1)
  return destinations.some(item => item.id === hash) ? hash : 'workspace'
}
const updateCollection = (state, id, change) => ({
  ...state, collections: state.collections.map(collection => collection.id === id ? change(collection) : collection),
})
const bodyExportable = result => result && ['json', 'invalid-json', 'text'].includes(result.kind)
const shellQuote = text => "'" + String(text).replaceAll("'", "'\\''") + "'"

export default function App() {
  const [page, setPage] = useState(readPage)
  const [data, setData] = useState(seedWorkspace)
  const [request, setRequest] = useState(initialRequest)
  const [requestKey, setRequestKey] = useState(0)
  const [tab, setTab] = useState('params')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [measurements, setMeasurements] = useState([])
  const [mobileCollections, setMobileCollections] = useState(false)
  const [storageNotice, setStorageNotice] = useState('')
  const [action, setAction] = useState(null)
  const [toast, setToast] = useState(null)
  const runRef = useRef(null)
  const sequence = useRef(0)
  const dataRef = useRef(seedWorkspace)
  const pendingStorage = useRef(Promise.resolve())
  const storageAvailable = useRef(true)

  function commit(change) {
    const operation = pendingStorage.current.then(async () => {
      let next
      if (storageAvailable.current) {
        try {
          next = await updateWorkspace(seedWorkspace, change)
        } catch (cause) {
          if (!['SecurityError', 'QuotaExceededError', 'InvalidStateError', 'UnknownError', 'AbortError'].includes(cause.name) && !(cause instanceof ReferenceError)) throw cause
          storageAvailable.current = false
          setStorageNotice('Local storage is unavailable. Changes will last until this page closes.')
        }
      }
      if (next === undefined) next = change(dataRef.current)
      dataRef.current = next
      setData(next)
      return next
    })
    pendingStorage.current = operation.catch(() => {})
    return operation
  }

  useEffect(() => {
    commit(state => state).then(workspace => {
      const saved = workspace.collections.flatMap(item => item.requests).find(item => item.id === initialRequest.id)
      setRequest(current => current === initialRequest ? saved ?? blankRequest() : current)
    }).catch(() => {
      storageAvailable.current = false
      setStorageNotice('Could not open local storage. Changes will last until this page closes.')
    })
    const listener = () => { setPage(readPage()); setMobileCollections(false) }
    window.addEventListener('hashchange', listener)
    return () => window.removeEventListener('hashchange', listener)
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(timer)
  }, [toast])

  function notify(message, failure = false) {
    setToast({ message, failure })
  }

  function navigate(next) {
    setPage(next)
    setMobileCollections(false)
    if (readPage() !== next || !window.location.hash) window.location.hash = next
  }

  function load(next, draftTab = 'params') {
    if (runRef.current) {
      const previous = runRef.current
      runRef.current = null
      previous.abort()
    }
    setBusy(false)
    setError('')
    setResult(null)
    setRequest(next)
    setRequestKey(value => value + 1)
    setTab(draftTab)
    navigate('workspace')
  }

  function update(patch) {
    setError('')
    setRequest(current => ({ ...current, ...patch }))
  }

  function send(urlInput) {
    if (runRef.current) return
    const snapshot = urlInput === null ? request : editUrl(request, urlInput)
    let prepared
    try {
      prepared = prepareRequest(snapshot)
    } catch (cause) {
      setError(cause.message)
      return
    }
    setError('')
    if (prepared.requiresHttpConfirmation) {
      openAction('insecure-http', { request: snapshot, prepared, origin: new URL(prepared.url).origin })
      return
    }
    void transmit(snapshot, prepared)
  }

  async function transmit(snapshot, prepared) {
    if (runRef.current) return
    const settingsAtSend = dataRef.current.settings
    const controller = new AbortController()
    runRef.current = controller
    setError('')
    setBusy(true)
    setResult(null)
    const requestNumber = ++sequence.current
    const timestamp = new Date().toISOString()
    const response = await executeRequest(prepared, { controller, timeout: settingsAtSend.timeout * 1000 })
    if (response.status !== undefined) {
      const measurement = { sequence: requestNumber, timestamp, method: snapshot.method, duration: response.duration, status: response.status, outcome: response.outcome }
      setMeasurements(rows => [...rows, measurement].slice(-10))
    }
    if (settingsAtSend.historyEnabled && dataRef.current.settings.historyEnabled) {
      commit(state => {
        if (!state.settings.historyEnabled) return state
        const keepEndpoint = settingsAtSend.historyEndpointEnabled && state.settings.historyEndpointEnabled
        const entry = makeHistoryEntry(snapshot, response, timestamp, keepEndpoint)
        return { ...state, history: recordHistory(state.history, entry) }
      })
        .catch(() => notify('Could not record this request in history.', true))
    }
    if (runRef.current !== controller) return
    runRef.current = null
    setResult({ ...response, results: evaluateAssertions(snapshot.assertions, response) })
    setBusy(false)
  }

  async function copy(text, message) {
    try {
      await navigator.clipboard.writeText(text)
      notify(message)
    } catch {
      notify('Clipboard access is unavailable in this browser context.', true)
    }
  }

  function openAction(type, payload = {}) {
    if (type === 'edit') {
      load(payload.request)
      return
    }
    if (type === 'delete-history') {
      commit(state => ({ ...state, history: state.history.filter(entry => entry.id !== payload.entry.id) }))
        .then(() => notify('History entry deleted.')).catch(() => notify('Could not delete this history entry.', true))
      return
    }
    setAction({
      ...payload, type, key: makeId(),
      sensitive: payload.sensitive ?? (['save', 'duplicate'].includes(type) && hasSensitiveValues(payload.request)),
    })
  }

  function showCode(language) {
    try {
      const url = validateUrl(effectiveUrl(request)).origin + '/'
      const text = language === 'curl'
        ? 'curl --request ' + request.method + ' ' + shellQuote(url)
        : 'const response = await fetch(' + JSON.stringify(url) + ', ' + JSON.stringify({
          method: request.method, credentials: 'omit', redirect: 'manual', referrerPolicy: 'no-referrer',
        }, null, 2) + ');\nconst body = await response.text();'
      openAction('code', { text })
    } catch (cause) {
      notify(cause.message, true)
    }
  }

  function share() {
    try {
      const url = validateUrl(effectiveUrl(request))
      url.hash = ''
      openAction('share', { text: url.origin + '/', fullUrl: url.href })
    } catch (cause) {
      notify(cause.message, true)
    }
  }

  function exportResponse(format) {
    if (format === 'csv') {
      openAction('performance-export', { text: performanceCsv(measurements) })
      return
    }
    if (!bodyExportable(result)) return
    openAction('response-export', { text: format === 'json' ? responseText(result) : result.text, format })
  }

  async function submitAction({ name, target, includeValues, file }) {
    const { type, collection, request: saved, text, format } = action
    const retained = input => includeValues ? input : redactRequest(input)
    let message
    if (type === 'insecure-http') {
      setAction(null)
      void transmit(saved, action.prepared)
      return
    }
    if (type === 'import') {
      if (file.size > 5_000_000) throw new Error('Choose a collection JSON file under 5 MB.')
      const imported = importCollection(await file.text())
      openAction('import-review', { collection: imported, sensitive: imported.requests.some(hasSensitiveValues) })
      return
    }
    if (type === 'create') {
      const item = { id: makeId(), name, requests: [] }
      await commit(state => ({ ...state, collections: [...state.collections, item] }))
      message = 'Collection created.'
    } else if (type === 'rename') {
      await commit(state => updateCollection(state, collection.id, current => ({ ...current, name })))
      message = 'Collection renamed.'
    } else if (type === 'save') {
      const record = { ...retained(saved), id: saved.id ?? makeId(), name }
      const destination = target || makeId()
      await commit(state => {
        if (target && !state.collections.some(item => item.id === target)) throw new Error('This collection is no longer available.')
        const collections = target ? state.collections : [...state.collections, { id: destination, name: 'My Requests', requests: [] }]
        return {
          ...state,
          collections: collections.map(item => {
            if (item.id === destination) {
              const existing = item.requests.some(row => row.id === record.id)
              return { ...item, requests: existing ? item.requests.map(row => row.id === record.id ? record : row) : [...item.requests, record] }
            }
            return { ...item, requests: item.requests.filter(row => row.id !== record.id) }
          }),
        }
      })
      setRequest(current => ({ ...current, id: record.id, name }))
      message = 'Request saved.'
    } else if (type === 'duplicate' || type === 'move') {
      const copyOfRequest = type === 'duplicate' ? { ...retained(saved), id: makeId(), name } : null
      await commit(state => {
        const currentCollection = state.collections.find(item => item.id === collection.id)
        const current = currentCollection?.requests.find(row => row.id === saved.id)
        if (!current || (type === 'move' && !state.collections.some(item => item.id === target))) throw new Error('The request or collection is no longer available.')
        if (type === 'duplicate') {
          return updateCollection(state, collection.id, item => ({ ...item, requests: [...item.requests, copyOfRequest] }))
        }
        const moved = updateCollection(state, collection.id, item => ({ ...item, requests: item.requests.filter(row => row.id !== saved.id) }))
        return updateCollection(moved, target, item => ({ ...item, requests: [...item.requests, current] }))
      })
      message = type === 'duplicate' ? 'Request duplicated.' : 'Request moved.'
    } else if (type === 'delete-request' || type === 'delete-collection') {
      await commit(state => type === 'delete-request'
        ? updateCollection(state, collection.id, item => ({ ...item, requests: item.requests.filter(row => row.id !== saved.id) }))
        : { ...state, collections: state.collections.filter(item => item.id !== collection.id) })
      const deleted = type === 'delete-collection' ? collection.requests.map(row => row.id) : [saved.id]
      setRequest(current => deleted.includes(current.id) ? { ...current, id: null } : current)
      message = type === 'delete-request' ? 'Request deleted.' : 'Collection deleted.'
    } else if (type === 'clear-history') {
      await commit(state => ({ ...state, history: [] }))
      message = 'History cleared.'
    } else if (type === 'import-review') {
      const item = { ...collection, requests: collection.requests.map(retained) }
      await commit(state => ({ ...state, collections: [...state.collections, item] }))
      message = 'Collection imported.'
    } else if (type === 'export') {
      downloadFile((includeValues ? filename(collection.name) : 'shared-collection') + '.apiforge.json', collectionExport(collection, includeValues), 'application/json')
      message = 'Collection exported.'
    } else if (type === 'response-export') {
      if (!includeValues) return
      const isJson = format === 'json'
      downloadFile('apiforge-response.' + (isJson ? 'json' : 'txt'), text,
        isJson ? 'application/json' : 'text/plain;charset=utf-8')
      message = 'Response downloaded.'
    } else if (type === 'performance-export') {
      downloadFile('apiforge-performance.csv', text, 'text/csv;charset=utf-8')
      message = 'Performance CSV downloaded.'
    }
    setAction(null)
    if (message) notify(message)
  }

  const foundCollection = data.collections.find(collection => collection.requests.some(item => item.id === request.id))
  return <>
    <a className="skip-link" href="#main-content" onClick={event => {
      event.preventDefault()
      document.getElementById('main-content')?.focus()
    }}>Skip to main content</a>
    <Header page={page} navigate={navigate} />
    {storageNotice && <p role="status" className="storage-notice"><CircleAlert aria-hidden="true" />{storageNotice}</p>}
    <div className="app-shell">
      <div className="mobile-collections">
        <Button icon={Folder} onClick={() => setMobileCollections(value => !value)} aria-expanded={mobileCollections} aria-controls="collection-sidebar">Collection Browser</Button>
        <Button icon={Plus} onClick={() => load(blankRequest())}>New Request</Button>
      </div>
      <Sidebar collections={data.collections} selected={request.id} act={openAction} load={load}
        newRequest={() => load(blankRequest())} mobileOpen={mobileCollections} />
      <main id="main-content" tabIndex={-1} className={page === 'workspace' ? 'main-workspace' : 'main-page'}>
        {page === 'workspace' && <>
          <Workspace key={'request-' + requestKey} request={request} update={update}
            onUrlChange={input => { setError(''); setRequest(current => editUrl(current, input)) }}
            busy={busy} error={error} onSend={send} onCancel={() => runRef.current?.abort()}
            onSave={() => openAction('save', { request, collection: foundCollection })}
            onCode={showCode} onShare={share} tab={tab} setTab={setTab} editorKey={requestKey} copy={copy} />
          <Response key={'response-' + requestKey} result={result} busy={busy} rules={request.assertions} measurements={measurements} copy={copy}
            onAddAssertion={() => { update({ assertions: [...request.assertions, newAssertion()] }); setTab('tests') }} onExport={exportResponse} />
        </>}
        {page === 'collections' && <CollectionsPage collections={data.collections} act={openAction} load={load} />}
        {page === 'history' && <HistoryPage history={data.history} enabled={data.settings.historyEnabled} act={openAction}
          load={entry => load(reopenHistory(entry))} />}
        {page === 'learning' && <LearningPage load={load} />}
        {page === 'settings' && <SettingsPage settings={data.settings} measurements={measurements} onExport={() => exportResponse('csv')}
          save={patch => commit(state => ({ ...state, settings: { ...state.settings, ...patch } }))
            .catch(() => notify('Could not update settings.', true))} />}
      </main>
    </div>
    {action && <ActionDialog key={action.key} action={action} collections={data.collections} onClose={() => setAction(null)} onSubmit={submitAction} copy={copy} />}
    <div className="toast-region" aria-live="polite">{toast && <div className={'toast ' + (toast.failure ? 'toast-error' : '')}>
      {toast.failure ? <CircleAlert aria-hidden="true" /> : <CheckCircle2 aria-hidden="true" />}<span>{toast.message}</span>
      <IconButton icon={X} label="Dismiss message" onClick={() => setToast(null)} />
    </div>}</div>
  </>
}

