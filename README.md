# CADENZA — Classical Composer Deduction Game

A Wordle-style classical music listening and composer deduction game. Solo, Daily, and Setlist run in the browser. Friend challenges use Cloudflare Pages Functions.

## Features
- **Conservatoire repertoire:** All modes draw from 109 curated recordings. Solo can load up to 400 more from Wikimedia Commons.
- **Wordle-Style Multi-Metric Deduction:** Up to 6 guesses per piece with color-coded and directional (`↑` / `↓`) feedback across **Composer**, **Birth Year** (±30 years close), **Period** (adjacent era close), and **Nationality** (same geographic region close).
- **Real Concert Recordings & Live Visualizer:** Streams MP3/OGG concert recordings directly via the Wikimedia Commons API with a live Web Audio API spectrum visualizer, playback controls, volume/mute, optional hints, and shareable emoji result grids.
- **Persistent Stats:** Tracks games played, win rate, streaks, and guess distribution in `localStorage`.
- **Recording rotation:** Solo and new Setlists skip the last 60 recordings drawn on this browser and favor unheard files. Challenges check recent rooms for known players and recent server selections for guests. Replays and saved rounds keep their original music.
- **Daily:** Everyone gets the same excerpt, which changes at 00:00 UTC. Finish it in six guesses, keep a daily solve streak, and copy your result without revealing the composer.
- **Setlist:** Identify three different composers in 25-, 15-, and 8-second excerpts. Solve on the first guess for six points, with one fewer point per extra guess. Giving up or running out of guesses scores zero. The browser saves your unfinished set and your best score out of 18.
- **Group game** lets a host share one link and start with 2–5 players. Each of five rounds awards a point to every solver tied for fewest guesses. The first solver has three title attempts before another player solves or the round ends. After three minutes a finished player can end a stalled round. Group scores stay separate from Elo. Reload the link on the same browser to reconnect.
- **Match chat:** Open Match chat in a friend challenge to message your opponent across rounds and on the final scorecard. A count shows unread messages when the panel is closed. The panel refreshes every four seconds and shows the latest 50 messages until the invite expires.
- **Friend Challenges:** Choose **Friends → Challenge** to reserve a seat for a friend, or create a shareable invite link. Incoming invitations appear under Friends and mark the account icon. Each player opens the link on their own device and controls playback, replay, and volume independently. Play five rounds on the same link, each with a different composer and six guesses per player. A solve beats a miss, and the faster solve by guess count wins the round. Tied rounds award no point. Once both players finish, either can start the next round for both. After both players have joined, solving the composer unlocks a title guess while the opponent is still playing. Naming the piece earns one extra match point. You have three title guesses per round. You unlock your opponent’s composer guesses by solving the composer yourself. After the round, solvers can compare both lists of guesses, including titles. Giving up or running out of guesses leaves the other list private. Choose **Continue listening** or **Play from beginning** to hear the source recording until the next round starts. Some recordings cover only a single movement. The highest point total wins. Equal totals draw. Open Completed rounds during a match to see past recordings, guesses, and title bonuses. The final scorecard lets either player replay excerpts and copy a spoiler-free result. Older one-round invites finish under their original rules. Links expire after seven days. Reopen the link in the same browser to resume your seat. Challenge scores do not affect solo stats.

- **Rematch:** Either player can request another match from the scorecard. A fresh game starts when both players agree. Guests can rematch too. A rematch counts toward rankings when both seats stay signed in to their original accounts.
- **Head-to-head records:** Friends shows your ranked wins, losses and draws against each friend.

- **Rated and casual games:** Choose a mode under Friends before sending an invitation or creating a link. A casual match and its rematches never affect Elo. Shared links show the mode before joining.
- **Profiles:** Open Profile or select a name in Friends or Leaderboard. Profiles show peak and current Elo, win percentage, a 30-match rating graph and the last ten outcomes.
- **Private match history:** Profile lists your rated results and rating changes, ten at a time. Review opens a scorecard when this browser still holds the seat and the room has not expired. Results persist after the seven-day room expiry.

