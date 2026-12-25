# Desktop widget (`widget/sports-tracker.widget/index.jsx`)

Read this before touching the Übersicht widget. Sport card details are in the sport's own doc.

## Layout and behaviour
- Widget layout: `F1Card` (Box Box style: flag, countdown, session strip, driver rows
  in team colour) for sport id `f1`; every other sport uses the generic `H2HCard`
  (Apple Sports style: matchup with logos for `next`, score row or per-game board for `last`).
- Themes: F1 card gradient = the two drivers' team colours (Ferrari red → Red Bull blue);
  H2H cards use the subject `color` (Sharks teal; two or more: blend of the first two). NHL accents are
  the CSS variables `--ac` / `--ac-rgb`, a light tint of each team's colour (`accentVars`).
- Widget: refreshes every 15 s (just `cat`; keeps live scores fresh), highlights events that are live or
  started < 24 h ago (date-only: date == today in the display time zone) with an amber tint +
  "Last 24h"/"Today"/"Live" pill; title shortening ("Grand Prix" → "GP", drop year,
  drop leading all-caps sponsor words) is display-only.
- Images that fail to load are hidden and retried (`hideBroken` / `showLoaded`); before, one failure (e.g. right
  after wake, network still down) hid a logo until Übersicht restarted.
- Sport picker: the chips above the cards (`Picker`) show/hide each sport; at least one stays on.
  Hidden ids are saved in localStorage `sports-tracker-hidden` (new sports default to visible).
  Display only: data for hidden sports is still fetched.
- Follow panel ("＋ 关注", class `Follow`): pick up to 6 teams/players per sport from `catalog.json` (all F1
  drivers in the standings, all NHL teams, BWF top 100 per event), by group or search.
  Saving runs `fetch.py --select <sport>=<key>,<key> ...` in the runtime folder: it writes
  `selection.json` and refetches only the changed sports (3–12 s each), then the widget re-reads the data.
  - No picks ("不关注这个项目") turns the sport off: `[]` in `selection.json`, not fetched, no card or chip, and
    gone from the phone too. `data.json` still lists it with empty `subjects`, so the panel can turn it on again.
    At least one sport must stay on. The chips above only hide a card on this Mac.
  - `selection.json` survives `install.sh`; delete it to return to the `config.yaml` defaults.
  - `catalog.json` is rebuilt daily after a full run (`--catalog` forces it). Picks use the catalog's
    current copy of a subject, so e.g. a new car number is followed. Config subjects keep their own
    names and ids in it.
  - A full run that overlaps a change of picks drops its result; the `--select` run writes instead.
  - Saving also copies the followed subjects to the iPhone widget (`--sync-phone`, see `docs/ios.md`).
- Widget auto-collapse: a card collapses to one line unless something is live, starts
  within 48 h, or finished in the last 24 h. The chevron toggles; the manual choice is kept
  (localStorage `sports-tracker-fold`) until the automatic state flips.
- Position: drag any card header; offset saved in localStorage key `sports-tracker-pos`
  and applied as a transform on `[data-root]`; double-click a header resets it.
  `[data-root]` is capped at the screen height below its offset (`applyPos`: max-height
  calc(100vh − 20px − y)) and scrolls (hidden scrollbar); the element survives re-renders, so the
  scroll position is kept across the 15 s refresh.
  `clampPos` keeps the offset on the current screen (an offset of x −1532 saved on a wider /
  second display once put the whole widget off the 1512-pt laptop screen).

## Previewing and debugging
- Übersicht must be running for the desktop widget: it lives in /Applications and needs
  "Launch Übersicht when I login" ticked (the user's setting). The launchd data job is separate.
- The desktop window sometimes keeps the old widget after an edit although its server already has
  the new code (compare `http://127.0.0.1:41416/widgets/sports-tracker-widget-index-jsx`). Quit and
  reopen Übersicht.
- Compile errors: GET `http://127.0.0.1:41416/state/` and read `widgets[...].error`.
- The in-app browser pane throttles hidden tabs, so a preview may stay blank until the
  next 60 s refresh — not a widget bug.
- Visual check without screen access: open http://127.0.0.1:41416/ (Übersicht's
  own server) in a browser; it renders the same widgets (no wallpaper/blur).
- Übersicht compiles JSX to a global `html(...)`; never define a global named `html`
  when debugging in its page. Hidden browser panes may never render the widget
  (no rAF) — serialize `require('sports-tracker-widget-index-jsx').render({output})`
  into the widget div to preview instead.
- To test the widget build without touching the running app: start Übersicht's
  bundled `node-arm64 server.js -d widget -p 41500 -s <tmp>` and GET `/state/`.
