# Testing APIForge

## Commands

~~~bash
npm ci
npm test
npm run build
node node_modules/@playwright/test/cli.js install chromium
npm run test:e2e
~~~

Playwright serves the built files on local port 4180. To use an installed Microsoft Edge browser, set APIFORGE_BROWSER_CHANNEL to msedge before running the browser suite. Set APIFORGE_LIVE to 1 to include the separate public JSONPlaceholder browser test. That test depends on internet access and the endpoint's CORS behavior.

## Coverage

- Vitest exercises URL schemes, query encoding and duplicates, header validation, JSON validation, request body modes, method handling, HTTP and Fetch failures, timeouts, cancellation, response parsing, assertions, performance calculations, IndexedDB, history, validated imports, and sensitive-data handling.
- Playwright sends real browser requests to a separately bound local API fixture. It verifies the production workspace, response state, browser-exposed headers, JSON editor, assertions, exports, persistence, learning, keyboard interaction, and responsive behavior. The API fixture is test infrastructure and is excluded from the production output.
- The responsive suite covers 1920 × 1080, 1600 × 900, 1366 × 768, 390 × 844, and 320 × 700. Set APIFORGE_SCREENSHOTS to 1 to regenerate the desktop and mobile screenshots.
- The public test sends an unmocked GET to JSONPlaceholder from the browser. Report its outcome separately from controlled tests.
- Security regressions cover redirect stops across two fixture origins, explicit confirmation before Fetch for remote HTTP, streamed response limits with absent or misleading Content-Length, cancellation and timeout, history minimization and migration from IndexedDB version 1, export and clipboard previews, cancelled downloads, and version 1 collection imports. Edge checks the configured production headers, CodeMirror styling, and cross-origin requests through local production preview.

## Results

Verified on December 4, 2026 with Node.js 24.21.0 and Microsoft Edge 158.

| Check | Result |
| --- | --- |
| Dependencies | The security regression run used the existing lockfile and installed dependencies. |
| Vitest | 36 passed, 0 failed. |
| Playwright with controlled fixtures | 17 passed, 0 failed, including all five responsive sizes and production-header verification. |
| Playwright with the public API | The unmocked JSONPlaceholder sample returned HTTP 200 and the expected user record. |
| Production build | npm run build succeeded and the production preview served the assets and hash navigation used by Playwright. |

The existing [desktop screenshot](docs/screenshots/desktop.png) and [mobile screenshot](docs/screenshots/mobile.png) use controlled browser requests. The security regression run preserved both screenshots and the approved reference.
