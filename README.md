# bug-replay

See what a visitor did before your site threw an error, replay it, and get a Playwright test.
For small sites and solo developers.

- Dashboard: https://bug-replay-api.dhruuv.workers.dev (choose "Try the demo without an account")
- Demo shop: open it from the dashboard's **Open demo shop** link, so its errors show in your demo

## Use it on your site
1. Sign in with GitHub on the dashboard and open **Projects**.
2. Add a name and your site's exact address (`https` and `www` must match).
3. Paste the script tag into your page's `<head>`, before your other scripts:

       <script src="https://bug-replay-api.dhruuv.workers.dev/recorder.js"
         data-key="pk_your_key"
         data-api="https://bug-replay-api.dhruuv.workers.dev"></script>

4. Deploy your site. When it throws an uncaught error, click **Refresh** in your dashboard.

- Add `data-mask` to text that shows personal data, and `data-block` to hide an element.
- If your site sets a Content-Security-Policy, allow the API address in `script-src` and `connect-src`.
- Opening an HTML file from disk won't work. To try locally, serve it (`npx serve -l 8080`) and add `http://localhost:8080`.
- Each account gets 3 projects. All users share one free 1 GB database, so this suits small trials.

## How it works
    site + recorder.js  --(only on error, gzipped)-->  Hono on Cloudflare Workers  -->  Neon Postgres
                                                        serves the React dashboard

- A rolling rrweb buffer keeps roughly the last 30–60 seconds. Nothing is sent without an error.
- Typed input is masked in the browser.
- Errors are grouped by name, message and top stack frame.
- A separate step log with stable locators becomes the Playwright test.

## Run locally
1. `npm install`
2. In Neon's SQL editor run `apps/api/schema.sql`, then `apps/api/migrate-7.sql`.
3. Create `apps/api/.dev.vars`:

       DATABASE_URL=...
       SESSION_SECRET=any-long-random-string
       GITHUB_CLIENT_ID=...
       GITHUB_CLIENT_SECRET=...

4. In three terminals: `npm run dev:api`, `npm run dev:shop`, `npm run dev:dashboard`.
5. Open http://localhost:5174. The GitHub OAuth callback is `http://localhost:8787/auth/callback`.

## Deploy (free tiers)
1. `npx wrangler login`
2. `npm run deploy:api` and note the URL.
3. Create a second GitHub OAuth app with callback `https://YOUR-API/auth/callback`.
4. In `apps/api`, run `npx wrangler secret put NAME` for `DATABASE_URL`, `SESSION_SECRET` (a new one),
   `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `DASHBOARD_URL` (the API URL) and `SHOP_URL`
   (the shop URL; set it after step 6).
5. Create `apps/shop/.env.production.local`:

       VITE_API_URL=https://YOUR-API
       VITE_PROJECT_KEY=pk_demo_local

6. `npm run deploy:shop`, then allow its address in Neon:

       update projects set origins = origins || '{https://YOUR-SHOP}'::text[] where key = 'pk_demo_local';

## Limits
- Replay is rebuilt from DOM changes: no canvas or cross-origin frames. Recorded images load from their original addresses.
- Tests don't restore logins, server data or timing. Masked values become `REPLACE_ME`.
- A full page reload clears the buffer.
- Page text is recorded unless marked `data-mask`. Text rules catch emails, long numbers and typed values, not every secret.
- Project keys are public. Origin checks can be faked outside a browser; rate limits and caps bound the damage.
- Demo errors are kept 1 day, others 14. At most 20 per error, 500 per project and 1,500 in total.
