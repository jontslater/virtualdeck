# Chat Games overlay styles

Styles: `clean` (default), `cards`, `glow`, `arcade`, `cozy`.

- Pick one under Tools → Chat Games → Overlay style. Open overlays switch immediately.
- Add `?style=<id>` to any Chat Games OBS URL to lock that source to one style.
- `/chat-games-scene` shows chat and the active Chat Game together on a 1920×1080 canvas (Word Guess plus Unscramble, Emoji Riddles, Trivia, and the rest).
- See `docs/CHAT_GAMES.md` for how each game works for Vee.

## Porting and per-streamer colors

Everything lives in `overlays/chatGamesStyles/`: `registry.js` (style list), `renderer.js` (shared markup and data), `base.css` and one stylesheet per style.

- Branding is passed in as `overlayBrand` when creating the service (`name`, `logo`, `cleanLabel`, `titles`). Without it the overlays use neutral titles and no logo.
- Colors are `--cg-*` tokens: `accent`, `highlight`, `panel`, `header`, `success`, `twitch`, `tiktok`, `youtube`. Set them in the `overlayColors` config object or as URL params, e.g. `?style=clean&accent=ff8800`.

Check layouts with `node scripts/capture-chat-overlay-styles.mjs`.
