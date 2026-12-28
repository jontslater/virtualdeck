# Raven VTuber build (games panel)

Fully AI-driven Raven VTuber installers can expose **D&D**, **trivia**, and **Word Guess** from a single floating panel in VirtualDeck without changing the default public release.

## Enable the panel

Set this when running `prepare-build` (before `electron-builder`):

```bash
VD_RAVEN_VTUBER_GAMES=1 npm run prepare-build
# or for Raven-bundled Windows builds:
VD_RAVEN_VTUBER_GAMES=1 npm run build:win:with-raven
```

`prepare-build` writes `lib/raven-vtuber/packaged-features.json` with `{ "ravenVtuberGames": true }`, which the renderer reads at startup via preload (`__VD_RAVEN_VTUBER_GAMES__`).

### Local development

Run Electron with the same variable so the Look menu shows **Raven Games**:

```bash
VD_RAVEN_VTUBER_GAMES=1 npm start
```

When the flag is off, VirtualDeck behaves exactly as before (no Look menu item, panel not initialized).

## Using the panel

1. Start Raven (Raven menu → Start Raven).
2. **Look → Raven Games** to show the floating panel (visibility is remembered in `vdVisibility` like other Look panels).
3. Only one Raven game can run at a time; starting another returns HTTP 409 — the banner explains which game is active.

### Overlay browser sources (localhost)

| Game        | Default API port | Overlay URLs |
|------------|------------------|--------------|
| D&D        | 3007 (`DND_API_PORT`) | `http://localhost:3007/overlay/party` |
| Trivia     | 3010 (`TRIVIA_API_PORT`) | `http://localhost:3010/overlay/trivia` |
| Word Guess | 3011 (`WORD_GUESS_API_PORT`) | `http://localhost:3011/overlay/word-guess` and `…/overlay/word-guess-leaderboard` |

Trivia discovery probes port 3010 first (then shifted ports). Channel-point award UI is hidden in VTuber builds; trivia still runs, but winners are not bulk-awarded from VirtualDeck.

## AITuber runtime required for Word Guess

Word Guess is **not** in older staged Raven runtimes. The Raven VTuber build needs an AITuber controller that includes AITuber PRs **#16** and **#17** (branch `cursor/word-guess-raven-host-843e`):

- `word-guess-api.ts` on port **3011**
- Shared `game-overlay-lock` (409 when another game is active)

`npm run stage-raven` does **not** pin a git ref — it stages whatever is in your local `AITUBER_ROOT` clone. Before staging for a VTuber installer, check out that branch (or equivalent) in AITuber, run `pnpm install` / controller build as usual, then stage.

The main VirtualDeck release pipeline is unchanged: it does not set `VD_RAVEN_VTUBER_GAMES` and does not require the Word Guess APIs.