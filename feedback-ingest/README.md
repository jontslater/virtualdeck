# VirtualDeck feedback + usage-stats ingest (server)

Public HTTPS handlers for the desktop app. Secrets stay on the server only.

| Route | Purpose |
|-------|---------|
| `POST /api/feedback` | In-app feedback → email (Resend) |
| `POST /api/ping` | Anonymous daily usage ping → Upstash Redis |
| `GET /api/stats` | Password-protected aggregates (DAU, new installs, retention) |

Default production host: `https://virtualdeck.app`.

---

## Deploy on Vercel (virtualdeck.app)

Exact steps for the existing Vercel project:

1. **Root directory** — point the Vercel project at this `feedback-ingest` folder (or copy `api/` + `lib/` into the site repo that already serves `virtualdeck.app`).
2. **Upstash Redis (free Marketplace option)**  
   - Vercel dashboard → project → **Storage** → **Create** → **Upstash Redis**  
   - Connect to the project / Production environment so these are injected automatically:  
     `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
3. **Environment variables** (Project → Settings → Environment Variables):

| Variable | Required | Used by | Description |
|----------|----------|---------|-------------|
| `FEEDBACK_TO_EMAIL` | Yes (feedback) | `/api/feedback` | Inbox for submissions |
| `RESEND_API_KEY` | Yes* (feedback) | `/api/feedback` | Resend API key |
| `FEEDBACK_FROM_EMAIL` | Yes* (feedback) | `/api/feedback` | Verified Resend sender |
| `UPSTASH_REDIS_REST_URL` | Yes (stats) | `/api/ping`, `/api/stats` | From Upstash Marketplace |
| `UPSTASH_REDIS_REST_TOKEN` | Yes (stats) | `/api/ping`, `/api/stats` | From Upstash Marketplace |
| `USAGE_STATS_PASSWORD` | Yes (stats) | `/api/stats` | Shared secret for reading aggregates |

\* Or replace the Resend block in `api/feedback.js` with another provider.

4. **Deploy** (git push or Vercel CLI from this folder).
5. **Smoke checks**
   - `POST https://virtualdeck.app/api/feedback` → `200` with a test feedback body  
   - `POST https://virtualdeck.app/api/ping` → `200` with a test ping body  
   - `GET https://virtualdeck.app/api/stats` with `Authorization: Bearer <USAGE_STATS_PASSWORD>` → JSON aggregates  

### What Redis stores (usage stats only)

- Per-day set of active **install ids** (`vd:usage:active:YYYY-MM-DD`)
- **First-seen day** per install id (`vd:usage:first:<uuid>`)

**Not stored:** IP addresses, User-Agent strings, Twitch identities, deck content, app version, platform, or Pro flag (those last three may appear in the POST body for validation but are discarded).

---

## Feedback: request / response

**POST** `/api/feedback` `application/json`

```json
{
  "rating": "good",
  "ratingComment": "Works well for soundboard!",
  "featureIdeas": ["macros", "twitch"],
  "featureText": "Would love better clip posting.",
  "email": "streamer@example.com",
  "source": "prompt",
  "appVersion": "1.2.2",
  "platform": "win32",
  "submittedAt": "2026-11-11T12:00:00.000Z",
  "honeypot": ""
}
```

**200** `{ "ok": true }` · **400** validation · **429** rate limit · **500** delivery failure  

Honeypot `honeypot` must be empty. Rate limit: 8 / 15 min / IP (in-memory).

---

## Usage ping: request / response

**POST** `/api/ping` `application/json` — only these fields:

```json
{
  "installId": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  "appVersion": "1.2.7",
  "platform": "win32",
  "firstRunDay": "2026-03-15",
  "proLicense": false
}
```

**200** `{ "ok": true }` · **400** unexpected/invalid fields · **500** storage not configured  

Client override: `VD_USAGE_STATS_PING_URL` (same pattern as `VD_FEEDBACK_SUBMIT_URL`).

---

## Stats: request / response

**GET** `/api/stats`  

Auth (any one):

- Header `Authorization: Bearer <USAGE_STATS_PASSWORD>`
- Header `X-Usage-Stats-Password: <USAGE_STATS_PASSWORD>`

Example response:

```json
{
  "ok": true,
  "dailyActiveInstalls": [{ "day": "2026-03-01", "count": 12 }],
  "newInstalls": [{ "day": "2026-03-01", "count": 3 }],
  "retention": { "d1": 0.45, "d7": 0.3, "d30": 0.18 },
  "window": { "startDay": "2026-02-14", "endDay": "2026-03-15", "days": 30 }
}
```

Retention rates average mature cohorts in the window (`null` if no mature cohort yet).

---

## Windows / release builds

`prepare-build.js` bakes:

- `lib/feedback/packaged-endpoint.json` ← `VD_FEEDBACK_SUBMIT_URL`
- `lib/usage-stats/packaged-endpoint.json` ← `VD_USAGE_STATS_PING_URL`

No API keys or Redis tokens belong in the Electron app.
