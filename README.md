# CADENZA — Classical Composer Deduction Game

A Wordle-style classical music listening and composer deduction game. Solo play runs in the browser, and invite challenges use Cloudflare Pages Functions.

## Features
- **500 Deep-Cut Classical Excerpts (Conservatoire / Hard Edition):** Starts immediately with 100 curated recordings and dynamically loads 400 additional verified public-domain and Creative Commons recordings from 48 Wikimedia Commons composer categories across 55 composers (Renaissance through 20th Century).
- **Wordle-Style Multi-Metric Deduction:** Up to 6 guesses per piece with color-coded and directional (`↑` / `↓`) feedback across **Composer**, **Birth Year** (±30 years close), **Period** (adjacent era close), and **Nationality** (same geographic region close).
- **Real Concert Recordings & Live Visualizer:** Streams MP3/OGG concert recordings directly via the Wikimedia Commons API with a live Web Audio API spectrum visualizer, playback controls, volume/mute, optional hints, and shareable emoji result grids.
- **Persistent Stats:** Tracks games played, win rate, streaks, and guess distribution in `localStorage`.
- **Friend Challenges:** Create a private invite link for one friend. Both players get the same excerpt from the curated repertoire and six guesses. Solving in fewer guesses wins, equal scores draw, and both players can take their turns at different times. Links expire after seven days. Reopen the link in the same browser to resume your seat. Challenge scores do not affect solo stats.

## Running Locally
For solo play, open `index.html` directly in any modern browser, or serve locally:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Deployment

**GitHub Pages (solo play):** In GitHub, set **Settings → Pages** to publish from `main` and `/ (root)`.

**Cloudflare Pages (solo play and friend challenges):** Connect the repository to your Pages project. Set the production branch to `main`, the framework preset to **None**, and the build output directory to `public`. Leave the root directory blank and set this build command:

```sh
mkdir -p public && cp index.html catalog.js challenge.js public/
```

Create a D1 database called `cadenza` in Cloudflare and apply the schema from the repository root:

```sh
npx wrangler d1 execute cadenza --remote --file db/migrations/0001_challenges.sql
```

In the Pages project, open **Settings → Bindings** and bind the database as `CHALLENGE_DB` for Production. For a branch preview, apply the same schema to a separate D1 database and bind it as `CHALLENGE_DB` in Preview. Redeploy for the binding to take effect. [Cloudflare Pages D1 bindings](https://developers.cloudflare.com/pages/functions/bindings/#d1-databases)

## Audio Attribution
All recordings are streamed live from [Wikimedia Commons](https://commons.wikimedia.org/) under Public Domain or Creative Commons licenses. Performer and source attributions are displayed on each piece's post-round reveal card.
