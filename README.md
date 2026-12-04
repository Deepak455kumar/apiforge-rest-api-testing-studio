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

Fetch sends requests to the entered HTTP or HTTPS destination. The API controls whether cross-origin requests and response headers are available. The browser also controls certain request headers, filters Set-Cookie, and may block insecure HTTP from an HTTPS page. APIForge omits ambient browser credentials. A Fetch rejection may reflect CORS, connectivity, TLS, or browser restrictions.

IndexedDB stores collections, settings, and up to 100 history metadata entries per browser origin. Credentials, request bodies, and likely sensitive values are omitted from history. Saving, importing, duplicating, or exporting data with a body or potentially sensitive fields requires opting in to retain those values. Secret detection uses heuristics. Browser storage is unsuitable as a credential vault. Use a trusted device for private APIs.

Response time is client-observed elapsed time through body reading. Body size counts decoded bytes available to JavaScript. Monitoring is manual while the page is open. Refreshing ends the current measurement session.

## Stack and verification

React, Vite, JavaScript, Tailwind CSS, CodeMirror 6, Fetch, IndexedDB, and a lightweight SVG chart. Vitest and Playwright cover request logic and browser workflows.

See [design notes](DESIGN.md), [test instructions and results](TESTING.md), and [Vercel setup](DEPLOYMENT.md).

## Screenshots

[Approved dashboard reference](docs/screenshots/approved-reference.png) · [Desktop workspace](docs/screenshots/desktop.png) · [Mobile workspace](docs/screenshots/mobile.png)

The implementation screenshots use a controlled HTTP endpoint exercised through the browser.
