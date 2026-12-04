import {
  ArrowDown, ArrowUp, ChartNoAxesColumnIncreasing, Check, CircleAlert, Clock, Copy, Database,
  Download, FlaskConical, Layers3, Maximize, Plus, Timer, X,
} from 'lucide-react'
import { useState } from 'react'
import { assertionLabel, getPerformance } from '../lib/request'
import { Editor } from './Editor'
import { Button, Dialog, Empty, IconButton, Menu, Tabs } from './ui'

const outcomeLabels = {
  success: 'HTTP response', 'http-error': 'HTTP error', timeout: 'Timed out',
  cancelled: 'Cancelled', 'network-error': 'Network or browser restriction',
  'redirect-blocked': 'Redirect blocked', 'body-limit': 'Response limit reached', 'body-unavailable': 'Body unavailable',
}
export const milliseconds = duration => Math.round(duration) + ' ms'
const bodySize = bytes => bytes < 1024 ? bytes + ' B' : (bytes / 1024).toFixed(1) + ' KB'
export function responseText(result) {
  if (result.kind !== 'json' || result.text.length > 64 * 1024) return result.text
  let depth = 0
  for (const [token] of result.text.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]]/gs)) {
    if (token === '[' || token === '{') depth += 1
    if (token === ']' || token === '}') depth -= 1
    if (depth > 32) return result.text
  }
  return JSON.stringify(result.json, null, 2)
}
const displayable = result => result && ['json', 'invalid-json', 'text'].includes(result.kind)

function ResultRows({ rules, results }) {
  const items = results ?? rules.map(rule => ({ id: rule.id, label: assertionLabel(rule) }))
  if (!items.length) return <Empty title="No assertions to display">Add assertions in the request’s Tests tab.</Empty>
  return <ul className="assertion-list">
    {items.map(item => {
      const Icon = item.passed === undefined ? Clock : item.passed ? Check : X
      const status = item.skipped ? 'Skipped' : item.passed === undefined ? 'Pending' : item.passed ? 'Passed' : 'Failed'
      return <li key={item.id} className={'assertion-row ' + (item.passed === undefined ? '' : item.passed ? 'pass' : 'fail')} title={item.detail}>
        <span className="result-icon"><Icon aria-hidden="true" /></span>
        <div><strong>{item.label}</strong>{item.detail && <small>{item.detail}</small>}</div>
        <span className="result-badge">{status}</span>
      </li>
    })}
  </ul>
}

function ResponseBody({ result, busy, copy, expanded = false }) {
  if (busy) return <Empty icon={Timer} title="Sending request" className="response-empty">Waiting for the response and its body.</Empty>
  if (!result) return <Empty icon={Database} title="No response yet" className="response-empty">Send a request to inspect its body and response details.</Empty>
  if (result.message) return <Empty icon={CircleAlert} title={outcomeLabels[result.outcome]} className="response-empty">{result.message}</Empty>
  if (result.kind === 'empty') return <Empty icon={Database} title="Empty response" className="response-empty">The server returned no response body.</Empty>
  if (result.kind === 'binary') return <Empty icon={Database} title="Binary response" className="response-empty">The body size is available. The inspector displays JSON and text formats.</Empty>
  return <div className={'response-editor ' + (expanded ? 'expanded' : '')}>
    {result.kind === 'invalid-json' && <p className="invalid-json-note"><CircleAlert aria-hidden="true" />The server labeled this body as JSON. The original text is shown.</p>}
    <div className="response-editor-main">
      <IconButton icon={Copy} label="Copy visible response body" onClick={() => copy(responseText(result), 'Response copied.')} />
      <Editor label="Response body" readOnly value={responseText(result)} mode={result.kind === 'json' ? 'json' : 'text'} />
    </div>
  </div>
}

