# DevVault sign-in recovery

## Apply the update

This archive contains the changed Angular files and one new browser check. Keep the project root and existing files. Extract into a temporary folder and review changes against your branch, including the hidden .github directory. Copy the files to the same relative paths. If your workflow has changed, append the new startup.py step to your current workflow instead of replacing it. No new npm dependency or server configuration is required.

Run in PowerShell from DevVaultUI with Node 24 and Python installed.

```powershell
npm ci
npm run check
python -m pip install playwright==1.57.0
python -m playwright install chromium
python checks/startup.py
```

## Behaviour

- At startup, the existing single session refresh can take up to 65 seconds. A signed-in user can resume without another sign-in. Ordinary token refreshes keep the 20-second limit. The demo and callback keep separate startup paths.
- After four seconds the splash explains the wait. The demo link is available before the API responds. Opening the demo still requires access to the frontend assets.
- Signed-out users load the provider list. Each GET has a 15-second timeout. Network errors and HTTP 408, 500, 502, 503 and 504 can trigger up to three retries after 5, 15 and 45 seconds. The whole provider phase is capped at 90 seconds. In the worst case both phases together take about 155 seconds, excluding asset loading. No artificial wait is added to successful responses.
- A readable 429 stops automatic retries. The manual button follows a readable Retry-After header or waits 30 seconds. A browser can hide a cross-origin challenge as status 0. In that case only the bounded network retries apply. The frontend cannot clear an upstream challenge.
- The recovery card replaces speculative OAuth buttons. Try again starts a new provider lookup. It does not replay a refresh or OAuth exchange. If a previous session could not be restored during the outage, a full reload after recovery triggers a new startup check.

## Production verification

1. Use a Netlify production deployment with the registered OAuth origin. After an idle period, open the frontend first, without opening the API directly. Check the splash, demo entry and provider recovery on a phone and desktop.
2. Check both GitHub and Google sign-in, callback, reload, sign-out and the independent demo. The automated browser tests mock API responses and do not authorize real accounts.
3. If failures recur, use Chrome Network with Preserve log enabled. Record UTC time, request path and method, status, Content-Type, cf-mitigated, cf-ray and Retry-After when available. Compare with the Render service events and request logs. Omit cookies, tokens, authorization headers, OAuth codes and unredacted HAR files.

## Render support draft

The API at https://devvault-api-i9p3.onrender.com serves https://thedevvault.netlify.app. Independent checks on December 23, 2026 returned HTTP 429 with HTML and cf-mitigated set to challenge. OPTIONS /api/auth/refresh at 12:30:08 UTC had Ray ID a6e760362a9dffa6-BOM. GET /api/auth/providers at 12:30:12 UTC had Ray ID a6e7604f5d0fffa6-BOM. The service logs show startup at 12:33:08 UTC. Both checks succeeded at 12:36 UTC and 12:45 UTC. A user also saw a 429 and missing CORS headers around the same time. Can you confirm what prompted the challenges and whether they prevented requests from reaching the sleeping service? What supported configuration do you recommend for browser API traffic?
