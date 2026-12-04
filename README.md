# APIForge

APIForge is a local-first REST API testing and monitoring studio. Build requests and send them directly from your browser, then inspect the response, evaluate assertions, and compare recent request timings.

## Run locally

Use Node.js 22.12 or later and npm.

~~~bash
npm ci
npm run dev
~~~

Open the local URL printed by Vite. The Workspace opens on a JSONPlaceholder example. Select **Send Request** to execute it, or start with **New Request**.

## Workspace

- Send GET, POST, PUT, PATCH, DELETE, HEAD, and OPTIONS requests with editable query parameters, headers, and JSON, text, or URL-encoded payloads. Duplicate query parameters are preserved.
- Inspect HTTP status, elapsed time, body size, readable headers, and JSON or text bodies. HTML is shown as source text. Binary responses show a notice and measured body size.
- Check status, JSON property existence or equality, an exposed header substring, and duration thresholds. JSON paths support dot properties and array indexes such as items[0].id.
- Compare the last ten completed HTTP responses during the current page session. The chart includes HTTP error responses. Network failures, timeouts, and cancellations appear in optional history.
- Save, move, duplicate, search, and export requests in collections. Import version 1 APIForge collection JSON. Export response JSON or text and download recent performance as CSV.
- Work through ten lessons and open hands-on examples. JSONPlaceholder writes demonstrate the operation without permanently changing the example data. Public endpoints can change or become unavailable.

## Browser behavior and privacy

Fetch sends requests to the entered HTTP or HTTPS destination and stops at redirects. If Fetch exposes only an opaque redirect, APIForge can report the stop while the destination stays hidden. Remote HTTP requests with a path, query, header, or body require confirmation because HTTP traffic can be intercepted or modified. Loopback development endpoints retain the normal send flow. Browser CORS, mixed-content, and header restrictions still apply. APIForge omits ambient browser credentials.

IndexedDB stores collections, settings, and up to 100 history entries per browser origin. History records method, timestamp, status, duration, and outcome by default. Full endpoints are optional in Settings. Reopening a summary with an omitted endpoint starts a draft with a blank URL. Legacy history upgrades to summaries and preserves saved collections. Local collection saves still use heuristic redaction, so review saved values and use a trusted device.

Share previews show the origin by default. The path and query values require opt-in. Collection JSON previews use generic names, methods, and body formats by default. To preserve the full saved collection in a download, opt in to including saved values and inspect the preview before publishing. Response and performance downloads also show previews.

Response time is measured through body reading. APIForge streams at most 2 MiB of decoded response body into its buffer. When the limit is exceeded, the inspector reports a lower bound for the bytes it observed, omits the body, and skips body assertions and downloads. Monitoring remains manual while the page is open.

## Stack and verification

React, Vite, JavaScript, Tailwind CSS, CodeMirror 6, Fetch, IndexedDB, and a lightweight SVG chart. Vitest and Playwright cover request logic and browser workflows.

See [design notes](DESIGN.md), [test instructions and results](TESTING.md), and [Vercel setup](DEPLOYMENT.md).

## Screenshots

[Approved dashboard reference](docs/screenshots/approved-reference.png) · [Desktop workspace](docs/screenshots/desktop.png) · [Mobile workspace](docs/screenshots/mobile.png)

The implementation screenshots use a controlled HTTP endpoint exercised through the browser.
