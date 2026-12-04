import { useState } from 'react'
import { Copy, Download, Info } from 'lucide-react'
import { collectionExport } from '../lib/storage'
import { Button, Dialog } from './ui'

const titles = {
  save: 'Save Request', create: 'New Collection', rename: 'Rename Collection', move: 'Move Request',
  duplicate: 'Duplicate Request', import: 'Import Collection', 'import-review': 'Review Import',
  export: 'Export Collection', 'delete-collection': 'Delete Collection', 'delete-request': 'Delete Request',
  'clear-history': 'Clear History', code: 'Request Code', share: 'Share Request', 'response-export': 'Download Response',
  'performance-export': 'Download Performance', 'insecure-http': 'Send over HTTP?',
}

export function ActionDialog({ action, collections, onClose, onSubmit, copy }) {
  const { type, request, collection, sensitive } = action
  const [name, setName] = useState(type === 'rename' ? collection.name : type === 'duplicate' ? (request.name.slice(0, 110) + ' Copy') : request?.name ?? '')
  const moveOptions = type === 'move' ? collections.filter(item => item.id !== collection.id) : collections
  const [target, setTarget] = useState(type === 'move' ? moveOptions[0]?.id ?? '' : collection?.id ?? collections[0]?.id ?? '')
  const [includeValues, setIncludeValues] = useState(false)
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const named = ['save', 'create', 'rename', 'duplicate'].includes(type)
  const deleted = type.startsWith('delete-') || type === 'clear-history'
  const collectionPicker = type === 'save' || type === 'move'
  const sensitivityChoice = sensitive && ['save', 'import-review', 'duplicate'].includes(type)
  const textDialog = type === 'code' || type === 'share'
  const responseExport = type === 'response-export'
  const download = type === 'export' || responseExport || type === 'performance-export'
  const preview = type === 'export' ? collectionExport(collection, includeValues)
    : type === 'share' && includeValues ? action.fullUrl : action.text
  const descriptions = {
    save: 'Save this request in your browser’s IndexedDB.',
    move: 'Choose a destination collection for ' + (request?.name ?? '') + '.',
    import: 'Choose a version 1 APIForge collection JSON file to validate before saving.',
    'import-review': collection?.requests.length + ' requests will be added to a new collection named “' + collection?.name + '”.',
    export: 'The default download contains request methods and body formats with generic names. Inspect the preview before publishing the file.',
    'delete-collection': 'Delete “' + collection?.name + '” and its saved requests from this browser?',
    'delete-request': 'Delete the saved request “' + request?.name + '”?',
    'clear-history': 'Remove all recorded request history from this browser?',
    code: 'This example uses the origin only. Add your path, query, headers, or body before use.',
    share: 'The default preview shows only the origin. Review it for private endpoint information before copying or sharing.',
    'response-export': 'Review the full response for private data before downloading or publishing it.',
    'performance-export': 'Review the execution timestamps, methods, statuses, durations, and outcomes before downloading.',
    'insecure-http': 'This request includes data and targets ' + action.origin + '. HTTP traffic can be intercepted or modified in transit.',
  }
  const submit = async event => {
    event.preventDefault()
    if (submitting) return
    if (named && !name.trim()) { setError('Enter a name.'); return }
    if (collectionPicker && !target && (type === 'move' || collections.length)) { setError('Choose a collection.'); return }
    if (type === 'import' && !file) { setError('Choose a JSON file.'); return }
    setError('')
    setSubmitting(true)
    try {
      await onSubmit({ name: name.trim(), target, includeValues, file })
    } catch (cause) {
      setError(cause.message)
    } finally {
      setSubmitting(false)
    }
  }
  const actionLabel = {
    save: 'Save Request', create: 'Create Collection', rename: 'Rename Collection', move: 'Move Request',
    duplicate: 'Duplicate Request', import: 'Validate File', 'import-review': 'Import Collection',
    export: 'Export JSON', 'delete-collection': 'Delete Collection', 'delete-request': 'Delete Request',
    'clear-history': 'Clear History', 'response-export': 'Download', 'performance-export': 'Download',
    'insecure-http': 'Send over HTTP',
  }[type]
  return <Dialog title={titles[type]} wide={textDialog || download} onClose={() => { if (!submitting) onClose() }}>
    {textDialog ? <>
      <p className="field-note">{descriptions[type]}</p>
      {type === 'share' && action.fullUrl !== action.text && <label className="disclosure-choice">
        <input type="checkbox" checked={includeValues} onChange={event => setIncludeValues(event.target.checked)} />
        Include the path and query values
      </label>}
      <pre className="snippet" tabIndex={0} aria-label={type === 'share' ? 'Share preview' : 'Code preview'}>{preview}</pre>
      <div className="dialog-actions"><Button onClick={onClose}>Close</Button><Button variant="primary" icon={Copy} onClick={() => copy(preview, type === 'code' ? 'Code copied.' : 'Endpoint URL copied.')}>Copy</Button></div>
    </> : <form onSubmit={submit} className="dialog-form">
      {descriptions[type] && <p className="field-note">{descriptions[type]}</p>}
      {named && <label>{['create', 'rename'].includes(type) ? 'Collection name' : 'Request name'}
        <input autoFocus value={name} maxLength={120} onChange={event => setName(event.target.value)} />
      </label>}
      {collectionPicker && <label>{type === 'move' ? 'Destination collection' : 'Collection'}
        <select aria-label={type === 'move' ? 'Destination collection' : 'Collection'} value={target} onChange={event => setTarget(event.target.value)}>
          {!moveOptions.length && <option value="">{type === 'save' ? 'Create a My Requests collection' : 'No other collections available'}</option>}
          {moveOptions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>}
      {type === 'import' && <label>Collection JSON file<input type="file" accept=".json,application/json" onChange={event => setFile(event.target.files[0] ?? null)} /></label>}
      {sensitivityChoice && <div className="sensitive-choice">
        <p><Info aria-hidden="true" />This data contains a body, custom headers, or other values that may be sensitive. APIForge omits them by default.</p>
        <label><input type="checkbox" checked={includeValues} onChange={event => setIncludeValues(event.target.checked)} />Include bodies and potentially sensitive values</label>
      </div>}
      {type === 'export' && <label className="disclosure-choice">
        <input type="checkbox" checked={includeValues} onChange={event => setIncludeValues(event.target.checked)} />
        Include saved URLs, headers, bodies, and free text
      </label>}
      {download && <pre className="snippet" tabIndex={0} aria-label="Export preview">{preview}</pre>}
      {responseExport && <label className="disclosure-choice">
        <input type="checkbox" checked={includeValues} onChange={event => setIncludeValues(event.target.checked)} />
        I reviewed the full response body
      </label>}
      {error && <p className="error-text" role="alert">{error}</p>}
      <div className="dialog-actions">
        <Button onClick={onClose} disabled={submitting}>Cancel</Button>
        <Button type="submit" variant={deleted || type === 'insecure-http' ? 'danger-button' : 'primary'}
          disabled={submitting || (type === 'move' && !moveOptions.length) || (responseExport && !includeValues)}
          icon={download ? Download : undefined}>{submitting ? 'Working…' : actionLabel}</Button>
      </div>
    </form>}
  </Dialog>
}
