# DevVault UI

DevVault turns a Git diff or commit summary into Markdown release notes, an executive summary and a social post. Projects group saved drafts in My Vault.

## Run locally

Use Node.js 24 and npm 11, matching the frontend workflow. Run the following commands from the folder containing package.json.

```sh
npm ci
npm start
```

Open [the local app](http://localhost:4200) or [the standalone demo](http://localhost:4200/demo). The demo uses local templates and an in-memory store. Reloading resets it. Only paste sample or public material into the demo.

The development API URL in `src/environments/environment.development.ts` must match the scheme and port printed by your .NET launch profile. The uploaded configuration uses http://localhost:5282. The production build uses `src/environments/environment.ts`. Keep provider secrets, database credentials and AI keys on the server.

## Project layout

- `src/index.html` and `src/main.ts` render the initial loading state and choose the normal or demo bootstrap.
- `src/app/app.routes.ts` defines the lazy routes. The previous dashboard URL redirects to the workspace.
- `src/app/services`, `guards` and `interceptors` handle API calls, session state and route access. The backend must enforce authorization on each protected operation.
- `src/app/components` contains the login, OAuth callback, workspace editor, vault, sessions and shared UI. The workspace retains its internal dashboard folder name to avoid unnecessary import changes.
- `src/app/demo` handles demonstration requests locally. Its interceptor clones responses and rejects unrecognized requests.
- `checks` contains browser tests against a production build with mocked network responses.

## Verify changes

```sh
npm run check
npm audit --omit=dev
python -m pip install playwright==1.57.0
python -m playwright install chromium
python checks/smoke.py
python checks/callback.py
python checks/demo.py
python checks/sessions_smoke.py
python checks/logout_regression.py
python checks/vault_smoke.py
```

The check script runs Prettier on TypeScript, Angular unit tests and the production build. Use Python 3 for browser checks. Set CHROMIUM_PATH only when providing a custom Chromium binary. Run a full `npm audit` separately to review development tooling. Review changes to the lockfile before upgrading packages.

## Deploy

Build with `npm run build` and publish `dist/DevVaultUI/browser`. Keep `public/_redirects` for direct navigation to Angular routes and `public/_headers` for Netlify. Verify headers on the deployed site. Configure the API to accept the exact frontend origin and redirect to the correct frontend callback.

Before release, test Google and GitHub sign-in with real providers, a cold API start, refresh after reopening the page, logout across browsers, and release generation and deletion using a disposable project. Test the demo in a private window and verify that generating a draft sends no data to an AI service. Check access to the API with third-party cookies restricted. Never use real secrets in test diffs.
