import {
  BookOpen, ChevronDown, ChevronRight, Clock3, CodeXml, Download, Folder, FolderOpen, FolderPlus,
  History, Layers3, MoreVertical, Play, Plus, Search, Settings, ShieldCheck, Trash2, Upload,
} from 'lucide-react'
import { useState } from 'react'
import { lessons } from '../lib/examples'
import { riskyHeader } from '../lib/storage'
import { milliseconds } from './Response'
import { Button, Empty, Menu, MethodBadge } from './ui'

export const destinations = [
  { id: 'workspace', label: 'Workspace', icon: Play },
  { id: 'collections', label: 'Collections', icon: Layers3 },
  { id: 'history', label: 'History', icon: History },
  { id: 'learning', label: 'Learning', icon: BookOpen },
  { id: 'settings', label: 'Settings', icon: Settings },
]

export function Header({ page, navigate }) {
  return <header className="topbar">
    <a className="brand" href="#workspace" aria-label="APIForge workspace">
      <span className="brand-mark"><CodeXml aria-hidden="true" /></span>
      <span>API<span>Forge</span></span>
    </a>
    <span className="brand-caption">REST API Testing &amp; Monitoring Studio</span>
    <nav className="primary-nav" aria-label="Primary">
      {destinations.map(({ id, label, icon: Icon }) => <a key={id} href={'#' + id} aria-current={page === id ? 'page' : undefined}
        onClick={event => { event.preventDefault(); navigate(id) }}>
        <Icon aria-hidden="true" /><span>{label}</span>
      </a>)}
    </nav>
    <span className="local-mode" title="Workspace data is stored in this browser"><span aria-hidden="true" />Local Mode</span>
  </header>
}

function RequestMenu({ request, collection, act }) {
  const options = [
    ['edit', 'Edit request'], ['duplicate', 'Duplicate request'], ['move', 'Move request'], ['delete-request', 'Delete request'],
  ]
  return <Menu icon={MoreVertical} label={'Actions for ' + request.name} compact>
    {options.map(([id, label]) => <button type="button" className={id === 'delete-request' ? 'danger-text' : ''}
      onClick={() => act(id, { request, collection })} key={id}>{label}</button>)}
  </Menu>
}

function CollectionMenu({ collection, act }) {
  return <Menu icon={MoreVertical} label={'Actions for ' + collection.name} compact>
    <button type="button" onClick={() => act('rename', { collection })}>Rename collection</button>
    <button type="button" onClick={() => act('export', { collection })}>Export collection</button>
    <button type="button" className="danger-text" onClick={() => act('delete-collection', { collection })}>Delete collection</button>
  </Menu>
}

