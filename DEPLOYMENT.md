# Deploy APIForge on Vercel

Use Node.js 22.12 or later and work from the project root.

~~~bash
npm ci
npm run build
npm run preview
~~~

The generated site is in dist. The preview serves those files locally. Check Workspace, Collections, History, Learning, and Settings by opening their links and refreshing. Page navigation uses URL hashes, so it works with a static host.

When you choose to publish, import the GitHub repository into Vercel. Select the Vite framework preset and keep the repository root as the project root. The committed Vercel configuration uses npm ci, npm run build, and dist. The app requires zero environment variables and zero server functions.

After publishing, open the deployed HTTPS origin, send a public example from the Workspace, and verify that the expected status and response data appear. Each origin has its own IndexedDB data. HTTP destinations may be blocked from an HTTPS page, and each API controls its CORS policy.

GitHub reads the three templates in .github/ISSUE_TEMPLATE once the files are present on the repository's default branch. Keep Issues enabled in the repository settings to expose the template picker.

See [Vercel's Vite deployment documentation](https://vercel.com/docs/frameworks/frontend/vite).
