# APIForge design

## Interface

The approved dashboard informed the dark palette, crimson selection states, compact navigation, collections tree, and request and response panel proportions. The left column organizes saved requests, the center owns the active request, and the right column presents response metadata, contents, performance, and assertions. At mobile widths the navigation compresses, collections open on demand, and the request and response panels stack.

The startup view includes the selected sample request and its configured assertions. Response status and data remain empty, chart values show placeholders, and assertions remain pending until an actual response is measured. GET and HEAD show that their payload is omitted.

The interface uses labeled fields, keyboard-operable tabs and native dialogs, visible focus, live request status, text for outcomes, and reduced-motion handling. CodeMirror displays syntax-highlighted JSON and scrolls within its container.

## Application behavior

The workspace validates and prepares an HTTP request before calling browser Fetch directly. The URL and query table share the same active values. A request-specific AbortController covers user cancellation and timeout during headers or body reading. Opening another request invalidates the previous execution for the current inspector. HTTP status is retained for server responses while rejected Fetch operations receive a general diagnostic if the browser supplies no specific, reliable cause.

Requests use manual redirect handling. Fetch can signal an opaque redirect, which APIForge reports without needing a destination or replaying the request. A remote HTTP request with a path, query, header, or body opens a confirmation tied to that prepared request. Loopback URLs stay available for local development.

Responses use text or a read-only code editor. Scripts and markup stay source text. The browser stream enforces a 2 MiB limit on decoded body bytes without trusting Content-Length. When a chunk takes the observed size over the limit, APIForge cancels the stream, reports a lower bound, and discards the incomplete body. Body assertions are skipped and body downloads are unavailable. Status, exposed headers, duration, and performance measurements remain available when the browser exposes the HTTP response. JSON property assertions read a limited dot-and-index path syntax, distinguishing a missing path from an existing null value.

The duration chart reports up to ten completed HTTP measurements from the page session. Timing uses performance.now() and includes response-body consumption. Response body bytes are measured after Fetch decoding. The chart and CSV use those observations. Background scheduling is outside the v1.0 monitoring scope.

## Storage and interchange

Collections, settings, and optional history share one IndexedDB object store. History retains up to 100 summaries. An IndexedDB upgrade projects legacy history into summary fields and preserves collections, other settings, and non-URL history metadata. New entries store full endpoints only while the explicit setting is enabled. Turning it off affects future recording. Delete earlier history entries to remove their saved endpoints. Reopening URL-free history restores the method into a blank draft. The current response and performance chart are kept in memory.

Portable JSON uses the apiforge-collection format with version 1. Import validates before writing, assigns new IDs, and creates a collection. Default exports retain only method and body format under generic names. The full saved document requires an explicit opt-in and exact preview. Shared links default to the endpoint's origin, which can itself identify a private host. Paths and query values can be added in the preview before copying. Generated code snippets use the origin and method. Normal local collection saves preserve editable configuration using heuristic redaction. Free-text fields and URLs that evade detection can contain private data.

## Known limits

Cross-origin requests depend on the destination's configured CORS policy. Browser-controlled request headers, hidden response headers, and HttpOnly cookies are unavailable through JavaScript. Downloads can still contain private response data. The workspace avoids automatic network activity and uses the supplied public endpoints only when a user sends a request.

The approved reference image retains its embedded C2PA provenance. A local inspection found generator and asset metadata and no identified personal email, local machine path, or credential pattern. The provenance signature was outside the inspection.
