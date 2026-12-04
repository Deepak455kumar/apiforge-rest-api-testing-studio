import { useRef, useState } from 'react'
import {
  Braces, ChevronDown, CodeXml, Copy, FlaskConical, Info, Layers3, ListFilter,
  Plus, Redo2, Save, Send, Share2, Square, Trash2, Undo2, WandSparkles,
} from 'lucide-react'
import { allowsBody, ASSERTIONS, effectiveUrl, makeId, makeRow, METHODS, parseJson } from '../lib/request'
import { Editor } from './Editor'
import { Button, Empty, IconButton, Menu, Tabs } from './ui'

export const newAssertion = () => ({ id: makeId(), type: 'status', path: '', expected: '200' })

function KeyValueTable({ rows, onChange, isHeader }) {
  const noun = isHeader ? 'Header' : 'Parameter'
  const edit = (id, patch) => onChange(rows.map(row => row.id === id ? { ...row, ...patch } : row))
  const add = (patch = {}) => onChange([...rows, { ...makeRow(), ...patch }])
  const placeholder = { id: 'new', key: '', value: '', description: '', enabled: false }
  return <section className="key-value-section">
    <h2 className="section-title"><ListFilter aria-hidden="true" />{isHeader ? 'Request Headers' : 'Query Parameters'}</h2>
    <div className="kv-table">
      <div className="kv-row kv-heading" aria-hidden="true"><span /><span>Key</span><span>Value</span><span>Description</span><span /></div>
      {[...rows, placeholder].map((row, index) => {
        const isNew = row === placeholder
        const setField = patch => isNew ? add(patch) : edit(row.id, patch)
        return <div className="kv-row" key={row.id}>
          <div className="kv-check"><input type="checkbox" checked={row.enabled}
            aria-label={isNew ? 'Add enabled ' + noun.toLowerCase() : 'Enable ' + noun.toLowerCase() + ' ' + (index + 1)}
            onChange={event => setField({ enabled: event.target.checked })} /></div>
          {['key', 'value', 'description'].map(field => <div key={field} className={'kv-field kv-' + field}>
            <input aria-label={(isNew ? 'New ' : '') + noun + ' ' + field + (isNew ? '' : ' ' + (index + 1))}
              autoComplete="off" spellCheck="false" placeholder={field[0].toUpperCase() + field.slice(1)}
              value={row[field]} onChange={event => {
                setField({ [field]: event.target.value })
                if (isNew) {
                  const input = event.target
                  requestAnimationFrame(() => {
                    const addedInput = input.closest('.kv-row')?.previousElementSibling?.querySelector('.kv-' + field + ' input')
                    addedInput?.focus()
                    addedInput?.setSelectionRange(addedInput.value.length, addedInput.value.length)
                  })
                }
              }} />
          </div>)}
          <div className="kv-delete">{!isNew && <IconButton icon={Trash2} label={'Delete ' + noun.toLowerCase() + ' ' + (index + 1)}
            onClick={() => onChange(rows.filter(item => item.id !== row.id))} />}</div>
        </div>
      })}
    </div>
    <Button icon={Plus} onClick={() => add()}>{'Add ' + noun}</Button>
    {isHeader && <p className="field-note">Browsers control headers such as Cookie, Host, and Origin. Duplicate names are combined by Fetch.</p>}
  </section>
}

