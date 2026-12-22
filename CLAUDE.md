# Sports tracker widget

Desktop widget (Übersicht) and iPhone widget (Scriptable) tracking followed F1 drivers, an NHL team
and BWF players. Data layer and display layer are separate: on the Mac `fetch.py` writes `data.json`
and the widget only reads it; the phone runs its own JS port of the data layer with the same schema.

## Details live in docs/ — read the one you need before changing that area
| Doc | Covers |
|---|---|
| `docs/f1.md` | F1 sources and fallback order, live timing, tables, provisional standings, card |
| `docs/nhl.md` | NHL live scores and clock, standings, rank change, card |
| `docs/badminton.md` | BWF endpoints, next match / draw path, live score, names and flags, card |
| `docs/desktop.md` | Übersicht widget behaviour, previewing, debugging |
| `docs/ios.md` | Scriptable widget and detail page, lite vs full runs, memory limits, Node test harness |
| `docs/data-schema.md` | `data.json` schema |

Put new details in the matching doc, not here; correct outdated lines instead of adding a second version.

## Working rules
- Show the result first; commit and push only when the user asks.
- A change to data or display usually applies to both the desktop and iOS: keep them in sync.
- Code comments in concise English.
- Avoid `??` / `?.` in index.jsx — Übersicht 1.6 bundles an old Babel.

## Layout
- `config.yaml` — default followed subjects, display order, timezone; picks made in the desktop
  widget (`selection.json`, runtime folder only) replace a sport's subjects and are synced to the
  phone, see `docs/desktop.md`, `docs/ios.md`
- `fetch.py` — runs every provider, stale fallback, atomic write of `data.json`
- `providers/<sport>.py` — one module per sport, each exposes
  `fetch_subject(subject_cfg) -> {"ranking", "next", "last"}` and raises on failure;
  optionally `fetch_sport(sport_cfg) -> dict` merged into the sport entry (F1, NHL, badminton: `tables`);
  `subject_key(cfg)` and `catalog(defaults)` list what the follow panel can pick
- `providers/common.py` — `get_json` (urllib, cached per run), `event()`/`result()` builders
- `widget/sports-tracker.widget/index.jsx` — Übersicht widget (display only)
- `launchd/install.sh` + `*.plist.template` — scheduled jobs: `com.adaxu.sports-tracker`
  (full snapshot, every 30 min) and `com.adaxu.sports-tracker.live` (`fetch.py --live`, every 20 s)
- Run manually: `.venv/bin/python fetch.py` (Python 3.9, deps in `requirements.txt`: PyYAML, curl_cffi).
  Writes the project's own `data.json` (dev copy; the widget does not read it).

## Deployment
| Changed | Do |
|---|---|
| `fetch.py`, `providers/`, `config.yaml` | `./launchd/install.sh` (also triggers a full run) |
| `widget/` | nothing, applies immediately (if not: restart Übersicht) |
| `ios/` | `./ios/install.sh` (iCloud → phone) |

macOS TCC blocks launchd jobs from reading `~/Documents`, so the scheduled job
runs from a runtime copy:
- `./launchd/install.sh` copies `fetch.py`, `providers/`, `config.yaml` to
  `~/Library/Application Support/sports-tracker/`, creates its own `.venv` there,
  writes `~/Library/LaunchAgents/com.adaxu.sports-tracker.plist` and loads it
  (RunAtLoad + every 1800 s). **Re-run it after any change to fetch.py, providers or config.yaml.**
- Runtime writes `~/Library/Application Support/sports-tracker/data.json` and
  `logs/fetch.log` (one line per run), `logs/fetch.err.log` (tracebacks).
- The widget reads that runtime `data.json` (`DATA` in index.jsx, `$HOME`-relative so the repo is portable).
- Übersicht does not follow symlinks, so its Widgets Folder preference points at
  this project's `widget/` folder; widget edits apply immediately.
- Uninstall: `./launchd/install.sh remove`. Status: `launchctl print gui/$(id -u)/com.adaxu.sports-tracker`.

## Data layer rules
- Stale fallback is per subject: on any exception the subject keeps the previous
  `ranking/next/last`, sets `stale: true`, `error`, and keeps the old `updated_at`.
- `get_json` / BWF `_get` are `lru_cache`d, so shared calls (standings, calendar) run once per run.
- `data.json` is written via temp file + rename; readers never see partial JSON.
- A full run takes ~15 s (BWF is the slow part).
- Full runs first wait up to 120 s for DNS (`wait_for_network`): a run right after the Mac wakes
  used to start before the network was back, fail every source ("8 failed") and leave everything
  stale for 30 min. If still offline it fetches anyway (stale fallback). The live job does not wait.
- A scheduled event whose start time has passed but is not live yet (NHL "PRE", delays) shows
  "Starting soon" / "即将开始", not "started". The live job ignores PRE and updates once LIVE.
- The live job (`fetch.py --live`) calls providers' optional `refresh_live(cfg, subject)` and
  `refresh_live_sport(sport_cfg, entry)`, only makes requests around a game, and writes only on change.
  It drops its update if `data.json` changed since it was read (else it would undo a full run).
- The Mac often sleeps through the 30-min runs; short wake windows still run the live job.
- `extra_outputs` in config (optional, none set): best-effort extra copies of data.json.
  Not needed by the iOS widget, which fetches on the phone.