## Running Locally
For Solo, Daily, or Setlist, open `index.html` directly in any modern browser, or serve locally:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Deployment

**GitHub Pages:** In GitHub, set **Settings → Pages** to publish from `main` and `/ (root)`. Solo, Daily, and Setlist work on static hosting.

**Cloudflare Pages:** Connect the repository to your Pages project. Set the production branch to `main`, the framework preset to **None**, and the build output directory to `public`. Leave the root directory blank and set this build command:

```sh
mkdir -p public && cp index.html game.css ./*.js public/
```

For friend challenges, create a D1 database called `cadenza` in Cloudflare and apply the schema from the repository root:

```sh
npx wrangler d1 execute cadenza --remote --file db/migrations/0001_challenges.sql
npx wrangler d1 execute cadenza --remote --file db/migrations/0002_challenge_rounds.sql
npx wrangler d1 execute cadenza --remote --file db/migrations/0003_title_bonus.sql
npx wrangler d1 execute cadenza --remote --file db/migrations/0004_challenge_chat.sql
```

In the Pages project, open **Settings → Bindings** and bind the database as `CHALLENGE_DB` for Production. For a branch preview, apply the same schema to a separate D1 database and bind it as `CHALLENGE_DB` in Preview. Redeploy for the binding to take effect. [Cloudflare Pages D1 bindings](https://developers.cloudflare.com/pages/functions/bindings/#d1-databases)

## Audio Attribution
All recordings are streamed live from [Wikimedia Commons](https://commons.wikimedia.org/) under Public Domain or Creative Commons licenses. Performer and source attributions are displayed on each piece's post-round reveal card.

## Player accounts, friends, and standings

Open the **player account icon** in the top-right corner to sign in with GitHub or a Cadenza account, send a request by Cadenza player name, or accept, decline, cancel, and remove friends. Open **Settings** to rename your player, change a local password or sign out other devices. Friends and results stay with the account. The global and friends tables show up to 50 players, ranked by Elo. Players with equal ratings share a rank. A completed rated five-round challenge counts once when both players signed in before taking their seats. Guest games, Solo, Daily, and Setlist remain available.

Every account starts at 1,200 Elo. Only the final match outcome counts. The expected score is `1 / (1 + 10^((opponent - player) / 400))`. Multiply the difference between actual and expected score by 32 and round to the nearest point. A win scores 1, a draw 0.5 and a loss 0. The other player receives the opposite adjustment. Scores from rematches count independently.

The first ratings request automatically builds `elo_history` from the append-only `ranked_matches` table in insertion order. Each match has one entry per player. Reopening a match shows its original rating change. No manual migration is needed.

Choose **Create account** and enter a username and a password of 12–128 characters. There is no email reset. Existing players can enter their original code in the password field, then replace it in **Settings**. Changing a password ends other sessions. GitHub passwords are managed on GitHub.

The account and challenge functions create the optional player_codes, login_attempts, invitations, casual_rooms, group_games and title_guesses tables as needed. Chat initializes its table and index if migration 0004 was missed. Password hashes are salted and versioned. Login attempts are limited per name and IP in five-minute windows.

Apply the account migration to the D1 database bound to the deployment:

```sh
npx wrangler d1 execute cadenza --remote --file db/migrations/0005_player_accounts.sql
```

Register a [GitHub OAuth app](https://github.com/settings/applications/new) with the game's HTTPS origin as its homepage and `https://YOUR-GAME-HOST/api/account/callback` as its authorization callback. Set `GITHUB_CLIENT_ID` and the encrypted secret `GITHUB_CLIENT_SECRET` in the Cloudflare Pages project's production environment, then redeploy. Use a separate OAuth app and D1 database for previews. Cadenza requests no private repository or email permissions. Its sign-in session lasts 30 days and can be ended with **Sign out**.
