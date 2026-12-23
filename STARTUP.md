# DevVault • Phase 1 startup experiment

## Apply and verify locally

Built against frontend main 7dd8ab6. From a clean DevVaultUI checkout use a feature branch. If you have other work, save it first. Compare any newer edits before replacing files.

```powershell
git status --short
git switch main
git pull --ff-only origin main
git switch -c feat/proxied-api-startup
Expand-Archive -LiteralPath "$HOME\Downloads\DevVault-Proxied-Startup.zip" -DestinationPath . -Force
git status --short
npm ci
npm run check
python -m pip install playwright==1.57.0
python -m playwright install chromium
python checks/proxied_startup.py
python checks/startup.py
```

The archive contains seven files at their repository paths. The CI addition is the final line of .github/workflows/frontend.yml. No new npm packages, provider URLs, secrets, backend, or dashboard settings are needed. The browser tests mock network responses. Running ng serve uses the existing development API and skips the Netlify probe.

## Request sequence

1. Production builds on *.netlify.app request GET /api/health on the frontend origin. The exact rewrite in public/_redirects must precede the catch-all. It targets the existing Render health endpoint. Custom frontend domains skip this experiment until explicitly supported.
2. The check sends no credentials, disables browser caching, and requires HTTP 200, text/plain and Healthy. A healthy response demonstrates API liveness only. It does not test Neon, CORS, cookies or OAuth.
3. Network errors, timeouts and 408/500/502/503/504 can retry after 5, 15 and 40 seconds. Four attempts maximum, 28 seconds per request and a 90-second total budget including delays. The probe stops on a 429, a challenge, a Retry-After error, an unexpected response or offline state. Try again reloads /login. An unavailable proxy can block normal startup even if the API works directly.
4. Once healthy, Angular restores the session directly on Render. Its existing 65-second boot timeout and 90-second provider lookup are separate budgets. Worst-case combined wait can approach 245 seconds. Typical healthy startup adds one GET. The demo link stays available throughout. Demo routes and /auth/callback bypass the probe. No OAuth exchange or refresh POST is automatically replayed by the probe.
5. All other routes remain unchanged. Keep the absolute API URL, auth interceptor, origin checks, cookies, and OAuth registration settings. No broad /api/* proxy is used.

## Deployment test

1. Open a pull request. Check the Netlify preview build and inspect the published _redirects file if the health route returns the SPA HTML. Do not add a second catch-all.
2. Let the Render service idle for at least 15 minutes without API traffic. Confirm spin-down in Render events if available. Keep the direct API, Neon SQL editor and other clients closed. In a fresh tab open DevTools > Network > All, enable Keep log, then navigate to the preview /login. Filter on api/ to see the health request and auth calls. Do not open the health URL first.
3. Expect the first API request on the preview host at /api/health. A successful response is 200 text/plain Healthy. Compare against Render startup logs at the same UTC time. An HTML page or a 429 is a failure even if the UI loads. A 502/504 may recover within the retry budget. Check that the demo opens immediately while waiting.
4. After success, the refresh preflight and provider calls target Render directly. A preview origin differs from the production origin. CORS or the server's exact Origin guard may reject the preview. Do not loosen authentication protections. Evaluate only the health route there. Use an approved staging origin or controlled production rollout for full login testing.
5. At the registered origin repeat from idle. Check GitHub and Google in separate sessions, callback, reload, sign-out, remote revocation, and demo. Compare warm and cold timings. For failure record method, path, status, Content-Type, UTC time and CF-Ray if present. Omit codes, cookies, tokens and unredacted network exports.
6. If the probe fails persistently, or succeeds but direct auth still gets challenged, stop the rollout. Share the request evidence with Render support. Roll back by restoring the previous Netlify deploy and reverting the feature commit in Git. No database change is involved.

## Commit after review

```powershell
git add .github/workflows/frontend.yml STARTUP.md checks/proxied_startup.py public/_redirects src/app/startup-probe.ts src/app/startup.ts src/main.ts
git diff --cached --check
git diff --cached --stat
git commit -m "feat: check API health through Netlify before session startup"
git push -u origin feat/proxied-api-startup
```
