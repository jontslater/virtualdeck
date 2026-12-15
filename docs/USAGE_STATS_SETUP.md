# Anonymous usage stats

VirtualDeck can send a **tiny, anonymous daily ping** so you can see whether installs stay active (daily actives + D1/D7/D30 retention). Nothing Twitch-related is included.

## What the app sends

Once per local calendar day (if opted in), the **Electron main process** POSTs JSON to `VD_USAGE_STATS_PING_URL` (default `https://virtualdeck.app/api/ping`):

| Field | Meaning |
|-------|---------|
| `installId` | Random UUID created on first run, stored in `userData/preferences.json` |
| `appVersion` | App version from `package.json` |
| `platform` | `process.platform` (e.g. `win32`) |
| `firstRunDay` | Local calendar day the install id was created (`YYYY-MM-DD`) |
| `proLicense` | `true` if a Pro license is currently active |

No Twitch names, tokens, deck content, hardware ids, or IP logging on our side.

Users can turn this off in **Preferences → Privacy** (“Share anonymous usage stats”). Opt-out stops pings immediately.

## Server setup (virtualdeck.app on Vercel)

Handlers live in `feedback-ingest/` next to the existing feedback ingest:

1. In the Vercel project for `virtualdeck.app`, open **Storage → Create → Upstash Redis** (Marketplace). Connect it so `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set.
2. Add env vars (see table below) and redeploy `feedback-ingest/`.
3. Confirm `POST https://virtualdeck.app/api/ping` with a test body returns `200`.
4. Read aggregates: `GET https://virtualdeck.app/api/stats` with header `Authorization: Bearer <USAGE_STATS_PASSWORD>`.

See **`feedback-ingest/README.md`** for the full deploy checklist and request schemas.

## Release builds

`prepare-build.js` writes `lib/usage-stats/packaged-endpoint.json`. Override with `VD_USAGE_STATS_PING_URL` in CI or `.env` before `prepare-build`.