function BodyPanel({ request, update, copy }) {
  const editor = useRef(null)
  const [feedback, setFeedback] = useState('')
  const allowed = allowsBody(request.method)
  const modes = [{ id: 'text', label: 'Raw' }, { id: 'json', label: 'JSON' }, { id: 'form', label: 'Form' }]
  const updateBody = value => { setFeedback(''); update({ body: value }) }
  return <section className="body-section">
    <div className="body-heading">
      <h2 className="section-title"><Braces aria-hidden="true" />Request Body <span>({request.bodyMode === 'json' ? 'JSON' : request.bodyMode === 'form' ? 'Form' : 'Text'})</span></h2>
      <div className="body-actions">
        <div className="segmented" aria-label="Request body format" role="group">
          {modes.map(mode => <button key={mode.id} type="button" aria-pressed={request.bodyMode === mode.id}
            onClick={() => { setFeedback(''); update({ bodyMode: mode.id }) }}>{mode.label}</button>)}
        </div>
        <Button icon={WandSparkles} disabled={request.bodyMode !== 'json' || !request.body.trim()}
          onClick={() => {
            try {
              updateBody(JSON.stringify(parseJson(request.body), null, 2))
              setFeedback('JSON formatted.')
            } catch (error) { setFeedback(error.message) }
          }}>Format</Button>
      </div>
    </div>
    <div className="body-editor">
      <Editor ref={editor} value={request.body} onChange={updateBody} mode={request.bodyMode} label="Request body editor"
        hint={allowed ? (request.bodyMode === 'form' ? 'key=value&another=value' : 'Enter a request body…') : request.method + ' requests are sent without a body.'} />
    </div>
    <div className="editor-footer">
      <span role="status" className={feedback.startsWith('Invalid') ? 'error-text' : ''}>
        {feedback || (allowed ? (request.bodyMode === 'form' ? 'Enter URL-encoded key=value pairs.' : 'Optional request payload') : 'Body omitted for ' + request.method)}
      </span>
      <div className="editor-buttons">
        <IconButton icon={Undo2} label="Undo body edit" onClick={() => editor.current?.undo()} />
        <IconButton icon={Redo2} label="Redo body edit" onClick={() => editor.current?.redo()} />
        <IconButton icon={Copy} label="Copy request body" disabled={!request.body} onClick={() => copy(request.body, 'Request body copied.')} />
        <IconButton icon={Trash2} label="Clear request body" disabled={!request.body} onClick={() => updateBody('')} />
      </div>
    </div>
  </section>
}

