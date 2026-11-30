# CADENZA — Classical Composer Deduction Game

A Wordle-style classical music listening and composer deduction game built as a zero-dependency, single-file static web app.

## Features
- **500 Deep-Cut Classical Excerpts (Conservatoire / Hard Edition):** Starts immediately with 100 curated recordings and dynamically loads 400 additional verified public-domain and Creative Commons recordings from 48 Wikimedia Commons composer categories across 55 composers (Renaissance through 20th Century).
- **Wordle-Style Multi-Metric Deduction:** Up to 6 guesses per piece with color-coded and directional (`↑` / `↓`) feedback across **Composer**, **Birth Year** (±30 years close), **Period** (adjacent era close), and **Nationality** (same geographic region close).
- **Real Concert Recordings & Live Visualizer:** Streams MP3/OGG concert recordings directly via the Wikimedia Commons API with a live Web Audio API spectrum visualizer, playback controls, volume/mute, optional hints, and shareable emoji result grids.
- **Persistent Stats:** Tracks games played, win rate, streaks, and guess distribution in `localStorage`.

## Running Locally
No build step or dependencies required. Open `index.html` directly in any modern browser, or serve locally:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Deploying to GitHub Pages or Cloudflare Pages
1. Push the contents of this repository to GitHub.
2. **GitHub Pages:** Go to **Settings → Pages**, set the source to the `main` branch (`/ (root)`), and save.
3. **Cloudflare Pages:** Connect the repository with no build command and output directory set to `/`.

## Audio Attribution
All recordings are streamed live from [Wikimedia Commons](https://commons.wikimedia.org/) under Public Domain or Creative Commons licenses. Performer and source attributions are displayed on each piece's post-round reveal card.
