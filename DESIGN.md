# APIForge design

## Interface

The approved dashboard informed the dark palette, crimson selection states, compact navigation, collections tree, and request and response panel proportions. The left column organizes saved requests, the center owns the active request, and the right column presents response metadata, contents, performance, and assertions. At mobile widths the navigation compresses, collections open on demand, and the request and response panels stack.

The startup view includes the selected sample request and its configured assertions. Response status and data remain empty, chart values show placeholders, and assertions remain pending until an actual response is measured. GET and HEAD show that their payload is omitted.

The interface uses labeled fields, keyboard-operable tabs and native dialogs, visible focus, live request status, text for outcomes, and reduced-motion handling. CodeMirror displays syntax-highlighted JSON and scrolls within its container.

## Application behavior

The workspace validates and prepares an HTTP request before calling browser Fetch directly. The URL and query table share the same active values. A request-specific AbortController covers user cancellation and timeout during headers or body reading. Opening another request invalidates the previous execution for the current inspector. HTTP status is retained for server responses while rejected Fetch operations receive a general diagnostic if the browser supplies no specific, reliable cause.

Responses use text or a read-only code editor. Scripts and markup stay source text. JSON property assertions read a limited dot-and-index path syntax from parsed values. Missing paths differ from an existing null value. Equality compares JSON values structurally. Headers can only be checked when JavaScript can read them.

The duration chart reports up to ten completed HTTP measurements from the page session. Timing uses performance.now() and includes response-body consumption. Response body bytes are measured after Fetch decoding. The chart and CSV use those observations. Background scheduling is outside the v1.0 monitoring scope.

## Storage and interchange

Collections, settings, and optional history share one IndexedDB object store. Writes read and update state in one transaction to prevent concurrent tab writes from losing unrelated changes. History retains a maximum of 100 entries. The current response and performance chart are kept in memory. Storage failures surface a session-only notice when supported by the browser.

Portable JSON uses the apiforge-collection format with version 1. Import validates the document before writing data, assigns new internal IDs, and adds a collection. Request bodies, custom header values, likely secret query or path values, and sensitive assertion inputs are omitted by default. History keeps sanitized URLs and execution metadata, and reopening creates a clean draft. User-written names, descriptions, and values that evade pattern matching can still contain secrets.

## Known limits

Cross-origin requests depend on the destination's configured CORS policy. Browser-controlled request headers, hidden response headers, and HttpOnly cookies are unavailable through JavaScript. Downloads can still contain private response data. The workspace avoids automatic network activity and uses the supplied public endpoints only when a user sends a request.
