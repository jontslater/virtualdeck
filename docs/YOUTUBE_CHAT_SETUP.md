# YouTube Live chat for Chat Games

Chat Games can ingest YouTube Live chat alongside Twitch and TikTok.

## Sign in (recommended)

1. Tools → **Chat Games (beta)** → enable the beta.
2. Under **YouTube Live**, read the in-app privacy notice, then click **Sign in with Google**.
3. Approve read-only YouTube access (`youtube.readonly`). The browser uses a loopback redirect on this PC (PKCE).
4. Click **Connect YouTube chat** to attach to your **active** broadcast, or paste a **live video URL/ID**.

Official VirtualDeck builds ship a dedicated Google OAuth Desktop client (injected at build time). Until that client ID is configured for your build, use **Advanced: your own Google Cloud OAuth or API key** below.

**Disconnect and revoke YouTube** stops polling, revokes the token at Google when online, and deletes stored tokens, channel info, leaderboard entries from YouTube, and the saved live video URL.

## Advanced: your own Google Cloud project

Use this if built-in sign-in is not available yet or you prefer your own quota.

### Enable the API

1. [Google Cloud Console](https://console.cloud.google.com/) → create/select a project.
2. Enable **YouTube Data API v3**.

### OAuth Desktop client

1. **OAuth consent screen** — External (or Internal), app name, test users while Testing, scope `https://www.googleapis.com/auth/youtube.readonly`.
2. **Credentials** → **OAuth client ID** → **Desktop app** → copy Client ID and Client secret.
3. In Chat Games → **Advanced** → paste credentials → **Save advanced credentials** → **Sign in with Google**.

Optional: copy `youtube-oauth-config.example.js` to `youtube-oauth-config.js` (gitignored) or set `VIRTUALDECK_GOOGLE_OAUTH_CLIENT_ID` / `VIRTUALDECK_GOOGLE_OAUTH_CLIENT_SECRET` when building.

### API key only (public chat)

Paste an **API key** under Advanced and a **live video URL** — no sign-in required for public live chat lookup.

Credentials and tokens are stored in `chat-games-youtube.json` under your user data folder, encrypted with Electron **safeStorage** when available (DPAPI on Windows), with an AES fallback in dev.

## Data retention

- Live chat stays in memory for the session (not written to disk).
- Word Guess leaderboard rows (display name + platform user id) expire **30 days** after that viewer’s last win.
- Revoking access in Chat Games or at [Google account connections](https://myaccount.google.com/connections) clears stored YouTube authorization data.

## Quota

Default quota is **10,000 units/day**. `liveChatMessages.list` costs **5 units** per poll. The app waits at least **8 seconds** between polls (or YouTube’s `pollingIntervalMillis`). On `quotaExceeded` it pauses **15 minutes**.

## Limits / verification

- OAuth apps in **Testing** only work for listed test users (7-day refresh limit).
- Production use with `youtube.readonly` may require Google verification and a public privacy policy on virtualdeck.app.
- Private or members-only chat needs OAuth (API key alone is not enough).

## Building games on the unified stream

- `service.onMessage(fn)` — all normalized chat from enabled platforms.
- `createGuessStream()` — bare single-word guesses with rate limiting and cross-platform first winner.
- `requireJoin: true` for `!join` gated games.