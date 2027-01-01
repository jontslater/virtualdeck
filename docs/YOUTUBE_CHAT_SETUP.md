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

Credentials and tokens are stored under the app userData folder (`chat-games-youtube.json`) with the same portable-secret encryption used for Twitch (OS safeStorage when available, AES-GCM fallback otherwise). They are not written into `chat-games-config.json`.

## Quota

Default YouTube Data API quota is **10,000 units/day**. `liveChatMessages.list` costs **5 units** per poll. The app honors `pollingIntervalMillis` and backs off hard on `quotaExceeded`. The panel shows a short quota message when limits are hit.

## Limits / verification

- Apps in **Testing** only work for listed test users.
- Publishing the OAuth app for arbitrary streamers may require Google verification for sensitive YouTube scopes.
- Private / members-only chat needs OAuth (API key is not enough).
- `liveChatMessages.streamList` is not relied on; the client uses list + polling for compatibility.