const matches = (request, filter) => [request.name, request.method, request.url.split(/[?#]/)[0]].some(text => text.toLowerCase().includes(filter))

export function Sidebar({ collections, selected, act, load, newRequest, mobileOpen }) {
  const [search, setSearch] = useState('')
  const [closed, setClosed] = useState([])
  const filter = search.trim().toLowerCase()
  const visible = collections.map(collection => ({
    ...collection,
    visibleRequests: !filter || collection.name.toLowerCase().includes(filter) ? collection.requests : collection.requests.filter(request => matches(request, filter)),
  })).filter(collection => !filter || collection.visibleRequests.length || collection.name.toLowerCase().includes(filter))
  return <aside className={'sidebar ' + (mobileOpen ? 'mobile-open' : '')} id="collection-sidebar" aria-label="Saved collections">
    <Button variant="primary" className="new-request" icon={Plus} onClick={newRequest}>New Request</Button>
    <div className="sidebar-heading">
      <h2><Folder aria-hidden="true" />Collections</h2>
      <Menu icon={MoreVertical} label="Collection options" compact>
        <button type="button" onClick={() => act('create')}>New collection</button>
        <button type="button" onClick={() => act('import')}>Import collection</button>
      </Menu>
    </div>
    <label className="search-field"><Search aria-hidden="true" /><span className="sr-only">Search collections or requests</span>
      <input placeholder="Search collections or requests…" type="search" value={search} onChange={event => setSearch(event.target.value)} />
    </label>
    <div className="collection-tree">
      {visible.map(collection => {
        const open = Boolean(filter) || !closed.includes(collection.id)
        const Toggle = open ? ChevronDown : ChevronRight
        const FolderIcon = open ? FolderOpen : Folder
        return <section className="tree-collection" key={collection.id}>
          <div className="tree-collection-heading">
            <button type="button" className="collection-toggle" aria-expanded={open} aria-controls={'tree-' + collection.id}
              onClick={() => setClosed(items => items.includes(collection.id) ? items.filter(id => id !== collection.id) : [...items, collection.id])}>
              <Toggle aria-hidden="true" /><FolderIcon aria-hidden="true" /><strong>{collection.name}</strong><span>({collection.visibleRequests.length})</span>
            </button>
            <CollectionMenu collection={collection} act={act} />
          </div>
          <div id={'tree-' + collection.id} hidden={!open}>
            {collection.visibleRequests.map(request => <div key={request.id} className={'tree-request ' + (selected === request.id ? 'selected' : '')}>
              <button className="tree-request-select" type="button" aria-current={selected === request.id ? 'true' : undefined} onClick={() => load(request)}>
                <MethodBadge method={request.method} /><span>{request.name}</span>
              </button>
              <RequestMenu request={request} collection={collection} act={act} />
            </div>)}
          </div>
        </section>
      })}
      {!visible.length && <p className="sidebar-empty">{filter ? 'No matching collections or requests.' : 'Create a collection to save your requests.'}</p>}
    </div>
    <div className="sidebar-footer"><ShieldCheck aria-hidden="true" /><span>Stored in this browser</span></div>
  </aside>
}

function PageHeading({ icon: Icon, title, children, actions }) {
  return <header className="page-heading"><div><Icon aria-hidden="true" /><div><h1>{title}</h1><p>{children}</p></div></div>
    {actions && <div className="page-actions">{actions}</div>}
  </header>
}

export function CollectionsPage({ collections, act, load }) {
  const [search, setSearch] = useState('')
  const filter = search.trim().toLowerCase()
  const visible = collections.map(collection => ({
    ...collection,
    visibleRequests: !filter || collection.name.toLowerCase().includes(filter) ? collection.requests : collection.requests.filter(request => matches(request, filter)),
  })).filter(collection => !filter || collection.visibleRequests.length || collection.name.toLowerCase().includes(filter))
  return <section className="surface page-panel">
    <PageHeading icon={Layers3} title="Collections" actions={<>
      <Button icon={Upload} onClick={() => act('import')}>Import JSON</Button>
      <Button icon={FolderPlus} variant="primary" onClick={() => act('create')}>New Collection</Button>
    </>}>Organize, reopen, and share locally saved requests.</PageHeading>
    <label className="search-field page-search"><Search aria-hidden="true" /><span className="sr-only">Search saved requests</span>
      <input type="search" placeholder="Search collections or requests…" value={search} onChange={event => setSearch(event.target.value)} />
    </label>
    <div className="collection-grid">
      {visible.map(collection => <article className="library-card" key={collection.id}>
        <header><h2><Folder aria-hidden="true" />{collection.name}</h2><CollectionMenu collection={collection} act={act} /></header>
        {collection.visibleRequests.map(request => {
          const masked = request.headers.filter(riskyHeader).length
          return <div className="library-request" key={request.id}>
            <button type="button" onClick={() => load(request)}><MethodBadge method={request.method} /><span>
              <strong>{request.name}</strong>
              {masked > 0 && <small>{masked} sensitive or custom {masked === 1 ? 'header masked' : 'headers masked'}</small>}
            </span></button>
            <RequestMenu request={request} collection={collection} act={act} />
          </div>
        })}
        {!collection.visibleRequests.length && <p className="field-note">Save a request from the workspace to fill this collection.</p>}
      </article>)}
    </div>
    {!visible.length && <Empty icon={Folder} title={search ? 'No matching collections' : 'No collections yet'}>Create a collection or import an APIForge JSON file.</Empty>}
  </section>
}

const historyLabels = {
  success: 'HTTP response', 'http-error': 'HTTP error', 'network-error': 'Network or browser restriction',
  cancelled: 'Cancelled', timeout: 'Timed out',
  'redirect-blocked': 'Redirect blocked', 'body-limit': 'Response limit reached', 'body-unavailable': 'Body unavailable',
}

export function HistoryPage({ history, enabled, act, load }) {
  return <section className="surface page-panel">
    <PageHeading icon={History} title="History" actions={<Button icon={Trash2} disabled={!history.length} onClick={() => act('clear-history')}>Clear History</Button>}>
      {enabled ? 'Recent requests recorded on this device.' : 'History recording is paused in Settings.'}
    </PageHeading>
    {history.length ? <div className="history-list">
      {history.map(entry => <article className="history-row" key={entry.id}>
        <button type="button" aria-label={'Reopen ' + entry.method + ' request'} onClick={() => load(entry)} className="history-open">
          <MethodBadge method={entry.method} /><span><strong>{entry.url || 'Endpoint omitted'}</strong><time dateTime={entry.timestamp}>{new Date(entry.timestamp).toLocaleString()}</time></span>
        </button>
        <span className={'history-outcome ' + (entry.outcome === 'success' ? 'green-text' : 'error-text')}>{entry.status ? entry.status + ' · ' : ''}{historyLabels[entry.outcome]}</span>
        <span className="history-duration"><Clock3 aria-hidden="true" />{milliseconds(entry.duration)}</span>
        <Button icon={Trash2} className="icon-button" aria-label="Delete history entry" title="Delete history entry" onClick={() => act('delete-history', { entry })} />
      </article>)}
    </div> : <Empty icon={History} title="No request history">Recorded requests will appear after you send them from the workspace.</Empty>}
  </section>
}

export function LearningPage({ load }) {
  return <section className="surface page-panel">
    <PageHeading icon={BookOpen} title="Learning">Explore HTTP with examples you can load into the workspace.</PageHeading>
    <div className="lesson-grid">{lessons.map(lesson => <article className="library-card lesson" key={lesson.title}>
      <h2>{lesson.title}</h2><p>{lesson.text}</p><p><strong>Example</strong> {lesson.example}</p>
      <Button icon={Play} onClick={() => load({ ...lesson.request, id: null })}>Try Example</Button>
    </article>)}</div>
    <p className="field-note">Public testing services can change or become unavailable. JSONPlaceholder write operations demonstrate HTTP behavior without permanently changing its data.</p>
  </section>
}

export function SettingsPage({ settings, save, onExport, measurements }) {
  const [pending, setPending] = useState({})
  async function change(key, value) {
    setPending(current => ({ ...current, [key]: value }))
    try {
      await save({ [key]: value })
    } finally {
      setPending(current => {
        const { [key]: saved, ...other } = current
        return saved === value ? other : current
      })
    }
  }
  return <section className="surface page-panel">
    <PageHeading icon={Settings} title="Settings">Manage request behavior and browser storage.</PageHeading>
    <div className="settings-grid">
      <article className="library-card settings-card">
        <h2><TimerIcon aria-hidden="true" />Request preferences</h2>
        <label className="settings-field"><span><strong>Request timeout</strong><small>Includes reading the response body.</small></span>
          <select aria-label="Request timeout" value={pending.timeout ?? settings.timeout} onChange={event => change('timeout', Number(event.target.value))}>
            {[5, 10, 15, 30, 60].map(value => <option value={value} key={value}>{value} seconds</option>)}
          </select>
        </label>
        <label className="settings-field"><span><strong>Save request history</strong><small>Keep up to 100 request summaries on this device. Reopen a summary to start a new draft.</small></span>
          <input type="checkbox" checked={pending.historyEnabled ?? settings.historyEnabled} onChange={event => change('historyEnabled', event.target.checked)} />
        </label>
        <label className="settings-field"><span><strong>Keep full endpoints in new history entries</strong><small>URLs can contain private hosts, paths, or query values. Delete earlier entries to remove URLs already saved with this setting.</small></span>
          <input type="checkbox" disabled={!(pending.historyEnabled ?? settings.historyEnabled)}
            checked={pending.historyEndpointEnabled ?? settings.historyEndpointEnabled}
            onChange={event => change('historyEndpointEnabled', event.target.checked)} />
        </label>
        <div className="settings-field"><span><strong>Session performance</strong><small>Compare requests executed while this page is open.</small></span>
          <Button icon={Download} disabled={!measurements.length} onClick={() => onExport('csv')}>Export CSV</Button>
        </div>
      </article>
      <article className="library-card settings-card">
        <h2><ShieldCheck aria-hidden="true" />Privacy and browser limits</h2>
        <p>Requests go directly from your browser to the selected API. The destination controls CORS and exposed response headers.</p>
        <p>Collections, preferences, and optional history stay in this browser’s IndexedDB. Local browser storage is unsuitable for storing production credentials.</p>
        <p>Use a trusted device when testing private APIs. Response HTML is displayed as text and browser-managed credentials are omitted.</p>
        <p>Monitoring uses requests you send while APIForge is open. Closing or reloading the page ends the current performance session.</p>
      </article>
    </div>
  </section>
}

const TimerIcon = Clock3
