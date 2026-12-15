# slate

What's on today, and where to watch it. Scores and schedules for the big US leagues plus esports (League of Legends, Counter-Strike 2, Valorant, Dota 2), with the TV channel or streaming service for every game. Plain text, one HTML file, no framework, no build step.

## Why

Finding out *where* a game is on usually means three apps and a search. slate puts the channel next to the score, and lets you tick the services you actually have so those games light up (or are the only ones shown).

## Fast on purpose

- One ~25 KB HTML file. No web fonts, no images, no JS framework.
- Every league is fetched in parallel, straight from the browser.
- The last copy of each day is kept in `localStorage`, so a repeat visit paints instantly and then refreshes.
- Refreshes every 30 s while a game is live, every 5 min otherwise, never in a background tab.

## Use it

| Key | Does |
| --- | --- |
| `h` / `l` or arrows | previous / next day |
| `t` | today |
| `/` | find a team, league or channel |
| `m` | only games on services you have |
| `r` | refresh |

Click a league to switch it off, click a channel under "i have" to mark it as yours. Both are remembered.

## Data

- **Sports:** ESPN's public scoreboard feed (`site.api.espn.com/apis/site/v2/sports/{sport}/{league}/scoreboard`). Each game carries its national, home and away broadcasters.
- **League of Legends:** the LoL Esports feed that lolesports.com itself uses (`getSchedule`, `getLive`). Live matches show their English Twitch and YouTube streams.
- **CS2, Valorant, Dota 2:** [PandaScore](https://pandascore.co)'s free plan, through a small Cloudflare Worker in `worker/` that keeps the API key secret and caches each day for 1 to 10 minutes. Tier D (mostly amateur) tournaments are left out.

The ESPN and LoL feeds are unofficial and undocumented, so they can change without notice. slate isn't affiliated with ESPN, Riot or PandaScore.

## Esports Worker setup (once)

1. Get a free API key at [pandascore.co](https://pandascore.co) and a free [Cloudflare](https://dash.cloudflare.com/sign-up) account.
2. From the `worker/` folder:
   ```sh
   npx wrangler login
   npx wrangler secret put PANDASCORE_TOKEN   # paste the key when asked
   npx wrangler deploy
   ```
   It prints a URL like `https://slate-esports.<you>.workers.dev`.
3. Put that URL in `ESPORTS_API` near the top of the script in `index.html`. Until it's set, the CS2, Valorant and Dota 2 sections stay hidden.

### Exact match links (optional)

With a [LiquipediaDB](https://liquipedia.net/api) key, the Worker's `/links` route gives each CS2 match its HLTV page, each Valorant match its vlr.gg page, and every match its Liquipedia page (Dota 2 uses that, since Liquipedia doesn't store DLTV IDs). Add the key as a secret named `LPDB_KEY`. Without it, slate links to the team on HLTV or VLR instead.

If the site lives somewhere other than `dhkrock.github.io`, add that origin to `ALLOWED_ORIGINS` in `worker/wrangler.toml`.

## Run it locally

```sh
python3 -m http.server 8080   # then open http://localhost:8080
```

Tests use canned data and no network:

```sh
node test/worker.mjs                         # the Worker
npm i playwright && node test/smoke.mjs      # the page, in headless Chrome
```

## Deploy

`.github/workflows/pages.yml` publishes to GitHub Pages on every push to `main`. Turn it on once under **Settings → Pages → Source: GitHub Actions**.

## Next

- Map channels to the services that carry them (ABC and ESPN on the ESPN app, TNT on HBO Max, and so on).
