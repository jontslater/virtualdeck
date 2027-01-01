# Chat Games: a guide for Vee

Chat Games lets everyone on Twitch, TikTok and YouTube play together. Viewers don't sign up. They just type in chat.

## Getting started

1. Open **Tools → Chat Games** and turn on **Enable Chat Games beta**.
2. Click the game you want.
3. Press **Start**.

Only one game runs at a time. Picking another game ends the current one.

- **Start** begins a round. After a round it says **Next round**.
- **Skip** throws away this round and starts a new one. Nobody scores.
- **Reveal** ends the round now, shows the answer and gives out points.
- **End** clears the board without giving out points.

**Round** sets how long chat has to answer (60 to 120 seconds). **Points** sets what a right answer is worth.

## How a round works

Most games follow the same pattern, so viewers on slower chat like YouTube get a fair chance:

1. A 10-second "Get ready" countdown.
2. Chat answers for the whole round.
3. When time is up, the game waits 15 more seconds for answers that were sent in time but arrived late. It waits longer if YouTube is running behind. You can change this with **Grace**.
4. The answer appears, and **everyone who got it right earns the same points**. Being first doesn't matter.

While a round is running, the overlay only shows how many people got it and messages like "Someone from YouTube got it!" Correct answers in your combined chat overlay are hidden behind ✦ ✦ ✦. Viewers can still see each other's messages in their own Twitch, TikTok or YouTube chat.

Each viewer has a limit on guesses, so one person can't take over. Answers with rude words or links are left out.

## The games

### Word Guess
The original game. Chat guesses a secret word, and closer guesses rank higher. The first person to get it wins. Team modes don't apply to Word Guess.

### Unscramble
Chat sees jumbled letters, like `TLEKNAB`, and types the real word. Halfway through, a category hint appears. Near the end, the first letter appears. Other real words made from the same letters count too, so "silent" works for "listen". Each viewer gets 5 guesses.

### Emoji Riddles
Chat guesses the word or phrase the emojis stand for. To make your own, fill in **Your emojis** and **Answer** before pressing Start. If more than one answer should count, separate them with commas. Leave the boxes empty to use a built-in riddle.

### Finish the Sentence
Chat fills in the blank, like "Better late than ____".

Tick **Free answers** for a version with no wrong answers. You can write your own prompt. Each viewer sends one answer, and the answers show up only in your panel. Click up to 5 favorites to put them on screen, then press **Reveal**. The people you picked earn points.

### Save the Candle
Everyone works together to find a hidden word. Viewers send a single letter to vote. Every 18 seconds the most popular letter is played. Each wrong letter burns the candle down, and chat has 6 misses. Viewers can also type the whole word to solve it (2 tries each). After the first solve, the game waits 15 seconds so slower chat can join in. If chat finds the word, everyone who played earns points.

### This or That
Two choices. Chat sends `1`, `2` or the choice itself. `!vote 1` works too. You see the totals and how each platform voted. You can type your own two choices. Everyone who votes gets a couple of points.

### Shared Five-Letter Board
One Wordle-style board for all of chat. Viewers send any real five-letter word. Every 15 seconds the most popular guess goes on the board. Green means the right letter in the right spot, and yellow means the letter is in the word somewhere else. Chat gets 6 rows. Viewers whose guess uncovers new letters earn a few points. When someone finds the word, everyone who sent it in that same 15 seconds earns full points.

### Cozy Trivia
Easy multiple-choice questions. Chat sends `1` to `4` or types the answer. Each viewer gets one guess, and all guesses are hidden in the combined chat overlay.

### Chat Favorites
Like Family Feud, with your chat as the survey.

1. Press **Start**. Each viewer sends one answer, and answers stay hidden.
2. When time is up, or when you press **Close answers and start guessing**, the game groups similar answers ("cookie" and "cookies") into a board of up to 6.
3. Type your guesses in the panel and press Enter. Matches flip over on screen.
4. Press **Reveal** to show the rest.

Viewers whose answer made the board earn points, with more for the most popular answers.

### Word Chain
Each new word starts with the last letter of the one before: lamp → pearl → lemon. Every 20 seconds the most popular valid word is added, and the people who sent it earn half points. Words can't repeat. Chat wins at 10 words. The chain ends after three turns in a row with no word. Pick a **Category** to limit the words, for example to animals.

### Call It!
Make a prediction about what's happening on stream.

1. Type a question and 2 or 3 outcomes, then press **Start**.
2. Chat sends `1`, `2` or `3`.
3. Press **Lock predictions** when you want to stop taking picks.
4. Click the outcome that actually happened.

Everyone who called it earns points. Picks are free and nobody bets anything.

## Team modes

Choose one from the **Teams** menu. Team modes sit on top of the games.

### Platform Cup
Twitch, TikTok and YouTube compete over 5 rounds of Unscramble, Emoji Riddles, Finish the Sentence and Cozy Trivia. Just keep pressing **Start** or **Next round**. Each round, platforms are ranked by the share of their players who got it right, so a small chat can beat a big one. They earn 3, 2 and 1 cup points. A platform with fewer than 3 players in a round plays as a guest and doesn't earn cup points that round.

### Cross-Platform Word Relay
Works with Word Chain and Save the Candle. Each platform gets a 28-second turn, and only that platform's chat counts during its turn. Everyone works toward one goal: a 15-word chain, or saving the candle.

### Chat vs Vee: United Front
All of chat is one team against you. Chat wins a round when:

- at least half of the players get a quiz answer right,
- chat finishes Save the Candle, Word Chain or the Five-Letter Board,
- you find less than half of the answers on the Chat Favorites board.

Otherwise you win the round. The bars show how well each platform is helping, adjusted for how many people played. You can add a fun reward, like "Vee wears the frog hat". This or That and free-answer rounds don't count.

Team boards only show platforms that are connected and have players. If only one platform is connected, Platform Cup and Relay switch to Chat vs Vee. Picking a game that doesn't fit the Cup or Relay turns that mode off.

## Practice with test mode

Tick **Offline test mode** to fill chat with pretend viewers from all three platforms. They play every game and team mode. Their points are never saved to your leaderboard.

## Overlays and leaderboard

- **Game board** (`/chat-games`) shows whichever game is running.
- **Full scene** (`/chat-games-scene`) shows chat and the game together.
- **Combined Chat** (`/combined-chat`) shows everyone's messages.
- **Leaderboard** (`/leaderboard`) shows points and wins.

Every game works with all five overlay styles. To lock one OBS source to a style, add `?style=cozy` to its address. Add `&accent=ff8800` to change its main color.

All questions and word lists come with the app, so the new games need no extra account or paid service.