function PerformanceChart({ rows }) {
  const visible = rows.slice(-10)
  const stats = getPerformance(visible)
  const size = { left: 57, right: 381, top: 12, bottom: 112 }
  const max = stats ? Math.max(3, stats.max) : 600
  const power = 10 ** Math.floor(Math.log10(max / 3))
  const step = [1, 2, 2.5, 5, 10].map(factor => factor * power).find(value => value * 3 >= max)
  const scale = step * 3
  const x = index => size.left + (size.right - size.left) * index / 9
  const y = duration => size.bottom - (size.bottom - size.top) * duration / scale
  const points = visible.map((row, index) => [x(index), y(row.duration)])
  const line = points.map(([pointX, pointY]) => pointX + ',' + pointY).join(' ')
  const area = points.length > 1 ? size.left + ',' + size.bottom + ' ' + line + ' ' + points.at(-1)[0] + ',' + size.bottom : ''
  return <section className="chart-card" aria-labelledby="chart-title">
    <h2 className="section-title" id="chart-title"><Layers3 aria-hidden="true" />Response Time <span>(Last 10 Requests)</span></h2>
    <div className="chart-layout">
      <div className="chart-plot">
        <svg viewBox="0 0 395 138" role="img" aria-label={stats ? 'Recent client-observed response durations in milliseconds' : 'Empty response-time chart'}>
          <defs><linearGradient id="chart-fill" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#f32f4c" stopOpacity=".36" /><stop offset="1" stopColor="#f32f4c" stopOpacity=".025" /></linearGradient></defs>
          {[0, 1, 2, 3].map(index => <g key={index}>
            <line x1={size.left} x2={size.right} y1={y(index * step)} y2={y(index * step)} className="gridline" />
            <text x={size.left - 9} y={y(index * step) + 4} textAnchor="end">{index * step} ms</text>
          </g>)}
          {Array.from({ length: 10 }, (_, index) => <g key={index}>
            <line x1={x(index)} x2={x(index)} y1={size.top} y2={size.bottom} className="gridline" />
            <text x={x(index)} y="132" textAnchor="middle">{visible[index] ? '#' + visible[index].sequence : '·'}</text>
          </g>)}
          <path d={'M' + size.left + ',' + size.top + ' V' + size.bottom + ' H' + size.right} className="chart-axis" />
          {area && <polygon points={area} fill="url(#chart-fill)" />}
          {points.length > 1 && <polyline points={line} className="chart-line" />}
          {points.map(([cx, cy], index) => <circle key={visible[index].sequence} cx={cx} cy={cy} r={index === points.length - 1 ? 4.7 : 3.5}
            className={visible[index].outcome !== 'success' ? 'chart-dot chart-error' : 'chart-dot'}>
            <title>{'Request #' + visible[index].sequence + ' · ' + milliseconds(visible[index].duration) + ' · ' + outcomeLabels[visible[index].outcome]}</title>
          </circle>)}
        </svg>
        {!stats && <p className="chart-empty-label">Waiting for measurements</p>}
        {stats && <ol className="sr-only">{visible.map(row => <li key={row.sequence}>Request {row.sequence}, {milliseconds(row.duration)}, {outcomeLabels[row.outcome]}</li>)}</ol>}
      </div>
      <dl className="chart-stats">
        {[[ChartNoAxesColumnIncreasing, 'Avg', 'average'], [ArrowDown, 'Min', 'min'], [ArrowUp, 'Max', 'max']].map(([Icon, label, key]) =>
          <div key={key} className={'stat-' + key}><dt><Icon aria-hidden="true" />{label}</dt><dd>{stats ? milliseconds(stats[key]) : '—'}</dd></div>)}
      </dl>
    </div>
  </section>
}

