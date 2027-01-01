# YouTube Live chat for Chat Games

Chat Games can ingest YouTube Live chat alongside Twitch and TikTok. You create a Google Cloud project you own and paste the OAuth Desktop client into the Chat Games panel.

## 1. Enable the API

1. Open [Google Cloud Console](https://console.cloud.google.com/).
2. Create or select a project.
3. Enable **YouTube Data API v3**.

## 2. Create an OAuth Desktop client

1. APIs & Services → **OAuth consent screen**
   - User type: **External** (or Internal for Workspace).
   - App name e.g. `VirtualDeck Chat Games`.
   - Add yourself as a **test user** while the app is in Testing.
   - Scopes: add `https://www.googleapis.com/auth/youtube.readonly` (or the broader YouTube scopes if the console requires them).
2. APIs & Services → **Credentials** → **Create credentials** → **OAuth client ID**
   - Application type: **Desktop app**
   - Copy the **Client ID** and **Client secret**.

## 3. Connect in VirtualDeck

1. Tools → **Chat Games (beta)** → enable the beta.
2. Under **YouTube Live**, paste Client ID + Client Secret → **Save credentials**.
3. Click **Sign in with Google** (browser opens; loopback `http://127.0.0.1:<port>` completes the installed-app flow).
4. Click **Connect YouTube chat**
   - With OAuth: finds your **active** broadcast automatically.
   - Or paste a **live video URL/ID** (works with OAuth, or with an API key for public chat).

Optional: paste an **API key** for public live chat / video lookups without finding “my” broadcast.

Credentials and tokens are kept in `chat-games-youtube.json` in the app's user data folder, wrapped with the same helper Twitch tokens use. In packaged builds that helper derives its key from the file path, so treat the file as private.

## Quota

Default YouTube Data API quota is **10,000 units/day**. `liveChatMessages.list` costs **5 units** per poll. The app waits at least 8 seconds between polls, or longer when YouTube asks. That is about 2,250 units per hour, roughly 4 hours of chat per day. On `quotaExceeded` it pauses for 15 minutes and shows a message in the panel. Network errors retry with increasing backoff, and polling stops when the broadcast ends.

## Limits / verification

- Apps in **Testing** only work for listed test users, and Google expires their sign-in after 7 days.
- Publishing the OAuth app for arbitrary streamers may require Google verification for sensitive YouTube scopes.
- Private / members-only chat needs OAuth (API key is not enough).
- The client polls with `liveChatMessages.list`. It does not use `streamList`.

## Building games on the unified stream

- `service.onMessage(fn)` delivers every normalized message from all enabled platforms.
- `service.guessStream` (or `createGuessStream()`) turns each plain message into a `guess` event with per-user rate limiting and dedupe. `startRound(answer)` emits one `winner` event for the first correct answer on any platform.
- Pass `requireJoin: true` to `createGuessStream()` for games that need `!join` first.
