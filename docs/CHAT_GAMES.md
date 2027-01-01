# Chat Games (VeeDries edition)

Plain-chat games for Twitch + TikTok + YouTube together. Viewers do **not** need `!join` for these games — they just type in chat. Word Guess still works the same way as before when you pick it.

Open **Tools → Chat Games**, pick a game, set round length / team mode if you want, then **Start**.

## Fair rounds (most quiz-style games)

1. A short **get ready** countdown (~10 seconds) — answers do not count yet.
2. A fixed answer window (usually 60–120 seconds).
3. A **closing grace** (≥15 seconds, longer if YouTube chat is lagging) so late polls still count.
4. Everyone who is right gets the **same points**. There is no first-answer bonus.

Correct guesses stay hidden on overlays until you **Reveal**. The combined chat can show ★★★ instead of the answer while a round is open.

## The games

### Word Guess
Classic ranked word game. First correct answer still wins the round trophy; other near guesses show on the board.

### Unscramble
Chat sees jumbled letters (like `TLEKNAB`). Type the word. About halfway you get a category hint; later you get the first letter. Other valid anagrams also count.

### Emoji Riddles
Guess the word or phrase from emojis. Built-in bank, or type your own puzzle in the panel.

### Finish the Sentence
Fill-in-the-blank with a right answer — **or** free-answer mode where anything goes and you tap your favourite replies in the panel to highlight (and score) them.

### Save the Candle
Co-op hangman. Single letters are votes; every ~15–20s the top-voted letter is applied. Full words try to solve. Wrong letters burn the candle down.

### This or That
Two options. Chat sends `1` / `2` or the option word (or `!vote 1`). Results show overall and per platform.

### Shared Five-Letter Board
Wordle-style shared board. Any dictionary five-letter word is a guess. Green / yellow tiles; useful letters earn a little credit.

### Cozy Trivia
Easy multiple choice. Send `1`–`4` or the answer text. Built-in question bank — no extra API.

### Chat Favorites (Family Feud style)
1. Chat submits one answer each.
2. The app clusters similar answers into a board.
3. You type your guesses in the panel; matches flip over.

### Word Chain
Each word must start with the last letter of the previous one. About every 20 seconds one valid candidate is chosen (no repeats). Optional category.

### Call It!
You open a prediction with 2–3 outcomes. Chat picks `1` / `2` / `3` during the window. **Lock**, then mark the correct outcome. Free points only — no wagers.

## Team modes (layer on top of a game)

- **Platform Cup** — Twitch vs TikTok vs YouTube over five rounds of Unscramble / Emoji / Finish / Trivia. Scored by % of participating viewers correct (platforms with fewer than ~3 participants are guests). Cup points 3 / 2 / 1. Lights use platform colours.
- **Cross-Platform Word Relay** — On Word Chain or Save the Candle, platforms take ~25–30s turns toward a shared goal (for example a 15-word chain).
- **Chat vs Vee: United Front** — All platforms as one team against you (great with Chat Favorites). Per-platform contribution bars are normalized by participation. Optional reward text you set in the panel.

Only connected platforms with participants are emphasized. If only one platform is live, Cup/Relay fall back to Chat vs Vee (or mixed play).

## Overlays

Browser sources:

- `/chat-games-scene` — full 1920×1080 scene
- `/chat-games` — game board
- `/combined-chat` — unified chat
- `/leaderboard` — wins + points

Append `?style=clean|cards|glow|arcade|cozy` and optional `&accent=#hex`. Styles also follow the picker in Settings / Chat Games.

## Test mode

Turn on **Test mode** in the panel to inject simulated Twitch + TikTok + YouTube chat. When you Start a game, simulated chat will try answers for that game so you can rehearse without going live.

## Leaderboard

Wins stay as before. Points and per-game scores sit alongside them, tagged by platform, ready for a future 30-day YouTube prune.
