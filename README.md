# Sports Tracker Widget

[中文说明](README.zh-CN.md)

A compact macOS desktop widget ([Übersicht](https://tracesof.net/uebersicht/)) that tracks the
athletes and teams you follow: F1 drivers, NHL teams and BWF badminton players.

- **Pick who you follow in the widget**: any F1 driver, any NHL team, and the BWF top 100 of each
  event, up to 6 per sport. No config file needed.
- **Show only the sports you want**: F1, NHL and badminton can each be switched on or off.

- **F1**: next session countdown, full weekend schedule, circuit map split into S1/S2/S3,
  per-driver last race result, championship position and this weekend's session results.
- **NHL**: next game (Apple Sports style matchup with records and last-10 form), last result,
  division rank and playoff picture (wild-card position, points from the cut line), division /
  conference / wild-card standings, and a team card with recent games and season stats.
- **Badminton**: world ranking with weekly ▲▼ change, last match scoreboard, next match or
  next tournament entered, and the knockout path with every possible opponent per round
  (click "等N队" / "+N" to expand).
- Events that started within the last 24 h are highlighted; sports with nothing happening
  soon collapse to one line. The widget can be dragged anywhere.

The data layer and display layer are separate: `fetch.py` writes one generic `data.json`
that any client can read (the iPhone version uses the same schema).

## Screenshots

**Choosing teams and players.** Click **＋ 关注** ("Follow") above the cards, pick a sport, then
browse by group or search by name. Saving refetches only the sports you changed, usually within
seconds. The chips next to it (F1, NHL, 羽毛球) show or hide each sport's card. The panel itself is
in Chinese.

![Follow panel for F1, NHL and badminton](docs/images/follow.png)

**Collapsed view.** A sport with nothing live, nothing in the next 48 h and nothing finished in
the last 24 h folds into one line (next event + countdown). Click ▸ to expand; drag any card
header to move the widget.

<img src="docs/images/overview-collapsed.png" width="420" alt="Collapsed cards">

**F1.** Racing-style card in your drivers' team colours: round number, circuit map split
into S1/S2/S3, countdown with start lights (one more lights up each day; "LIGHTS OUT" when the
session is live), the weekend's sessions, and a row per driver. Click **LATEST** for the full
classification of the last session (lapped cars as "+N Lap") or **STANDINGS** for the driver table — your drivers
are highlighted.

![F1 card, last race classification, driver standings](docs/images/f1.png)

**NHL.** Next game on an ice-sheet matchup with records and streaks, the playoff picture under
the team name, and the last game as a scoreboard. Click the division rank (e.g. "Pacific #5") for
standings with Division, Conference and Wild Card tabs; a red line marks the last playoff spot.
Click your team's name or the next opponent for a team card: rankings, last five games, home/away
records, power play and penalty kill, top scorers and goalie. Each team you follow gets its own
standings and colours. Click the scoreboard for shots on goal, every goal by period (scorer, assists, PP/SH/EN,
running score), the shootout and the three stars. During a game the matchup turns into a live
score with period and clock, updated about every 20 seconds.

![NHL card, standings, game detail](docs/images/nhl.png)

**Badminton** (shown in Chinese). Court-green card: world ranking with weekly change, the next
tournament with the draw path as a timeline — click "等N队" to list every possible opponent with
their world ranking — and the last match on a court board. Click the board for duration, venue,
a rally-by-rally score progression chart for each game, and match stats.

![Badminton card, possible opponents, match detail with score chart](docs/images/badminton.png)

## Requirements

- macOS with Python 3.9+ (the system `python3` is fine)
- [Übersicht](https://tracesof.net/uebersicht/)

## Setup

```bash
git clone https://github.com/Caranthir-Xu/sports-tracker-widget.git
cd sports-tracker-widget
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python fetch.py          # test run, writes ./data.json
./launchd/install.sh               # deploy and run every 30 minutes
```

Then open Übersicht → Preferences → **Widgets Folder** and choose this repo's `widget/` folder.

`install.sh` copies the data layer to `~/Library/Application Support/sports-tracker/`,
because macOS privacy rules stop launchd jobs from reading `~/Documents`. Re-run it after
changing `fetch.py`, `providers/` or `config.yaml`. `./launchd/install.sh remove` uninstalls.

## iOS widget (Scriptable)

`ios/` holds an iPhone version for [Scriptable](https://scriptable.app). It fetches the data
on the phone itself (a JavaScript port of the data layer, same `data.json` schema), so it
works without the Mac. Sizes: small (next event), medium (one sport), large (all sports)
and lock screen; tapping a widget opens an interactive detail page.

1. Install Scriptable, open it once and enable it under iCloud Drive.
2. On the Mac run `./ios/install.sh` (copies `Sports Data.js` and `Sports Tracker.js` into
   Scriptable's iCloud folder), or copy both files into Scriptable by hand.
3. Add a Scriptable widget, choose script **Sports Tracker**, and optionally set the
   parameter to `f1`, `nhl` or `badminton` (empty = whatever is coming up next).

Teams and players picked on the Mac carry over to the phone through iCloud (one way), the next time the
widget refreshes or you open the detail page. Widgets show the ones playing soonest; the detail page
shows all of them. Without a Mac, edit `CONFIG` at the top of `Sports Tracker.js` (delete a sport's block to leave it out).

## Updating

New versions are not installed automatically. If you edited `config.yaml`, back it up first, then run in
the project folder:

```bash
git pull
./launchd/install.sh
./ios/install.sh                   # only if you use the iPhone widget
```

- **Downloaded as a ZIP:** download it again, replace the old folder (same location, so Übersicht still
  finds `widget/`), then run the install scripts.
- **On the iPhone** there is nothing to do: `./ios/install.sh` copies the new version to iCloud, and the widget uses it
  at its next refresh (tap it to open the new version right away).
- **iPhone files copied by hand:** copy both files into Scriptable again. This replaces your edits to `CONFIG`.
- Teams and players picked in the widget are kept.
- If the desktop still looks the same, restart Übersicht.

**Cloned before 22 December 2026?** The commit history was rewritten, so `git pull` reports diverging
branches. Download the project again (see [Setup](#setup)) this one time; later updates work as above.

## Configuration

Choose who to follow in the widget (**＋ 关注**). The picks are saved on your Mac in
`~/Library/Application Support/sports-tracker/selection.json`. Not into one of the sports? Remove all its
picks and it disappears from the Mac and the phone. Delete the file to go back to the
defaults in `config.yaml`, which also sets the time zone (`auto` = the device's own) and optional extra output paths
(`extra_outputs`). Each sport has a provider in `providers/`
with the same interface: `fetch_subject(subject) -> {ranking, next, last, profile}`.
If one source fails, that subject keeps its last good data and is marked stale.

Chinese names for badminton players live in `providers/badminton_names_zh.yaml`.

## Data sources

All free, no API keys. Most are unofficial and may change without notice.

| Sport | Source |
|---|---|
| F1 | [OpenF1](https://openf1.org) (schedule, results), [Jolpica](https://github.com/jolpica/jolpica-f1) (standings), MultiViewer (circuit outlines) |
| NHL | `api-web.nhle.com` (unofficial NHL API) |
| Badminton | BWF website's internal API (behind Cloudflare; requested via `curl_cffi`) |

See [docs/data-schema.md](docs/data-schema.md) for the `data.json` schema, the per-sport notes in [docs/](docs) for endpoints and gotchas, and [CLAUDE.md](CLAUDE.md) for the overview.

For personal use. Not affiliated with Formula 1, the NHL or the BWF.
