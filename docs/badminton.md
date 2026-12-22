# Badminton (BWF)

Read this before touching `providers/badminton.py`, the badminton card or the iOS `bwf*` code.

## Data source
| Sport | Source | Used for | Notes |
|---|---|---|---|
| Badminton | BWF `extranet-lv.bwfbadminton.com/api/` | rankings, player prev/next match, calendar, day schedule, entry lists | Undocumented. Cloudflare blocks urllib/curl (403); `curl_cffi` with `impersonate="chrome"` works. No token. |

BWF endpoints in use:
- `vue-rankingtable?rankId=2&catId={6 MS,7 WS,8 MD,9 WD,10 XD}&publicationId=0&doubles=...&searchKey=<BWF name>` (publicationId=0 = latest)
- `vue-player-match-previous` / `vue-player-match-next?playerId=...` — date only (`00:00:00`); `next` may return an already finished match, so always check `match_state == "F"`
- `vue-grouped-year-tournaments?year=&category[]=22..26` — World Tour calendar only (no Asian Games, Worlds, Olympics)
- `tournaments/day-matches?tournamentCode=&date=` — gives `matchTimeUtc` and the in-tournament match `code`
- `vue-tournament-detail?tmtId=` — tournament GUID `code` for ANY tournament (also non-World-Tour, e.g. Asian Games)
- `h2h/match?tmt_id=&match_code=` — match detail: duration, venue, stats (rallies won, longest run,
  game points) and `games[].match_set_details_model` = every rally's running score (may be empty)
- `entries/vue-tournament-event-stages` + `entries/vue-tournament-players-staged?searchKey=` (eventName 1 MS..5 XD); stages named Withdrawn/Reserve are ignored
- `vue-tournament-draws?tmtTab=draw&tmtId=` (draw id = entry with `text == event`, `qualification == 0`) +
  `vue-tournament-draw-data?tmtTab=draw&tmtId=&drawId=` — bracket keyed `"round-position"`, each `{match: {team1, team2, team1seed, winner, roundName}}`
- BWF ids and `search` names in config come from the player page URL (`bwfbadminton.com/player/<id>/<slug>`) and BWF display name (e.g. `CHEN Yu Fei`).

- Picked pairs also carry `partner_id`: a player can be in two ranked pairs, and the ranking must match both.
  Matches are still looked up by `player_id` alone, so a player active in two events or pairs can show
  a match from the other one.

## Next match and draw
- Badminton `next` = next drawn match, else the next World Tour tournament the player is entered in (`subtitle: null`), else null.
  The last match's tournament is skipped only if the player lost that match; after a win they are
  still in it, so it stays as `next` (path from the next round; exact time once the order of play is out).
  For an entered tournament (from the day before it starts), `_scheduled_match` / iOS `scheduledMatch`
  scans its published day schedules (`tournaments/day-matches`, one per day until an unpublished
  day) for the player and returns that match with the exact `matchTimeUtc`, round, opponent and
  court. vue-player-match-next often stays empty until shortly before the match, while the order
  of play comes out the evening before. Day-schedule country codes are IOC (DEN, TPE, MAS).
  BWF's flag CDN (`flag-circle-svg-custom/<code>.png`) is keyed by IOC code, but player models give
  ISO3 for some countries (TWN, IDN...): iOS `FLAG_PNG` maps them via `IOC` (TWN.png is a 404).
  Later rows can say `oopText` "Court and time TBA": their matchTimeUtc is BWF's provisional slot.
- BWF draw path: for round r the opponent comes from the sibling block of 2^(r-1)
  first-round slots; shows the actual opponent if only one team is alive there, else the
  best seed still alive (ties/unseeded: best world rank; `pool` = teams still possible).
  Played rounds are skipped. World ranks come from one top-500 ranking call per event
  (`_rank_map`, keyed by the pair's player ids). In the widget, clicking "等N队" toggles
  the full candidate list (DOM class toggle, not persisted).

## Live score
- Badminton live (desktop): `tournaments/day-matches` rows carry `matchStatus` (N scheduled, P in
  progress, O off court, F finished), `score` [{set, home, away, serve}] (home = team1) and elapsed
  `time`; CDN max-age 10 s. Badminton next events get `id` = "<tournament code>|<date>|<match id>";
  `refresh_live` polls that row from −15 min to +4 h around the (often provisional) start: P → status
  live + `live` { period "G2", games [[self, opp]...] incl. the current game, serve "self"/"opp",
  court, elapsed } and competitor games/score (games won); a row with a winner → full
  `fetch_subject()`. `carry_live` keeps live status/scores across full runs (BWF's player API never
  says "in progress"). Desktop Matchup: current game big, "第N局 · elapsed · court", finished games
  + games won, gold dot by the server. iOS does not show badminton live (widgets show no live scores).

## Names and flags
- BWF Chinese names: `providers/badminton_names_zh.yaml` (display name → common Chinese
  name, matching ignores case/space/dot/hyphen). Untranslated players fall back to English surname.
- Narrow matchup columns (desktop `Matchup`, iOS detail `.team`) shorten a doubles pair of 2–3-character
  CJK names to its surnames via `pairShort` (4-character Japanese names stay whole) ("梁伟铿 / 王昶" → "梁王"); boards and lists keep full names.
- BWF flags on the desktop: Übersicht's WebKit had random flags blocked (BWF Cloudflare) although
  the URLs are fine. Providers may expose `assets(sport_entry) -> {url: data URI}`; badminton
  downloads every flag URL in its entry once with curl_cffi into `cache/flags/` and fetch.py writes
  them as top-level `assets` (~190 KB). The widget's `Img` uses `ASSETS[src] || src`. iOS loads
  flags itself (Apple's stack isn't blocked) and ignores `assets`.

## Card
- Badminton rank ("男双 #2") is clickable like the NHL rank: toggles `BWFRanking`, the world top 10
  for that event (Chinese names, flags, weekly change, points; followed entry highlighted gold).
  iOS: `bwfSport()` in Sports Data.js (full runs only; lite runs keep the previous tables), detail
  page rank tap → `gd('wr_<subject id>')` panel (class `wrk`; `.wr` is taken by the candidate list).
- Badminton card: court-green gradient, shuttlecock icon in the header, draw path as a vertical
  timeline (solid dot = confirmed opponent, hollow = possible), last match board on faint court lines
  (`CourtLines`); clicking it toggles `BadmintonDetail`: duration/venue chips, `ScoreChart` (one
  section per game, our running score gold vs opponent white, game score labels), two-sided bars
  for points won / longest run / game points. Shows "暂无逐分数据" when there are no rallies.
- Language: sports listed in `ZH_SPORTS` (badminton) render in Chinese (`T.zh`, `ZH_EVENTS`,
  `ZH_ROUNDS`, `ZH_TOURNAMENTS` substring map). Subject names come from config (Chinese);
  opponents stay as BWF gives them (English). The board shows the subject's `short` for our side.
