# Deploy APIForge on Vercel

Use Node.js 22.12 or later and work from the project root.

~~~bash
npm ci
npm run build
npm run preview
~~~

The generated site is in dist. The preview serves those files locally. Check Workspace, Collections, History, Learning, and Settings by opening their links and refreshing. Page navigation uses URL hashes, so it works with a static host.

When you choose to publish, import the GitHub repository into Vercel. Select the Vite framework preset and keep the repository root as the project root. The committed Vercel configuration uses npm ci, npm run build, and dist. The app requires zero environment variables and zero server functions.

The production configuration applies a Content Security Policy that uses same-origin scripts, blocks framing, and permits HTTP and HTTPS connections because destinations are user-selected. Inline styles support CodeMirror. The headers also set nosniff, suppress referrers, and disable camera, microphone, and geolocation access. Vite's production preview reads the same header definitions for local checks.

After publishing, inspect the actual document response headers and send a public example from the deployed Workspace. Each origin has its own IndexedDB data. HTTP destinations can still be blocked by mixed-content rules, and each API controls its CORS policy. APIForge stops redirects and requires confirmation before sending request data to remote HTTP destinations the browser allows.

GitHub reads the three templates in .github/ISSUE_TEMPLATE once the files are present on the repository's default branch. Keep Issues enabled in the repository settings to expose the template picker.

See [Vercel's Vite deployment documentation](https://vercel.com/docs/frameworks/frontend/vite).
