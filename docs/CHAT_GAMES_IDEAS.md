# Chat Games ideas (VeeDries / unified Twitch · TikTok · YouTube)

Existing today: **Word Guess** (semantic ranking), combined chat overlay, leaderboard, optional `!join` roster hook via `createGuessStream({ requireJoin: true })`.

Good fits for the same **unified feed** + **overlays** (no extra cloud backend):

| Game | Chat interaction | Notes |
|------|------------------|--------|
| **First to type** | Exact phrase or emoji | Low quota; great warm-up between Word Guess rounds. |
| **Trivia sprint** | `!a` / `!b` or bare letter | Host picks question in panel; first correct per platform optional. |
| **Hangman / Wheel** | Single-letter messages | Filter `message.length === 1`; reveal on overlay. |
| **Category chain** | Last letter of previous word | Moderation-friendly with blocklist in `message.js`. |
| **Reverse charades** | Chat describes a secret word | Streamer guesses; Word Guess ranking could score closeness. |
| **Poll / prediction** | `!vote red` tallies | Read-only; no API beyond chat. |
| **Boss HP** | Any message or !attack | Bits / Super Chats add bonus damage from existing `gift` fields. |
| **Bingo** | Card via `!join` then mark on keyword | Reuse join roster; host drops hints in mic. |

YouTube-specific: respect **polling quota**; avoid games that need sub-second chat latency. TikTok: same latency assumptions as today.

Implementation pattern: new engine module under `lib/chat-games/`, wire in `service.js` `control` actions, optional overlay under `overlays/`.