function AssertionEditor({ rules, onChange }) {
  const change = (id, patch) => onChange(rules.map(rule => rule.id === id ? { ...rule, ...patch } : rule))
  return <section className="assertion-editor">
    <h2 className="section-title"><FlaskConical aria-hidden="true" />Request Assertions</h2>
    {!rules.length && <Empty title="No assertions configured">Add a check for an HTTP status, JSON property, response header, or duration.</Empty>}
    {rules.map((rule, index) => <div className="rule-editor" key={rule.id}>
      <label>Assertion {index + 1}<select aria-label={'Assertion ' + (index + 1)} value={rule.type} onChange={event => change(rule.id, { type: event.target.value, path: '', expected: event.target.value === 'status' ? '200' : '' })}>
        {Object.entries(ASSERTIONS).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </select></label>
      {['exists', 'equals', 'header'].includes(rule.type) && <label>{rule.type === 'header' ? 'Header name' : 'JSON path'}
        <input value={rule.path} placeholder={rule.type === 'header' ? 'content-type' : 'data.items[0].id'} onChange={event => change(rule.id, { path: event.target.value })} />
      </label>}
      {rule.type !== 'exists' && <label>{rule.type === 'duration' ? 'Limit (ms)' : 'Expected value'}
        <input value={rule.expected} placeholder={rule.type === 'equals' ? '"example", 42, or null' : 'Expected value'}
          inputMode={['status', 'duration'].includes(rule.type) ? 'numeric' : 'text'} onChange={event => change(rule.id, { expected: event.target.value })} />
      </label>}
      <IconButton icon={Trash2} label={'Remove assertion ' + (index + 1)} onClick={() => onChange(rules.filter(item => item.id !== rule.id))} />
    </div>)}
    <Button icon={Plus} onClick={() => onChange([...rules, newAssertion()])}>Add Assertion</Button>
    <p className="field-note">Use dot paths or array indexes, such as address.city or items[0].id. Values for equality checks use JSON syntax.</p>
  </section>
}

export function Workspace({ request, update, onUrlChange, busy, error, onSend, onCancel, onSave, onCode, onShare, tab, setTab, editorKey, copy }) {
  const requestTabs = [
    { id: 'params', label: 'Params (' + request.params.filter(row => row.enabled && row.key.trim()).length + ')' },
    { id: 'headers', label: 'Headers (' + request.headers.filter(row => row.enabled && row.key.trim()).length + ')' },
    { id: 'body', label: 'Body' },
    { id: 'tests', label: 'Tests (' + request.assertions.length + ')' },
  ]
  const [urlInput, setUrlInput] = useState(null)
  const handleSend = event => {
    event.preventDefault()
    onSend(urlInput)
  }
  return <section className="surface workspace-panel" aria-labelledby="workspace-title">
    <header className="workspace-heading">
      <CodeXml className="workspace-symbol" aria-hidden="true" />
      <div className="workspace-title"><h1 id="workspace-title">API Workspace</h1><p>Build, test, and monitor REST API requests</p></div>
      <div className="workspace-actions">
        <Button icon={Save} onClick={onSave}>Save</Button>
        <Menu icon={CodeXml} label={<>Code <ChevronDown aria-hidden="true" /></>}>
          <button type="button" onClick={() => onCode('fetch')}>JavaScript Fetch</button>
          <button type="button" onClick={() => onCode('curl')}>cURL</button>
        </Menu>
        <Button icon={Share2} onClick={onShare}>Share</Button>
      </div>
    </header>
    <form className="request-bar" onSubmit={handleSend} noValidate>
      <div className={'method-select method-' + request.method.toLowerCase()}>
        <select aria-label="HTTP method" value={request.method} onChange={event => update({ method: event.target.value })}>
          {METHODS.map(method => <option key={method}>{method}</option>)}
        </select><ChevronDown aria-hidden="true" />
      </div>
      <input type="url" inputMode="url" spellCheck="false" autoComplete="off" aria-label="Request URL"
        aria-invalid={Boolean(error)} aria-describedby={error ? 'request-error' : undefined}
        placeholder="https://api.example.com/resource" value={urlInput ?? effectiveUrl(request)}
        onFocus={event => setUrlInput(event.target.value)} onChange={event => { setUrlInput(event.target.value); onUrlChange(event.target.value) }}
        onBlur={() => setUrlInput(null)} />
      <Button type={busy ? 'button' : 'submit'} icon={busy ? Square : Send} variant={busy ? 'danger-button' : 'primary'}
        onClick={busy ? event => { event.preventDefault(); onCancel() } : undefined}>
        {busy ? 'Cancel Request' : 'Send Request'}
      </Button>
    </form>
    {error && <p id="request-error" className="request-error" role="alert"><Info aria-hidden="true" />{error}</p>}
    <div className="request-content">
      <Tabs items={requestTabs} value={tab} onChange={setTab} label="Request configuration" prefix="request-tab" />
      <div id="request-tab-panel" className="request-config" role="tabpanel" aria-labelledby={'request-tab-' + tab}>
        {tab === 'params' && <KeyValueTable rows={request.params} onChange={params => update({ params })} />}
        {tab === 'headers' && <KeyValueTable isHeader rows={request.headers} onChange={headers => update({ headers })} />}
        {tab === 'tests' && <AssertionEditor rules={request.assertions} onChange={assertions => update({ assertions })} />}
        <div className={tab === 'tests' ? 'hidden' : ''}><BodyPanel key={editorKey} request={request} update={update} copy={copy} /></div>
      </div>
      <footer className="workspace-notices">
        <div className="notice notice-cors"><Info aria-hidden="true" /><div><strong>Browser requests subject to CORS</strong><p>Some APIs may block requests from a browser due to CORS policy.</p></div></div>
        <div className="notice notice-local"><Layers3 aria-hidden="true" /><div><strong>Local-first &amp; private</strong><p>Saved collections, history, and settings stay in this browser (IndexedDB).</p></div></div>
      </footer>
    </div>
  </section>
}
