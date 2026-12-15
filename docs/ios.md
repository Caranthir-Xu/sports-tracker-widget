# iOS version (`ios/`, Scriptable)

Read this before touching `ios/`. Sport-specific iOS notes are in the sport's own doc.

- `Sports Data.js` — Scriptable module, JS port of `providers/` + fetch.py producing the same
  schema (plus `country` ISO3 on badminton subjects/competitors and PNG flags, because widgets
  can't render SVG). Requests run in parallel (~4 s total). Cache: Scriptable local documents
  `sports-tracker/data.json`, refetched when older than 15 min; per-subject stale fallback and a
  25 s timeout per subject. Track outlines cached as `track_<key>_<year>.json`. Badminton Chinese
  names are fetched from this repo's raw `providers/badminton_names_zh.yaml` (cached 1 day).
- BWF does NOT block Apple's URL stack (tested with URLSession), unlike urllib/curl/Node.
- `Sports Tracker.js` — the widget: `CONFIG` at top (mirror of config.yaml); widget parameter
  `f1|nhl|badminton|empty`; families small / medium / large / accessory*. NHL logos are swapped
  to ESPN PNGs (`ESPN_NHL` code map). Tap → `scriptable:///run/...?view=detail` → WebView detail
  page (native `<details>` for the candidate lists). Running it in the app shows a preview menu.
- Install/update: `./ios/install.sh` copies both files to
  `~/Library/Mobile Documents/iCloud~dk~simonbs~Scriptable/Documents`.
- Testing without a phone (`ios/dev/`, Node = Übersicht's bundled `node-arm64`):
  `node ios/dev/test.js` runs `Sports Data.js` with Scriptable shims (BWF via `cffi.py`, since
  Node is blocked) → `ios/dev/out/data.json`, compare with the Mac's data.json;
  `node ios/dev/widgetmock.js` renders every widget size + the detail page to `ios/dev/out/www/`.
  NHL detail/live (`nhlDetail`, `nhlLive`), NHL standings tables (`nhlSport`, detail page: tap the
  rank) and badminton match detail (`dayRow`, `matchDetail`) are ported to iOS. iOS widgets: NHL matchup has a DrawContext rink as stack `backgroundImage`, last game
  is a scoreboard capsule; badminton uses `COURT_GREEN` + gold ranks. The detail page mirrors the
  desktop NHL card and badminton card (timeline path, court board, `scoreChartSVG`, stats), toggled by `gd(id)`.
- Widget runs call `load(CONFIG, { lite: true })`: `LITE` skips detail-only data (NHL landing,
  BWF h2h/match + draw paths + top-500 ranks, F1 tables — keeps previous tables, fetches only
  next_round). A full run (detail page, `force: true`) fetches everything. A widget run that runs
  out of memory/time is killed silently and iOS keeps the previous snapshot — keep widget work lean.
- iOS live NHL: only the detail page shows the live score (full run on open, clock ticks every
  second, PP/EN pill). Widgets show NO live score — just start time + "● LIVE" — because iOS
  throttles widget refreshes (asked for 1 min, got 5–15+ min; frozen scores looked broken, and
  per-minute full refreshes got the large widget killed). Widgets refresh every `REFRESH_MIN`.
  Widget background images (`bandsBackground`, `rinkImage`) render at 1x to save memory.
  Desktop PP/EN: amber "PP m:ss" pill counting down under the team; strength in the centre line.
- NHL widget matchup: equal fixed-width team columns + every middle row centred with spacers
  (a vstack's own centring was not reliable on device). Scriptable stacks only have
  top/center/bottomAlignContent — no left/right (a `rightAlignContent()` call crashed the widget).
- After installing, iOS keeps showing each home-screen widget's old snapshot until it refreshes
  (each widget separately; re-pick the script in Edit Widget to force it).
- F1 on iOS mirrors the desktop racing style. Widgets can't slant text, so they use
  `raceFont()` (HelveticaNeue-CondensedBlack) upright, and draw the slanted number plate
  (`plateImage`) and start lights (`lightsImage`) with DrawContext. The detail page (HTML) uses the same CSS as the
  desktop, including the timing-tower tables toggled by tapping LATEST / STANDINGS (`tbl()`).
  `Sports Data.js` has `f1Sport()` (= Python `fetch_sport`) for `tables` + `next_round`.
- Large widget = three full-bleed colour bands; medium F1 has the chequered strip. Bands, the
  left→right gradients and the chequered strip are painted into ONE `backgroundImage`
  (`bandsBackground`), which iOS stretches to the real widget size — never use fixed-width
  images/stacks: `largeSize()` (screen-size table, fallback ≈ 0.86×/0.9× screen width) did not
  match the user's phone exactly. Content stacks are transparent, width 0 (stretch), heights
  split by `share`. Gradient strips are opaque (alpha pre-mixed) so their overlaps don't seam.
- Widget memory is tight: no large images (flags are emoji via `flag()`, NHL logos via ESPN's
  96 px resizer), the BWF top-500 rank map is cached daily, and `load()` uses a 90 s lock so
  only one widget fetches at a time. Widget errors render as text instead of a blank widget.
