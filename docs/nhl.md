# NHL

Read this before touching `providers/nhl.py`, the NHL card or the iOS `nhl*` code.

## Data source
| Sport | Source | Used for | Notes |
|---|---|---|---|
| NHL | `api-web.nhle.com/v1` | `club-schedule-season/{TEAM}/now`, `standings/now`, `gamecenter/{id}/landing` (goals, shootout, SOG, three stars) | Unofficial, undocumented, no key. |
| NHL | `gamecenter/{id}/right-rail` of the next game, `club-stats/{team}/now` | season power play / penalty kill (`teamSeasonStats`); leaders and shots per game on the team card | Optional (left out on failure). `api.nhle.com/stats/rest` was used before; since Dec 2026 it answers 400 "Unsupported request". |

## Live mode
- NHL live mode: `fetch.py --live` calls providers' optional `refresh_live(cfg, subject)`.
  NHL polls `gamecenter/{id}/landing` only if the next game is live or within −15 min…+5 h of
  its start (otherwise no request); updates score, `live`, `detail` (goals so far). When the
  game reports FINAL it returns a full `fetch_subject()` + `refresh_sport` so last/next roll over and
  the standings tables refresh with the rank (the Mac often sleeps through 30-min runs, while short
  wake windows still run the live job — tables used to lag the rank chip by hours). Writes only
  when something changed; logs to `logs/live.log`. Latency budget: NHL CDN caches the landing
  ~19 s (`max-age=19`), job every 20 s, widget re-read every 15 s → live data ≲ 40 s behind.
  Was 60 s + 60 s, which looked "stuck" during play. Python's default urllib UA gets 403 from
  the NHL CDN; providers send their own UA.
- Live clock countdown: `LiveClock` renders a span with data-sec / data-asof / data-running and a
  module-level 1 s `setInterval` (`window.__sportsClockTicker`) counts it down locally while
  running; each 15 s re-render replaces the span → corrected by the latest poll (whistles cause
  a small overshoot until then). Not running / intermission → static. The 30-min full run keeps
  the live job's last `live` for the same game id (`carry_live`) so the clock never blanks.

## Standings
- NHL playoff note: top 3 per division + WC1/WC2 per conference (`wildcardSequence`).
- NHL rank change: `ranking.change` and each table row's `change` = position the day before the
  followed team's last regular-season game (`standings/{date}` = end of that US date, one extra call)
  minus the position now (+ = up; division rank for the chip/division table, wild-card rank for the
  wild-card table). Shown as ▲/▼ on the rank chip, a column in the standings tables, and on the iOS
  widget header (only when non-zero). iOS caches each past day's standings on disk (`nhl_ranks_<date>.json`).
- Post-game standings: the NHL updates standings/now a few minutes after the final horn, so a
  run right after a game can still have the old record. `fetch_subject` sets `ranking.pending`
  when standings GP < regular-season games final in the schedule; while pending (≤ 8 h after
  the game) the live job re-checks standings each tick and, once the record changes, returns a
  full `fetch_subject()` + `refresh_sport` → fetch.py also refreshes the sport `tables`.

## Card
- NHL card ("hockey", refined): next game on a faint ice sheet (`RinkLines`: goal lines and
  creases at the ends, blue lines beside the logos, red line only as ticks at the boards —
  nothing crosses the text), team logo + record + streak chip. Live: big score, red dot +
  period/clock (or "INT"), SOG; clicking the live matchup opens `GameDetail` (started periods
  only). Last game = symmetric scoreboard capsule (away · FINAL[/OT/SO] · home, loser dimmed);
  click toggles `GameDetail`: two-sided SOG bar, team-stat bars, goals by period (time chip, scorer (total),
  PP/SH/EN tags, assists, running score with the scoring side bold), shootout dots, three
  stars as three cards. Only the NHL uses these (`Subject` gets `sportId`). Clicking the
  "Pacific #5" rank toggles `NHLStandings`: Division / Conference / Wild Card tabs (`data-tab` on
  `.nst`, opens on Division), followed team highlighted, red rule under the last playoff spot.
  Conference order doesn't decide who qualifies, so that table marks playoff teams with ● instead.

- Any number of teams can be followed: `tables` is keyed by team, so each gets its own division,
  conference and wild-card tables. `TEAM_COLOURS` holds the card colours (the API has none).

## Team cards
- Clicking our team name in the header or the next opponent's side of the matchup toggles its
  `TeamCard`: division/conference/league rank, last 5 games (no preseason), season stats, top 3
  scorers and the most-used goalie. In a live matchup the rest of the rink still opens `GameDetail`.
- Data = sport entry `teams` (`_team_cards`: followed teams + their next opponents), built in `fetch_sport`,
  so it refreshes on full runs and when a game goes final. A card that fails is returned as None and
  `fetch.py` `update_sport` keeps the previous one.
- iOS has the same cards and tabs on the detail page (`nhlTeamCard` / `nhlTables` in Sports Data.js,
  `teamCardHTML` / `nhlStandingsHTML`). There a card that fails is just not tappable.