export function Response({ result, busy, rules, measurements, onAddAssertion, onExport, copy }) {
  const [tab, setTab] = useState('body')
  const [expanded, setExpanded] = useState(false)
  const results = busy ? null : result?.results
  const skipped = results?.filter(item => item.skipped).length ?? 0
  const succeeded = result?.outcome === 'success'
  const tabs = [
    { id: 'body', label: 'Body' },
    { id: 'headers', label: 'Headers (' + (busy ? 0 : result?.headers?.length ?? 0) + ')' },
    { id: 'cookies', label: 'Cookies' },
    { id: 'tests', label: 'Test Results (' + (results?.length ?? 0) + ')' },
  ]
  return <aside className="response-column" aria-label="Response inspector">
    <section className="surface response-panel" aria-labelledby="response-title">
      <div className="response-heading">
        <h2 id="response-title"><Database aria-hidden="true" />Response</h2>
        <div className="response-tools">
          <IconButton icon={Copy} label="Copy response" disabled={busy || !displayable(result)} onClick={() => copy(responseText(result), 'Response copied.')} />
          <Menu icon={Download} label="Download data" compact>
            <button type="button" disabled={busy || result?.kind !== 'json'} onClick={() => onExport('json')}>Download response JSON</button>
            <button type="button" disabled={busy || !displayable(result)} onClick={() => onExport('text')}>Download response text</button>
            <button type="button" disabled={!measurements.length} onClick={() => onExport('csv')}>Download performance CSV</button>
          </Menu>
          <IconButton icon={Maximize} label="Expand response" disabled={busy || !result} onClick={() => setExpanded(true)} />
        </div>
      </div>
      <div className="response-metadata" aria-live="polite" aria-atomic="true">
        <span className={'status-pill ' + (busy || !result ? 'idle' : succeeded ? 'success' : 'failure')}>
          {busy ? <Timer aria-hidden="true" /> : succeeded ? <Check aria-hidden="true" /> : result ? <CircleAlert aria-hidden="true" /> : <span className="idle-dot" />}
          {busy ? 'Sending…' : result?.status !== undefined ? [result.status, result.statusText].filter(Boolean).join(' ') : result ? outcomeLabels[result.outcome] : 'Ready'}
        </span>
        <span className="meta-item time" title="Client-observed elapsed time including response body reading"><Timer aria-hidden="true" />
          {busy || !result ? '— ms' : milliseconds(result.duration)}</span>
        <span className="meta-item" title={result?.observedBytes === undefined ? 'Decoded response body size measured in bytes' : 'Decoded bytes observed before stopping. Total size is unknown.'}>
          <Layers3 aria-hidden="true" />
          {busy ? '— B' : result?.observedBytes !== undefined ? '≥ ' + bodySize(result.observedBytes) : result?.size === undefined ? '— B' : bodySize(result.size)}</span>
      </div>
      <Tabs items={tabs} value={tab} onChange={setTab} label="Response details" prefix="response" />
      <div className="response-content" role="tabpanel" id="response-panel" aria-labelledby={'response-' + tab} tabIndex={0}>
        {tab === 'body' && <ResponseBody result={result} busy={busy} copy={copy} />}
        {tab === 'headers' && (!busy && result?.headers?.length ? <dl className="header-results">
          {result.headers.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
        </dl> : <Empty icon={Layers3} title="No accessible headers">Only response headers exposed to browser JavaScript appear here.</Empty>)}
        {tab === 'cookies' && <Empty icon={InfoIcon} title="Browser-managed cookies">The browser keeps Set-Cookie headers and HttpOnly cookies out of this inspector. APIForge omits ambient browser credentials when sending requests.</Empty>}
        {tab === 'tests' && <ResultRows rules={rules} results={results} />}
      </div>
      <PerformanceChart rows={measurements} />
    </section>
    <section className="surface assertion-panel" aria-labelledby="assertion-title">
      <header><h2 id="assertion-title" className="section-title"><FlaskConical aria-hidden="true" />Assertions
        <span className={results?.length && results.every(item => item.passed) ? 'green-text' : ''}>{results ? '(' + results.filter(item => item.passed).length + ' / ' + results.length + ' Passed' + (skipped ? ' · ' + skipped + ' skipped' : '') + ')' : '(' + rules.length + ' configured)'}</span>
      </h2><Button icon={Plus} onClick={onAddAssertion}>Add Assertion</Button></header>
      <ResultRows rules={rules} results={results} />
    </section>
    {expanded && <Dialog title="Response body" onClose={() => setExpanded(false)} wide><ResponseBody result={result} busy={busy} copy={copy} expanded /></Dialog>}
  </aside>
}

const InfoIcon = CircleAlert
