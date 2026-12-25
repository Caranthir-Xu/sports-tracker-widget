# data.json schema

Read this before changing what a provider returns or what a client displays.
`fetch.py` and the iOS port (`ios/Sports Data.js`) must produce the same schema.

## data.json (schema_version 1)
```
{ schema_version, generated_at (UTC), timezone ("auto" = the device's, or an IANA name),
  assets: { <image URL>: "data:...;base64,..." },   # inline BWF flags; clients use them first
  sports: [ { id, name,                              # empty subjects = turned off (the phone omits the sport)
    subjects: [ { id, key (selection key, see desktop.md), name, short, updated_at, stale, error,
      team, color ("#RRGGBB"), image (headshot/logo/flag URL), badge (e.g. car number),
      ranking: { label, position, points, detail } | null,
      next: Event | null, last: Event | null } ] } ] }

Event = { title, subtitle, start, time_precision ("exact"|"date"),
          status ("scheduled"|"live"|"final"|"cancelled"),
          result: { outcome ("win"|"loss"|null), summary } | null,
          id,                    # source id (NHL game id) for live refresh
          live: { period ("1ST".."3RD"|"OT"|"SO"), clock, seconds, as_of, intermission, running,
                  sog: {away, home}, updated_at } | null,   # NHL, written by fetch.py --live while a game is on
          # seconds = clock seconds remaining, true at as_of (fetch time minus the CDN Age header)
          # live.situation = { team, label ("PP"/"EN"), strength "5v4", seconds } | null — power play /
          #   empty net from landing `situation`; its seconds count down with the game clock
          url, location, image (e.g. country flag) — each may be null,
          competitors: [ Competitor ] | null,                       # head-to-head only
          sessions: [ { name, start, status, result } ] | null }   # F1 weekend only

Sport entry may also have:
  tables = { <name>: Table }  # F1: last_session (or null), last_race, standings
  teams = { <abbrev>: TeamCard }  # NHL: followed team + next opponent (desktop)
    # TeamCard = { code, name, logo, record, points, gp, streak ("W2"), ranks: [ { label, position } ],
    #   stats: [ { label, value } ], scorers: [ { name, pos, goals, assists, points } ],
    #   goalie: { name, record, save_pct, gaa } | null,
    #   recent: [ { date, home, opponent, logo, score ("ours–theirs"), extra ("OT"|"SO"|null), outcome } ] }
  tables_stale (bool; last good copy kept on failure)
  next_round (int, F1 round number of the next race)
  live (F1 live timing tower or null, see f1.md)
  Table = { title, subtitle, rows: [ { pos, code, name, team, color, value, extra, self } ] }
  # F1 last_race value = winner time / gap / "+N Lap(s)" / "DNF", extra = "+pts"; standings value = points, extra = "NW",
  #   change = places moved since the previous round (Jolpica current/{round-1}/driverStandings; also ranking.change)
  # NHL tables = { <abbrev>: { division, wildcard, conference } }, one set per followed team
  #   (conference rows: playoff = bool): rows add logo, gp, cut (last playoff spot: 3rd in division / WC2);
  #   value = points, extra = "W-L-OT", change = places moved since before our last game (see nhl.md).
  # Badminton tables = { <event code e.g. MD/WS>: Table }: BWF world top 10 (one rankingtable call
  #   per followed event); rows add name_zh, logo = flag, team = country, value = points ("95,089"),
  #   extra = weekly rank change (int, + = up), self = followed pair/player.

Competitor = { name, short, name_zh, logo, score, games: [int] | null, winner, self,
               record, form }   # record/form: NHL pre-game only ("4-3-0", "L10 4-3-0 · W1")
ranking also has: note (string, e.g. NHL playoff picture / F1 gap), change (int, BWF weekly
  rank change, + = up).
Event also has:
  track = { points: [[x,y]...], sectors: [s2_start, s3_start] | null, w, h }   # F1 next event
  path  = [ { round, name, name_zh, logo, seed, rank, confirmed, pool,
              candidates: [ { name, name_zh, logo, seed, rank } ] | null } ]  # BWF knockout path
          # rank = current world rank (top 500, null if unranked or a new pair); candidates sorted by rank
  detail = { goals: [ { period ("1"|"2"|"3"|"OT"), time, team, scorer, scorer_total, assists: [..],
              strength ("PP"|"SH"|null), empty_net, score ("away–home") } ],
            shootout: [ { team, player, result ("goal"|"save"|"miss"), winner } ],
            sog: { away, home }, stars: [ { star, team, name, pos, line } ],
            stats: [ { key, label, away, home, a, h } ] | null }   # NHL finished/live game
  # stats = team game stats from gamecenter/{id}/right-rail (power play "2/5", PIM, faceoff %, hits,
  #   blocked shots, giveaways, takeaways); away/home = display strings, a/h = numbers for the bar
  #   (power play bar compares PP goals). One extra request per game; the live job fetches it uncached.
  # badminton finished match: detail = { duration, venue, games: [ { self, opp, points: [[self, opp]...] } ],
  #   stats: { rallies_won, max_streak, game_points } as [self, opp] }   (points empty if BWF has none)
  # NHL: [away, home], score = goals. Badminton: [self, opponent], games = per-game points, score = games won.
```
- Subject display fields (`team/color/image/badge`) come from the provider's
  optional `profile`; a same-named key in config.yaml overrides it (e.g. NHL `color`).
  So config must not use those keys for provider settings (NHL uses `abbrev`).
- `start` is UTC ISO (`...Z`) when `time_precision == "exact"`, or a plain date `YYYY-MM-DD`
  (tournament-local) when `"date"` — display it as-is, never convert it across timezones.
- Clients compute local time, countdown and the "started in last 24h" highlight themselves.
- F1 `next` = next session (FP/Sprint/Quali/Race); `sessions` lists the whole weekend with per-session results.
  F1 `last` = the latest Grand Prix **race** (not sprint, not the latest session).
