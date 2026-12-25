// Übersicht widget: renders data.json written by fetch.py.
// Display-only: local times, countdowns and highlights are computed here from UTC.
// Style: macOS-widget cards; F1 in Box Box style, head-to-head in Apple Sports style.
// Drag any card header to move the widget; double-click a header to reset.
// Cards with nothing within 48 h collapse to one line; the chevron toggles them.

import { React, run } from "uebersicht";

// Written by the launchd runtime copy (see launchd/install.sh).
// $HOME is expanded by the shell that runs `command`.
const RUNTIME = "$HOME/Library/Application Support/sports-tracker";
const DATA = `${RUNTIME}/data.json`;

export const command = `cat "${DATA}"`;
export const refreshFrequency = 15 * 1000; // re-read often: cheap local cat, keeps live scores fresh

const DAY = 24 * 3600 * 1000;
const AMBER = "#ffb340";
const LIVE_RED = "#ff453a";
const TEAL = "#5fd3da"; // light Sharks teal; default accent (--ac) of the NHL card
const SECTOR_COLORS = ["#ff3b4f", "#3aa0ff", "#ffd23f"]; // S1 / S2 / S3, F1 TV style
const ACTIVE_WINDOW = 48 * 3600 * 1000; // card expands when an event is this close
const ZH_SPORTS = ["badminton"]; // sports rendered in Chinese

export const className = `
  top: 10px;
  right: 14px;
  width: 344px;
  font-family: -apple-system, "SF Pro Text", "PingFang SC", "Helvetica Neue", sans-serif;
  font-variant-numeric: tabular-nums;
  color: #fff;
  -webkit-font-smoothing: antialiased;
  user-select: none;

  --ac: ${TEAL};
  --ac-rgb: 95, 211, 218;

  * { box-sizing: border-box; }
  [data-root] { overflow-y: auto; overscroll-behavior: contain; border-radius: 22px; scrollbar-width: none; }
  [data-root]::-webkit-scrollbar { display: none; }
  img { display: block; -webkit-user-drag: none; }

  .card {
    margin-bottom: 10px;
    padding: 13px 14px 12px;
    border-radius: 22px;
    background: rgba(30, 30, 34, 0.58);
    -webkit-backdrop-filter: blur(30px) saturate(170%);
    box-shadow: inset 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 8px 24px rgba(0, 0, 0, 0.18);
  }
  .card-h {
    display: flex; align-items: center; justify-content: space-between;
    font-size: 10px; font-weight: 700; letter-spacing: 0.09em;
    color: rgba(255, 255, 255, 0.55); text-transform: uppercase;
    margin: -4px -4px 5px; padding: 4px 4px; border-radius: 8px;
    cursor: grab;
  }
  .card-h:active { cursor: grabbing; }
  .dim { color: rgba(255, 255, 255, 0.55); }
  .faint { color: rgba(255, 255, 255, 0.36); }
  .pill {
    display: inline-block; padding: 1px 6px; border-radius: 6px;
    font-size: 9px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase;
  }
  .pill.live { background: ${LIVE_RED}; color: #fff; }
  .pill.recent { background: rgba(255, 179, 64, 0.2); color: ${AMBER}; }
  .stale { margin-top: 6px; font-size: 10px; color: ${AMBER}; }
  .ellipsis { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .hot { background: rgba(255, 179, 64, 0.1); box-shadow: inset 0 0 0 0.5px rgba(255, 179, 64, 0.4); }

  /* ---- F1: racing style (condensed italic type, start lights, livery slants) ---- */
  .f1x {
    font-family: "HelveticaNeue-CondensedBlack", "Helvetica Neue Condensed Black", "Helvetica Neue", sans-serif;
    font-weight: 900; font-style: italic; letter-spacing: 0.01em;
  }
  .card.f1 { position: relative; overflow: hidden; padding-top: 16px; }
  .card.f1::before { /* chequered strip */
    content: ""; position: absolute; left: 0; right: 0; top: 0; height: 5px; opacity: 0.55;
    background: repeating-conic-gradient(#fff 0 25%, #111 0 50%) 0 0 / 6px 6px;
  }
  .f1-logo { color: #ff2a1f; font-size: 14px; letter-spacing: 0; margin-right: 6px; text-transform: none; }
  .f1-round { font-size: 10px; padding: 1px 6px; border-radius: 3px; background: rgba(255, 255, 255, 0.14); color: #fff; letter-spacing: 0.04em; }
  .gp { display: flex; align-items: center; gap: 9px; }
  .gp .flag { width: 30px; height: 20px; border-radius: 3px; object-fit: cover; box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.25); }
  .gp-name { font-size: 19px; line-height: 1; text-transform: uppercase; }
  .gp-loc { font-size: 11px; margin-top: 3px; }
  .count {
    display: flex; align-items: flex-end; justify-content: space-between;
    margin: 11px 0 10px; padding: 9px 12px; border-radius: 12px;
    background: rgba(0, 0, 0, 0.32); box-shadow: inset 3px 0 0 #ff2a1f;
  }
  .count-label { display: flex; align-items: center; gap: 8px; font-size: 10px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
  .count-label b { color: #fff; }
  .lights { display: flex; gap: 3px; padding: 3px 5px; border-radius: 4px; background: #0b0b0d; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.12); }
  .lights i { width: 7px; height: 7px; border-radius: 50%; background: #5a1c1c; box-shadow: inset 0 0 0 1px rgba(255, 120, 120, 0.25); }
  .lights i.on { background: #ff2a1f; box-shadow: 0 0 6px #ff2a1f; }
  .lights-out { color: #30d158; font-size: 10px; }
  .digits { display: flex; align-items: flex-start; gap: 4px; margin-top: 4px; }
  .digit { text-align: center; }
  .digit .n { font-size: 34px; line-height: 0.95; }
  .digit .u { font-size: 8px; font-weight: 700; letter-spacing: 0.12em; color: rgba(255, 255, 255, 0.45); margin-top: 3px; }
  .digits .sep { font-size: 26px; line-height: 1; color: rgba(255, 255, 255, 0.3); }
  .count-when { text-align: right; font-size: 11px; line-height: 1.35; }
  .count-when .t { font-size: 18px; color: #fff; }
  .strip { display: flex; margin: 0 2px 10px; gap: 4px; }
  .sess { flex: 1; text-align: center; padding: 5px 0 4px; border-radius: 3px; transform: skewX(-12deg); background: rgba(255, 255, 255, 0.07); }
  .sess > * { transform: skewX(12deg); }
  .sess .nm { font-size: 11px; }
  .sess .dt { font-size: 9px; color: rgba(255, 255, 255, 0.6); margin-top: 1px; }
  .sess.done { opacity: 0.4; }
  .sess.next .dt { color: #fff; }
  .sess.live { background: ${LIVE_RED}; }
  .driver {
    display: flex; align-items: center; gap: 10px;
    padding: 6px 8px 6px 6px; border-radius: 10px;
  }
  .driver + .driver { margin-top: 5px; }
  .driver { position: relative; overflow: hidden; }
  .driver > :not(.tlogo) { position: relative; z-index: 1; }
  .driver .tlogo { position: absolute; left: 46%; top: 50%; height: 150%; transform: translate(-50%, -50%) rotate(-8deg); opacity: 0.2; pointer-events: none; }
  .driver .num { flex: none; width: 36px; text-align: center; font-size: 25px; line-height: 1; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45); }
  .driver .who { flex: 1; min-width: 0; }
  .driver .code { font-size: 19px; line-height: 1; }
  .driver .meta { font-size: 10px; margin-top: 2px; }
  .driver .wk { font-size: 9px; margin-top: 2px; color: rgba(255, 255, 255, 0.75); }
  .driver .stat { width: 62px; text-align: right; }
  .driver .stat .k { font-size: 8px; font-weight: 700; letter-spacing: 0.08em; color: rgba(255, 255, 255, 0.45); }
  .driver .stat .v { font-size: 22px; line-height: 1.05; }
  .driver .stat .s { font-size: 9px; color: rgba(255, 255, 255, 0.5); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .driver .stat.click { cursor: pointer; border-radius: 6px; padding: 1px 3px; margin: -1px -3px; }
  .driver .stat.click:hover { background: rgba(255, 255, 255, 0.1); }
  .driver .stat.click .k { border-bottom: 1px dotted rgba(255, 255, 255, 0.35); }
  /* timing-tower tables */
  .f1t { display: none; margin-top: 7px; border-radius: 10px; overflow: hidden; background: rgba(0, 0, 0, 0.42); }
  .f1t.open { display: block; }
  .f1t-h {
    display: flex; justify-content: space-between; align-items: baseline;
    padding: 6px 8px 5px 14px; position: relative; background: rgba(255, 255, 255, 0.06);
  }
  .f1t-h::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 6px;
    background: repeating-conic-gradient(#fff 0 25%, #111 0 50%) 0 0 / 6px 6px; opacity: 0.6; }
  .f1t-h b { font-size: 13px; text-transform: uppercase; }
  .f1t-h span { font-size: 9px; color: rgba(255, 255, 255, 0.45); }
  .f1t-body { padding: 3px 0 4px; }
  .f1t-r { display: flex; align-items: center; gap: 6px; height: 16px; padding: 0 8px; font-size: 10px; color: rgba(255, 255, 255, 0.8); }
  .f1t-r:nth-child(even) { background: rgba(255, 255, 255, 0.035); }
  .f1t-r.me { color: #fff; background: rgba(255, 255, 255, 0.13); }
  .f1t-r .p { width: 18px; text-align: right; font-size: 11px; color: rgba(255, 255, 255, 0.55); }
  .f1t-r.me .p { color: #fff; }
  .f1t-r .c { width: 4px; height: 11px; border-radius: 1px; transform: skewX(-12deg); }
  .f1t-r .cd { width: 30px; font-size: 12px; }
  .f1t-r .tm { flex: 1; min-width: 0; color: rgba(255, 255, 255, 0.45); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .f1t-r .v { text-align: right; white-space: nowrap; font-family: "SF Mono", Menlo, monospace; font-size: 9.5px; }
  .f1t-r .cg { width: 22px; text-align: right; }
  .f1t.live { display: block; }
  .f1t.live .f1t-h .fin { font-size: 9px; padding: 1px 5px; border-radius: 3px; background: rgba(255, 255, 255, 0.85); color: #111; font-style: normal; vertical-align: 1px; }
  .f1t.live .f1t-h .age { margin-left: auto; margin-right: 8px; font-size: 9px; color: #ffb340; }
  .f1t.live .flag { margin-left: 6px; padding: 1px 6px; border-radius: 3px; font-size: 9px; font-style: normal; letter-spacing: 0.04em; vertical-align: 1px; animation: f1flag 1.2s ease-in-out infinite; }
  .f1t.live .flag.yel { background: #ffd400; color: #111; }
  .f1t.live .flag.red { background: #ff2a1f; color: #fff; }
  @keyframes f1flag { 50% { opacity: 0.55; } }
  .f1t.live .f1t-h b .dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: #ff453a; box-shadow: 0 0 6px #ff453a; vertical-align: 2px; }
  .f1t-r.out { opacity: 0.4; }
  .f1t-r .pit { font-size: 8px; font-weight: 800; padding: 0 4px; border-radius: 3px; background: rgba(255, 255, 255, 0.85); color: #111; }
  .stat .k .lv { color: #ff453a; }
  .f1t-r .tyre { flex: none; width: 10px; text-align: center; font-size: 10px; font-weight: 900; font-family: -apple-system, sans-serif; }
  .f1t-r .cg .chg { margin-left: 0; font-size: 8px; font-style: normal; }
  .f1t-r .cg .chg.same { color: rgba(255, 255, 255, 0.25); }
  .stat .v .chg { font-size: 9px; font-style: normal; vertical-align: 3px; }
  .f1t-r .x { min-width: 38px; text-align: right; color: rgba(255, 255, 255, 0.45); font-family: "SF Mono", Menlo, monospace; font-size: 9px; }

  /* ---- head-to-head (NHL, badminton) ---- */
  .subj + .subj { margin-top: 12px; padding-top: 11px; border-top: 0.5px solid rgba(255, 255, 255, 0.12); }
  .subj-h { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
  .subj-h .logo { width: 22px; height: 22px; object-fit: contain; }
  .subj-h .logo.flag { width: 20px; height: 14px; border-radius: 3px; object-fit: cover; }
  .subj-h .nm { flex: 1; min-width: 0; font-size: 13px; font-weight: 700; }
  .rank { font-size: 10px; font-weight: 700; letter-spacing: 0.04em; color: rgba(255, 255, 255, 0.6); white-space: nowrap; }
  .rank b { color: #fff; font-size: 12px; }
  .matchup {
    display: flex; align-items: center; justify-content: space-between;
    padding: 8px 10px; border-radius: 14px; background: rgba(0, 0, 0, 0.2);
  }
  .team { width: 70px; text-align: center; }
  .team img { width: 36px; height: 36px; margin: 0 auto 3px; object-fit: contain; }
  .team img.flag { width: 30px; height: 20px; border-radius: 4px; object-fit: cover; margin: 8px auto 6px; }
  .team .ab { font-size: 12px; font-weight: 800; letter-spacing: 0.03em; }
  .mid { flex: 1; text-align: center; min-width: 0; }
  .mid .big { font-size: 20px; font-weight: 700; letter-spacing: -0.02em; }
  .mid .sm { font-size: 10px; margin-top: 2px; }
  .row-h {
    display: flex; justify-content: space-between; align-items: center; gap: 8px;
    font-size: 9px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;
    color: rgba(255, 255, 255, 0.45); margin: 9px 0 4px;
  }
  .score-row { display: flex; align-items: center; gap: 7px; font-size: 12px; padding: 5px 8px; border-radius: 10px; }
  .score-row img { width: 18px; height: 18px; object-fit: contain; }
  .score-row .s { font-size: 15px; font-weight: 700; min-width: 12px; text-align: center; }
  .score-row .lose { color: rgba(255, 255, 255, 0.4); }
  .score-row .gap { flex: 1; }
  .wl { font-size: 9px; font-weight: 800; padding: 2px 5px; border-radius: 5px; }
  .wl.win { background: rgba(48, 209, 88, 0.2); color: #30d158; }
  .wl.loss { background: rgba(255, 69, 58, 0.2); color: #ff6961; }
  .board { padding: 4px 8px; border-radius: 10px; }
  .board-r { display: flex; align-items: center; gap: 7px; height: 21px; font-size: 12px; }
  .board-r img { width: 17px; height: 12px; border-radius: 2px; object-fit: cover; }
  .board-r .nm { flex: 1; min-width: 0; }
  .board-r .g { width: 22px; text-align: right; font-size: 13px; font-weight: 600; }
  .board-r .tri { width: 8px; font-size: 8px; color: #fff; }
  .board-r.lose { color: rgba(255, 255, 255, 0.45); }
  .board-r .g.w { color: #fff; font-weight: 800; }
  .board-r .g.l { color: rgba(255, 255, 255, 0.4); }
  .line { display: flex; align-items: center; gap: 7px; font-size: 12px; padding: 4px 8px; border-radius: 10px; }
  .line img { width: 17px; height: 12px; border-radius: 2px; object-fit: cover; }
  .line .t { flex: 1; min-width: 0; }
  .err { padding: 12px; font-size: 12px; color: ${LIVE_RED}; }

  /* ---- NHL: ice-sheet matchup, scoreboard capsule, game detail ---- */
  .matchup.rink {
    position: relative; overflow: hidden; border-radius: 16px; padding: 10px 10px 9px;
    background: linear-gradient(180deg, rgba(225, 245, 255, 0.09), rgba(225, 245, 255, 0.02));
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.13);
  }
  .matchup.rink > * { position: relative; z-index: 1; }
  .matchup.rink .rink-lines { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; }
  .matchup.rink .team img { width: 38px; height: 38px; }
  .matchup.rink .team .ab { font-size: 13px; }
  .matchup.rink .team .rec { font-size: 10px; margin-top: 1px; }
  .streak { display: inline-block; margin-top: 3px; padding: 0 5px; border-radius: 4px; font-size: 9px; font-weight: 800; }
  .streak.W { background: rgba(48, 209, 88, 0.18); color: #30d158; }
  .streak.L, .streak.OT { background: rgba(255, 69, 58, 0.18); color: #ff6961; }
  .matchup.rink .mid .big { font-size: 22px; font-weight: 600; }
  .matchup.live { cursor: pointer; }
  .live-score { font-size: 28px; font-weight: 700; letter-spacing: 0.02em; }
  .srv { display: inline-block; width: 6px; height: 6px; margin-left: 5px; border-radius: 50%; background: #ffd76a; vertical-align: 2px; box-shadow: 0 0 5px #ffd76a; }
  .live-score i { font-style: normal; color: rgba(255, 255, 255, 0.35); margin: 0 6px; }
  .live-state { display: inline-flex; align-items: center; gap: 5px; font-size: 10px; font-weight: 700; color: #ff6961; }
  .live-state .dot { width: 6px; height: 6px; border-radius: 50%; background: #ff453a; box-shadow: 0 0 0 3px rgba(255, 69, 58, 0.25); }
  .live-sog { font-size: 9px; color: rgba(255, 255, 255, 0.45); margin-top: 2px; }
  .pp {
    display: inline-flex; align-items: center; gap: 4px; margin-top: 3px; padding: 1px 6px; border-radius: 5px;
    font-size: 9px; font-weight: 800; background: rgba(255, 179, 64, 0.22); color: #ffb340;
    box-shadow: inset 0 0 0 0.5px rgba(255, 179, 64, 0.5);
  }
  .pp span { font-weight: 700; font-variant-numeric: tabular-nums; }
  .sb {
    display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 12px; cursor: pointer;
    background: rgba(0, 0, 0, 0.3); box-shadow: inset 0 0 0 0.5px rgba(255, 255, 255, 0.1);
  }
  .sb:hover { background: rgba(0, 0, 0, 0.38); }
  .sb img { width: 22px; height: 22px; object-fit: contain; }
  .sb .side { display: flex; align-items: center; gap: 6px; flex: 1; min-width: 0; }
  .sb .side.home { justify-content: flex-end; }
  .sb .ab { font-size: 12px; font-weight: 700; letter-spacing: 0.03em; }
  .sb .pts { font-size: 22px; font-weight: 700; min-width: 16px; text-align: center; }
  .sb .lose { opacity: 0.42; }
  .sb .mid { flex: none; text-align: center; min-width: 58px; }
  .sb .fin { display: inline-block; padding: 1px 6px; border-radius: 5px; font-size: 9px; font-weight: 800; letter-spacing: 0.06em; background: rgba(255, 255, 255, 0.12); }
  .sb .when { font-size: 9px; color: rgba(255, 255, 255, 0.45); margin-top: 2px; }
  .sb .tog { font-size: 9px; color: rgba(255, 255, 255, 0.4); transition: transform 0.2s; }
  .gd { display: none; margin-top: 6px; padding: 9px 10px 8px; border-radius: 12px; background: rgba(0, 0, 0, 0.26); }
  .gd.open { display: block; }
  .gd-h { display: flex; align-items: center; gap: 8px; margin: 9px 0 4px; font-size: 9px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: rgba(255, 255, 255, 0.5); }
  .gd-h::after { content: ""; flex: 1; height: 0.5px; background: rgba(255, 255, 255, 0.12); }
  .gd-h:first-child { margin-top: 0; }
  .gd-h em { font-style: normal; font-weight: 400; letter-spacing: 0; text-transform: none; color: rgba(255, 255, 255, 0.32); }
  .sog { display: flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 700; }
  .sog .bar { flex: 1; height: 6px; border-radius: 3px; overflow: hidden; display: flex; gap: 2px; }
  .sog .bar i { display: block; height: 100%; border-radius: 3px; }
  .goal { display: flex; align-items: flex-start; gap: 7px; padding: 4px 0; }
  .goal .t { flex: none; width: 36px; text-align: center; padding: 1px 0; border-radius: 5px; font-size: 10px; line-height: 14px; background: rgba(255, 255, 255, 0.07); color: rgba(255, 255, 255, 0.7); }
  .goal img { width: 16px; height: 16px; margin-top: 0; object-fit: contain; }
  .goal .who { flex: 1; min-width: 0; font-size: 12px; line-height: 16px; }
  .goal .who b { font-weight: 600; }
  .goal .who i { font-style: normal; color: rgba(255, 255, 255, 0.4); }
  .goal .ast { font-size: 10px; line-height: 13px; color: rgba(255, 255, 255, 0.42); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .goal .tag { font-size: 8px; font-weight: 800; padding: 1px 4px; border-radius: 3px; margin-left: 5px; vertical-align: 1px; background: rgba(255, 179, 64, 0.18); color: #ffb340; }
  .goal .sc { font-size: 12px; line-height: 16px; color: rgba(255, 255, 255, 0.45); }
  .goal .sc b { color: #fff; }
  .tst { display: flex; align-items: center; gap: 8px; margin: 3px 0; font-size: 11px; font-weight: 700; }
  .tst .v { width: 34px; }
  .tst .v:last-child { text-align: right; }
  .tst .mid { flex: 1; min-width: 0; }
  .tst .lb { text-align: center; font-size: 9px; font-weight: 600; color: rgba(255, 255, 255, 0.45); margin-bottom: 2px; }
  .tst .bar { display: flex; gap: 2px; height: 4px; border-radius: 2px; overflow: hidden; }
  .tst .bar i { display: block; height: 100%; border-radius: 2px; }
  .so { display: flex; align-items: center; gap: 7px; height: 20px; font-size: 11px; font-weight: 700; }
  .so img { width: 16px; height: 16px; object-fit: contain; }
  .so .att { display: flex; gap: 5px; margin-left: 4px; }
  .so .att i { width: 9px; height: 9px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px rgba(255, 255, 255, 0.3); }
  .so .att i.goal-hit { background: #30d158; box-shadow: none; }
  .so-win { font-size: 10px; color: rgba(255, 255, 255, 0.45); margin-top: 2px; }
  .stars { display: flex; gap: 6px; }
  .stars > div { flex: 1; min-width: 0; text-align: center; padding: 6px 4px 5px; border-radius: 9px; background: rgba(255, 255, 255, 0.05); }
  .stars .st { color: #ffd23f; font-size: 9px; letter-spacing: 1px; }
  .stars img { width: 18px; height: 18px; margin: 3px auto 2px; object-fit: contain; }
  .stars .nm { font-size: 10px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .stars .ln { font-size: 9px; color: rgba(255, 255, 255, 0.5); margin-top: 1px; }

  /* ---- Badminton: court-green card, bracket timeline, court board, score chart ---- */
  .card.badminton {
    background: linear-gradient(165deg, rgba(14, 112, 82, 0.72) 0%, rgba(8, 44, 34, 0.74) 60%, rgba(10, 18, 16, 0.74) 100%);
  }
  .card.badminton .card-h { color: rgba(225, 255, 240, 0.7); }
  .shuttle { width: 13px; height: 13px; margin-right: 5px; vertical-align: -2px; }
  .card.badminton .rank b { color: #ffd76a; font-size: 14px; }
  .evt { display: inline-block; margin-right: 4px; padding: 0 5px; border-radius: 4px; font-size: 9px; font-weight: 700; background: rgba(255, 255, 255, 0.12); color: #fff; letter-spacing: 0; }
  .card.badminton .path { position: relative; padding: 2px 8px 2px 18px; }
  .card.badminton .path::before { content: ""; position: absolute; left: 11px; top: 9px; bottom: 9px; width: 1.5px; background: rgba(255, 255, 255, 0.18); }
  .card.badminton .path-r { position: relative; }
  .card.badminton .path-r::before {
    content: ""; position: absolute; left: -10px; top: 6px; width: 6px; height: 6px; border-radius: 50%;
    background: #ffd76a; box-shadow: 0 0 0 2px rgba(10, 40, 30, 0.9);
  }
  .card.badminton .path-r.maybe::before { background: transparent; box-shadow: inset 0 0 0 1.5px rgba(255, 215, 106, 0.7), 0 0 0 2px rgba(10, 40, 30, 0.9); }
  .card.badminton .cands { margin-left: 40px; }
  .court {
    position: relative; overflow: hidden; cursor: pointer; padding: 6px 9px; border-radius: 10px;
    background: rgba(4, 60, 44, 0.55); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.16);
  }
  .court:hover { box-shadow: inset 0 0 0 1px rgba(255, 215, 106, 0.55); }
  .court > *:not(svg) { position: relative; z-index: 1; }
  .court .court-lines { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 0; }
  .court .board-r .g.w { color: #ffd76a; }
  .court .tog { position: absolute; right: 6px; bottom: 3px; font-size: 8px; color: rgba(255, 255, 255, 0.4); }
  .bd { display: none; margin-top: 6px; padding: 9px 10px 8px; border-radius: 12px; background: rgba(0, 0, 0, 0.28); }
  .bd.open { display: block; }
  .bd-meta { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 7px; }
  .bd-meta span { font-size: 10px; padding: 1px 7px; border-radius: 10px; background: rgba(255, 255, 255, 0.08); color: rgba(255, 255, 255, 0.75); }
  .bd-h { display: flex; align-items: center; gap: 8px; margin: 8px 0 4px; font-size: 9px; font-weight: 700; letter-spacing: 0.06em; color: rgba(255, 255, 255, 0.5); }
  .bd-h::after { content: ""; flex: 1; height: 0.5px; background: rgba(255, 255, 255, 0.12); }
  .bd-h:first-of-type { margin-top: 0; }
  .chart { display: block; width: 100%; height: 96px; }
  .legend2 { display: flex; gap: 12px; font-size: 9px; color: rgba(255, 255, 255, 0.6); margin: 3px 0 4px; }
  .legend2 i { display: inline-block; width: 10px; height: 2px; margin-right: 4px; vertical-align: 3px; border-radius: 1px; }
  .stat2 { display: flex; align-items: center; gap: 8px; height: 19px; font-size: 11px; }
  .stat2 .lbl { width: 76px; color: rgba(255, 255, 255, 0.55); font-size: 10px; }
  .stat2 .v { width: 22px; text-align: center; font-weight: 700; }
  .stat2 .bar { flex: 1; height: 5px; display: flex; gap: 2px; }
  .stat2 .bar i { display: block; height: 100%; border-radius: 3px; }
  .nopts { font-size: 10px; color: rgba(255, 255, 255, 0.4); }

  /* ---- NHL standings (division + wild card), opened from the rank ---- */
  .rank.click { cursor: pointer; padding: 1px 5px; margin: -1px -5px; border-radius: 6px; }
  .rank.click:hover { background: rgba(255, 255, 255, 0.1); }
  .rank.click b { border-bottom: 1px dotted rgba(var(--ac-rgb), 0.6); }
  .nst { display: none; margin: 2px 0 8px; padding: 8px 9px 6px; border-radius: 12px; background: rgba(0, 0, 0, 0.28); }
  .nst.open { display: block; }
  .nst-h { display: flex; justify-content: space-between; align-items: baseline; margin: 8px 0 3px; }
  .nst-h:first-child { margin-top: 0; }
  .nst-h b { font-size: 10px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: rgba(255, 255, 255, 0.75); }
  .nst-h span { font-size: 9px; color: rgba(255, 255, 255, 0.4); }
  .nst-cols { display: flex; gap: 6px; padding: 0 6px; font-size: 8px; font-weight: 700; letter-spacing: 0.06em; color: rgba(255, 255, 255, 0.35); }
  .nst-r { display: flex; align-items: center; gap: 6px; height: 19px; padding: 0 6px; border-radius: 6px; font-size: 11px; }
  .nst-r.me { background: rgba(var(--ac-rgb), 0.16); box-shadow: inset 2px 0 0 var(--ac); font-weight: 700; }
  .nst-r.cut { box-shadow: 0 1px 0 rgba(255, 69, 58, 0.55); border-radius: 6px 6px 0 0; margin-bottom: 2px; }
  .nst-r.me.cut { box-shadow: inset 2px 0 0 var(--ac), 0 1px 0 rgba(255, 69, 58, 0.55); }
  .nst-r .p, .nst-cols .p { width: 14px; text-align: right; color: rgba(255, 255, 255, 0.5); }
  .nst-r img { width: 16px; height: 16px; object-fit: contain; }
  .nst-r .ab { width: 30px; font-weight: 700; }
  .nst-r .nm, .nst-cols .nm { flex: 1; min-width: 0; color: rgba(255, 255, 255, 0.55); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nst-r.me .nm { color: #fff; }
  .nst-r .gp, .nst-cols .gp { width: 18px; text-align: right; color: rgba(255, 255, 255, 0.5); }
  .nst-r .rec, .nst-cols .rec { width: 52px; flex: none; text-align: right; white-space: nowrap; color: rgba(255, 255, 255, 0.6); }
  .nst-r .pt, .nst-cols .pt { width: 20px; text-align: right; font-weight: 700; }
  .nst-cols .ab { width: 46px; }
  .nst.bwf .nst-r img.flag { width: 16px; height: 11px; border-radius: 2px; object-fit: cover; }
  .nst.bwf .nst-r .nm { color: rgba(255, 255, 255, 0.8); }
  .nst.bwf .nst-r.me { background: rgba(255, 215, 106, 0.16); box-shadow: inset 2px 0 0 #ffd76a; }
  .nst .chgc { width: 22px; text-align: right; font-size: 9px; }
  .nst .chgc .chg { margin-left: 0; font-size: 9px; }
  .nst .chgc .chg.same { color: rgba(255, 255, 255, 0.25); }
  .nst.bwf .pts { width: 52px; text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
  .card.badminton .rank.click b { border-bottom-color: rgba(255, 215, 106, 0.6); }

  /* one table at a time, picked by the tabs */
  .nst-tabs { display: flex; gap: 2px; margin-bottom: 8px; padding: 2px; border-radius: 8px; background: rgba(255, 255, 255, 0.07); }
  .nst-tabs span { flex: 1; padding: 3px 0; border-radius: 6px; text-align: center; font-size: 10px; font-weight: 700; color: rgba(255, 255, 255, 0.5); cursor: pointer; }
  .nst-tabs span:hover { color: #fff; }
  .nst-tab { display: none; }
  ${["division", "conference", "wildcard"].map((k) => `.nst[data-tab="${k}"] .nst-tab[data-tab="${k}"] { display: block; }
  .nst[data-tab="${k}"] .nst-tabs [data-tab="${k}"] { background: rgba(var(--ac-rgb), 0.22); color: #fff; }`).join("\n  ")}
  .nst-r .in { width: 5px; flex: none; margin-right: -2px; font-size: 7px; color: var(--ac); }

  /* ---- NHL team card, opened from our team name or the next opponent ---- */
  .tlink { cursor: pointer; }
  .subj-h .nm .tlink, .team.tlink .ab span { border-bottom: 1px dotted rgba(var(--ac-rgb), 0.6); }
  .card.nhl .subj-h .nm, .team.tlink .ab { padding-bottom: 2px; } /* .ellipsis would clip the underline */
  .team.tlink { border-radius: 10px; }
  .team.tlink:hover { background: rgba(255, 255, 255, 0.08); }
  .tc { display: none; margin: 6px 0 8px; padding: 9px 10px 8px; border-radius: 12px; background: rgba(0, 0, 0, 0.28); }
  .tc.open { display: block; }
  .tc-h { display: flex; align-items: center; gap: 8px; }
  .tc-h img { width: 28px; height: 28px; object-fit: contain; }
  .tc-h .who { flex: 1; min-width: 0; }
  .tc-h .who b { display: block; font-size: 12px; }
  .tc-h .who span { font-size: 10px; color: rgba(255, 255, 255, 0.55); }
  .tc-h .streak { margin-top: 0; }
  .tc-ranks { display: flex; gap: 5px; margin-top: 7px; }
  .tc-ranks span { flex: 1; padding: 3px 0; border-radius: 7px; text-align: center; font-size: 10px; color: rgba(255, 255, 255, 0.55); background: rgba(255, 255, 255, 0.05); }
  .tc-ranks b { color: #fff; }
  .tc .gd-h { margin-top: 9px; }
  .tc-g { display: flex; align-items: center; gap: 7px; height: 21px; font-size: 11px; }
  .tc-g .d { width: 34px; font-size: 10px; color: rgba(255, 255, 255, 0.45); }
  .tc-g .at { width: 12px; text-align: center; font-size: 10px; color: rgba(255, 255, 255, 0.45); }
  .tc-g img { width: 16px; height: 16px; object-fit: contain; }
  .tc-g .op { flex: 1; font-weight: 700; }
  .tc-g .ex { font-size: 9px; color: rgba(255, 255, 255, 0.45); }
  .tc-g .sc { font-weight: 700; }
  .tc-g .wl { width: 20px; padding: 2px 0; text-align: center; }
  .tc-stats { display: flex; flex-wrap: wrap; row-gap: 6px; }
  .tc-stats div { width: 33.33%; text-align: center; font-size: 12px; font-weight: 700; }
  .tc-stats span { display: block; font-size: 9px; font-weight: 500; color: rgba(255, 255, 255, 0.45); }
  .tc-p { display: flex; align-items: center; gap: 7px; height: 18px; font-size: 11px; }
  .tc-p .nm { flex: 1; min-width: 0; font-weight: 600; }
  .tc-p .ps { width: 12px; font-size: 9px; color: rgba(255, 255, 255, 0.45); }
  .tc-p .ln { font-size: 10px; color: rgba(255, 255, 255, 0.6); }

  /* ---- sport picker: which cards are on the desktop ---- */
  /* side padding: [data-root]'s 22px rounded corner would clip the end chip */
  .pick { display: flex; gap: 5px; margin-bottom: 7px; padding: 0 13px; justify-content: flex-end; cursor: grab; }
  .pick span {
    padding: 3px 10px; border-radius: 11px; font-size: 10px; font-weight: 700; cursor: pointer;
    color: rgba(255, 255, 255, 0.5); background: rgba(30, 30, 34, 0.42);
    box-shadow: inset 0 0 0 0.5px rgba(255, 255, 255, 0.12);
  }
  .pick span:hover { color: #fff; }
  .pick span.on { color: #fff; background: rgba(90, 90, 98, 0.72); box-shadow: inset 0 0 0 0.5px rgba(255, 255, 255, 0.3); }

  /* ---- follow panel: choose the teams and players ---- */
  .pick span.add { color: rgba(255, 255, 255, 0.85); }
  .fol { padding: 11px 12px; }
  .fol-row { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 8px; }
  .fol-row > span { padding: 3px 8px; border-radius: 7px; font-size: 10px; font-weight: 700; cursor: pointer; color: rgba(255, 255, 255, 0.55); background: rgba(255, 255, 255, 0.07); }
  .fol-row > span:hover { color: #fff; }
  .fol-row > span.on { color: #fff; background: rgba(255, 255, 255, 0.24); }
  .fol-row.tabs > span { flex: 1; text-align: center; font-size: 11px; padding: 4px 0; }
  .fol-row.mine > span { color: #fff; background: rgba(48, 209, 88, 0.22); }
  .fol-row.mine > span i { font-style: normal; margin-left: 5px; color: rgba(255, 255, 255, 0.5); }
  .fol-h { margin-bottom: 4px; font-size: 9px; font-weight: 700; letter-spacing: 0.06em; color: rgba(255, 255, 255, 0.45); }
  .fol-h .none { float: right; font-weight: 500; letter-spacing: 0; border-bottom: 1px dotted rgba(255, 255, 255, 0.4); cursor: pointer; }
  .fol input {
    width: 100%; margin-bottom: 7px; padding: 5px 9px; border: 0; outline: none; border-radius: 8px;
    font: inherit; font-size: 11px; color: #fff; background: rgba(0, 0, 0, 0.3); -webkit-user-select: text; user-select: text;
  }
  .fol input::placeholder { color: rgba(255, 255, 255, 0.35); }
  .fol-list { max-height: 250px; overflow-y: auto; overscroll-behavior: contain; border-radius: 10px; background: rgba(0, 0, 0, 0.24); }
  .fol-i { display: flex; align-items: center; gap: 8px; height: 26px; padding: 0 9px; font-size: 11px; cursor: pointer; }
  .fol-i:hover { background: rgba(255, 255, 255, 0.08); }
  .fol-i img { width: 17px; height: 17px; object-fit: contain; }
  .fol-i .bar { flex: none; width: 4px; height: 13px; border-radius: 2px; }
  .fol-i .nm { flex: 1; min-width: 0; font-weight: 600; }
  .fol-i .en { margin-left: 6px; font-size: 10px; font-weight: 400; color: rgba(255, 255, 255, 0.4); }
  .fol-i .sub { flex: none; font-size: 10px; color: rgba(255, 255, 255, 0.45); }
  .fol-i .ck { flex: none; width: 11px; color: #30d158; font-weight: 800; }
  .fol-f { display: flex; align-items: center; gap: 6px; margin-top: 9px; }
  .fol-f .msg { flex: 1; font-size: 10px; color: ${AMBER}; }
  .fol-f .btn { padding: 4px 12px; border-radius: 8px; font-size: 11px; font-weight: 700; cursor: pointer; background: rgba(255, 255, 255, 0.12); }
  .fol-f .btn.go { background: #2f9e4f; }
  .fol-f .btn.off { opacity: 0.4; cursor: default; }

  /* ---- team theme: card in the team colour, accents in a light tint of it (accentVars) ---- */
  .card.nhl .mid .sm.dim, .card.nhl .rank b, .card.nhl .card-h .accent, .card.nhl .note { color: var(--ac); }
  .card.nhl .matchup { box-shadow: inset 0 -2px 0 var(--ac); }

  /* ---- extras ---- */
  .note { font-size: 10px; margin: -4px 0 7px 30px; color: rgba(255, 255, 255, 0.6); }
  .chg { font-size: 10px; font-weight: 700; margin-left: 4px; }
  .chg.up { color: #30d158; }
  .chg.down { color: #ff6961; }
  .chg.same { color: rgba(255, 255, 255, 0.35); }
  .team .rec { font-size: 9px; color: rgba(255, 255, 255, 0.6); margin-top: 1px; }
  .team .frm { font-size: 8px; color: rgba(255, 255, 255, 0.4); white-space: nowrap; }
  .gp-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .track { flex: none; }
  .track svg { display: block; overflow: visible; }
  .legend { display: flex; justify-content: flex-end; gap: 6px; font-size: 8px; font-weight: 800; margin-top: 3px; }
  .path { margin-top: 4px; padding: 3px 8px; }
  .path-r { display: flex; align-items: center; gap: 6px; height: 17px; font-size: 11px; }
  .path-r .rd { width: 42px; font-size: 9px; font-weight: 700; color: rgba(255, 255, 255, 0.45); }
  .path-r img { width: 14px; height: 14px; border-radius: 50%; object-fit: cover; }
  .path-r .nm { flex: 1; min-width: 0; }
  .path-r.maybe .nm { color: rgba(255, 255, 255, 0.6); }
  .more { cursor: pointer; border-bottom: 1px dotted rgba(255, 255, 255, 0.35); }
  .more:hover { color: #fff; }
  .cands { display: none; margin: 1px 0 4px 48px; padding: 3px 6px; border-radius: 8px; background: rgba(0, 0, 0, 0.18); }
  .cands.open { display: block; }
  .cand { display: flex; align-items: center; gap: 6px; height: 16px; font-size: 10px; color: rgba(255, 255, 255, 0.8); }
  .cand .wr { width: 30px; font-size: 9px; font-weight: 700; color: rgba(255, 255, 255, 0.5); }
  .cand img { width: 12px; height: 12px; border-radius: 50%; object-fit: cover; }
  .cand .nm { flex: 1; min-width: 0; }
  .seed { font-size: 9px; font-weight: 700; padding: 0 4px; border-radius: 4px; background: rgba(255, 255, 255, 0.12); }
  .chev {
    cursor: pointer; padding: 0 4px; margin-left: 6px; font-size: 10px;
    color: rgba(255, 255, 255, 0.55); letter-spacing: 0;
  }
  .card-h .right { display: flex; align-items: center; gap: 6px; }
  .summary { display: none; font-size: 12px; align-items: center; gap: 7px; }
  .summary .t { flex: 1; min-width: 0; }
  .summary img { width: 18px; height: 18px; object-fit: contain; }
  .summary img.flag { width: 20px; height: 14px; border-radius: 3px; object-fit: cover; }
  .card.collapsed .body { display: none; }
  .card.collapsed .summary { display: flex; }
  .card.collapsed .card-h { margin-bottom: 4px; }
  .card.collapsed { padding-bottom: 10px; }
`;

// ---------- drag to move (position saved in the widget's localStorage) ----------

const POS_KEY = "sports-tracker-pos";

// Keep the widget on this screen: an offset saved on a wider/second display (or dragged past
// the edge) would otherwise put it entirely off screen. Origin = top 10px, right 14px, 344px wide.
function clampPos(p) {
  if (typeof window === "undefined" || !window.innerWidth) return p;
  const minX = -(window.innerWidth - 14 - 344), maxY = window.innerHeight - 60;
  return { x: Math.min(14, Math.max(minX, p.x || 0)), y: Math.min(maxY, Math.max(-10, p.y || 0)) };
}

function loadPos() {
  try {
    return clampPos(JSON.parse(localStorage.getItem(POS_KEY)) || { x: 0, y: 0 });
  } catch (e) {
    return { x: 0, y: 0 };
  }
}

function savePos(p) {
  try { localStorage.setItem(POS_KEY, JSON.stringify(p)); } catch (e) { /* not persisted */ }
}

// Offset + a height cap so a long, expanded column scrolls instead of running off the screen
// (origin is top: 10px; keep 10px free at the bottom).
function applyPos(root, p) {
  root.style.transform = `translate(${p.x}px, ${p.y}px)`;
  root.style.maxHeight = `calc(100vh - ${20 + p.y}px)`;
}

function startDrag(e) {
  if (e.button !== 0) return;
  e.preventDefault();
  const root = e.currentTarget.closest("[data-root]");
  const start = loadPos();
  const sx = e.clientX, sy = e.clientY;
  let pos = start;
  const move = (ev) => {
    pos = clampPos({ x: start.x + ev.clientX - sx, y: start.y + ev.clientY - sy });
    applyPos(root, pos);
  };
  const up = () => {
    document.removeEventListener("mousemove", move);
    document.removeEventListener("mouseup", up);
    savePos(pos);
  };
  document.addEventListener("mousemove", move);
  document.addEventListener("mouseup", up);
}

function resetPos(e) {
  savePos({ x: 0, y: 0 });
  applyPos(e.currentTarget.closest("[data-root]"), { x: 0, y: 0 });
}

const Header = ({ children, style }) => (
  <div className="card-h" onMouseDown={startDrag} onDoubleClick={resetPos} style={style}>{children}</div>
);

// ---------- sport picker (hidden sports kept in localStorage; at least one stays visible) ----------

const HIDE_KEY = "sports-tracker-hidden";

function loadHidden(sports) {
  let ids = [];
  try { ids = JSON.parse(localStorage.getItem(HIDE_KEY)) || []; } catch (e) { /* show all */ }
  // Ignore a saved choice that would hide everything (e.g. after a config change).
  return sports.every((id) => ids.indexOf(id) >= 0) ? [] : ids;
}

function toggleSport(e, id, sports) {
  e.stopPropagation();
  const root = e.currentTarget.closest("[data-root]");
  const hidden = loadHidden(sports);
  const next = hidden.indexOf(id) >= 0 ? hidden.filter((x) => x !== id) : hidden.concat(id);
  if (sports.every((x) => next.indexOf(x) >= 0)) return; // keep the last one
  try { localStorage.setItem(HIDE_KEY, JSON.stringify(next)); } catch (err) { /* not persisted */ }
  // Apply now; the next render computes the same state from localStorage.
  const off = next.indexOf(id) >= 0;
  e.currentTarget.classList.toggle("on", !off);
  root.querySelector(`[data-sport="${id}"]`).style.display = off ? "none" : "block";
}

function unhideSports(ids) {
  try {
    const hidden = JSON.parse(localStorage.getItem(HIDE_KEY)) || [];
    localStorage.setItem(HIDE_KEY, JSON.stringify(hidden.filter((x) => ids.indexOf(x) < 0)));
  } catch (e) { /* nothing hidden */ }
}

const Picker = ({ sports, hidden, children }) => (
  <div className="pick" onMouseDown={startDrag}>
    {sports.map((sp) => (
      <span key={sp.id} className={hidden.indexOf(sp.id) >= 0 ? "" : "on"} onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => toggleSport(e, sp.id, sports.map((x) => x.id))}>{sp.name}</span>
    ))}
    {children}
  </div>
);

// ---------- follow panel: pick the followed teams / players per sport ----------
// Lists come from catalog.json; saving runs `fetch.py --select`, which stores the picks and
// refetches the changed sports. No picks = the sport is off, on the phone too. A class so its state survives the 15 s re-render.

const MAX_FOLLOWED = 6; // same limit as fetch.py
const followedKeys = (sp) => sp.subjects.map((s) => s.key).filter(Boolean);
const FETCH = `cd "${RUNTIME}" && .venv/bin/python fetch.py`;

class Follow extends React.Component {
  constructor(props) {
    super(props);
    this.state = { open: false, catalog: null, tab: null, group: {}, query: "", draft: {}, saving: false, msg: "" };
    this.toggleOpen = this.toggleOpen.bind(this);
    this.save = this.save.bind(this);
  }

  toggleOpen() {
    if (this.state.open) return this.setState({ open: false });
    const { sports } = this.props;
    const draft = {};
    sports.forEach((sp) => { draft[sp.id] = followedKeys(sp); });
    this.setState((st) => ({ open: true, msg: "", query: "", tab: st.tab || sports[0].id, draft: st.saving ? st.draft : draft }));
    const load = () => run(`cat "${RUNTIME}/catalog.json"`).then((out) => this.setState({ catalog: JSON.parse(out) }));
    // No list yet (first start): build it, then read again.
    return load().catch(() => run(`${FETCH} --catalog 2>> logs/fetch.err.log; echo done`).then(load))
      .catch(() => this.setState({ msg: "名单加载失败，请稍后再打开" }));
  }

  changed() {
    return this.props.sports.filter((sp) => (this.state.draft[sp.id] || []).join() !== followedKeys(sp).join());
  }

  toggle(id, key) {
    if (this.state.saving) return;
    const cur = this.state.draft[id];
    const has = cur.indexOf(key) >= 0;
    if (!has && cur.length >= MAX_FOLLOWED) return this.setState({ msg: `每个项目最多选 ${MAX_FOLLOWED} 个` });
    const next = has ? cur.filter((k) => k !== key) : cur.concat(key);
    return this.setState({ msg: "", draft: Object.assign({}, this.state.draft, { [id]: next }) });
  }

  clear(id) {
    if (!this.state.saving) this.setState({ msg: "", draft: Object.assign({}, this.state.draft, { [id]: [] }) });
  }

  save() {
    const { draft } = this.state;
    if (this.props.sports.every((sp) => !(draft[sp.id] || []).length)) { this.setState({ msg: "三个项目里至少关注一个" }); return; }
    // A sport that was off comes back visible, even if its chip was switched off earlier.
    const back = this.changed().filter((sp) => !sp.subjects.length).map((sp) => sp.id);
    const picks = this.changed().map((sp) => `${sp.id}=${this.state.draft[sp.id].join(",")}`);
    if (this.state.saving || !picks.length) return;
    if (!picks.every((p) => /^[\w=,-]+$/.test(p))) { this.setState({ msg: "保存失败" }); return; } // goes into a shell command
    this.setState({ saving: true, msg: "正在更新，大约需要 10–30 秒…" });
    run(`${FETCH} --select ${picks.join(" ")} >> logs/fetch.log 2>> logs/fetch.err.log && echo ok || echo fail`)
      .then((out) => {
        if (out.trim() !== "ok") throw new Error(out);
        unhideSports(back);
        return run(command);
      })
      .then((output) => {
        this.setState({ saving: false, open: false, msg: "" });
        this.props.dispatch({ type: "UB/COMMAND_RAN", output }); // show it now, not at the next refresh
      })
      .catch(() => this.setState({ saving: false, msg: "保存失败，请重试" }));
  }

  panel() {
    const { sports } = this.props;
    const { catalog, tab, group, query, draft, saving, msg } = this.state;
    const sport = sports.find((sp) => sp.id === tab) || sports[0];
    const items = ((catalog && catalog[sport.id]) || {}).items || [];
    const picked = draft[sport.id] || [];
    const groups = items.map((i) => i.group).filter((g, n, all) => g && all.indexOf(g) === n);
    const cur = groups.indexOf(group[sport.id]) >= 0 ? group[sport.id] : groups[0];
    const q = query.trim().toLowerCase();
    // A search looks through every group.
    const shown = items.filter((i) => (q ? `${i.name} ${i.name_zh || ""} ${i.sub} ${i.key}`.toLowerCase().indexOf(q) >= 0 : !cur || i.group === cur));
    const label = (i) => i.name_zh || i.name;
    const nameOf = (key) => {
      const i = items.find((x) => x.key === key), s = sport.subjects.find((x) => x.key === key);
      return i ? label(i) : s ? s.name : key;
    };
    const dirty = this.changed().length > 0;
    return (
      <div className="card fol">
        <div className="fol-row tabs">
          {sports.map((sp) => <span key={sp.id} className={sp.id === sport.id ? "on" : ""} onClick={() => this.setState({ tab: sp.id, query: "", msg: "" })}>{sp.name}</span>)}
        </div>
        <div className="fol-h">
          {picked.length ? `已关注 ${picked.length}/${MAX_FOLLOWED} · 点击移除` : "未关注 · Mac 和手机都不显示这个项目"}
          {picked.length > 0 && <span className="none" onClick={() => this.clear(sport.id)}>不关注这个项目</span>}
        </div>
        <div className="fol-row mine">
          {picked.map((k) => <span key={k} onClick={() => this.toggle(sport.id, k)}>{nameOf(k)}<i>✕</i></span>)}
        </div>
        <input value={query} placeholder="搜索名字" onChange={(e) => this.setState({ query: e.target.value })} />
        {groups.length > 0 && !q && (
          <div className="fol-row">
            {groups.map((g) => (
              <span key={g} className={g === cur ? "on" : ""} onClick={() => this.setState({ group: Object.assign({}, group, { [sport.id]: g }) })}>{ZH_EVENTS[g] || g}</span>
            ))}
          </div>
        )}
        <div className="fol-list" key={`${sport.id}|${cur}|${q}`}>
          {!items.length && <div className="fol-i faint">{msg ? "—" : "正在加载名单…"}</div>}
          {items.length > 0 && !shown.length && <div className="fol-i faint">没有找到</div>}
          {shown.map((i) => (
            <div className="fol-i" key={i.key} onClick={() => this.toggle(sport.id, i.key)}>
              <span className="ck">{picked.indexOf(i.key) >= 0 ? "✓" : ""}</span>
              {i.image ? <Img src={i.image} /> : i.color ? <span className="bar" style={{ background: i.color }} /> : null}
              <span className="nm ellipsis">{label(i)}{i.name_zh && <span className="en">{i.name}</span>}</span>
              <span className="sub">{q && i.group ? `${ZH_EVENTS[i.group] || i.group} ` : ""}{i.sub}</span>
            </div>
          ))}
        </div>
        <div className="fol-f">
          <span className="msg">{msg}</span>
          <span className="btn" onClick={this.toggleOpen}>{dirty && !saving ? "取消" : "关闭"}</span>
          <span className={`btn go ${dirty && !saving ? "" : "off"}`} onClick={this.save}>{saving ? "更新中" : "保存"}</span>
        </div>
      </div>
    );
  }

  render() {
    const { sports, hidden } = this.props;
    return (
      <div>
        <Picker sports={sports.filter((sp) => sp.subjects.length)} hidden={hidden}>
          <span className={`add ${this.state.open ? "on" : ""}`} onMouseDown={(e) => e.stopPropagation()} onClick={this.toggleOpen}>
            {this.state.saving ? "更新中…" : "＋ 关注"}
          </span>
        </Picker>
        {this.state.open && this.panel()}
      </div>
    );
  }
}

// ---------- auto-collapse (manual toggle remembered until the auto state flips) ----------

const FOLD_KEY = "sports-tracker-fold";

function loadFold() {
  try { return JSON.parse(localStorage.getItem(FOLD_KEY)) || {}; } catch (e) { return {}; }
}

// Something live, within the next 48 h, or finished in the last 24 h?
function isActive(sport, tz) {
  return sport.subjects.some((s) => {
    const n = s.next, l = s.last;
    if (isHot(n, tz) || isHot(l, tz)) return true;
    if (!n) return false;
    if (isDateOnly(n)) return daysFromToday(n.start, tz) <= 1;
    return Date.parse(n.start) - Date.now() < ACTIVE_WINDOW;
  });
}

function isCollapsed(sport, tz) {
  const auto = !isActive(sport, tz);
  const saved = loadFold()[sport.id];
  return saved && saved.auto === auto ? saved.collapsed : auto;
}

function toggleFold(e, sportId, auto) {
  e.stopPropagation();
  const card = e.currentTarget.closest(".card");
  const collapsed = !card.classList.contains("collapsed");
  card.classList.toggle("collapsed", collapsed);
  e.currentTarget.textContent = collapsed ? "▸" : "▾";
  const all = loadFold();
  all[sportId] = { collapsed, auto };
  try { localStorage.setItem(FOLD_KEY, JSON.stringify(all)); } catch (err) { /* not persisted */ }
}

const Chevron = ({ sport, tz, collapsed }) => (
  // Fast repeated clicks are a dblclick: keep it from reaching the header's position reset.
  <span className="chev" onMouseDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}
        onClick={(e) => toggleFold(e, sport.id, !isActive(sport, tz))}>{collapsed ? "▸" : "▾"}</span>
);

// One-line summary shown when a card is collapsed.
function Summary({ sport, tz, L, zh }) {
  // The soonest event among the followed subjects.
  const s = sport.subjects.filter((x) => x.next).sort((a, b) => Date.parse(a.next.start) - Date.parse(b.next.start))[0] || sport.subjects[0];
  const ev = s && (s.next || s.last);
  if (!ev) return <div className="summary faint">—</div>;
  const title = zh ? zhTournament(ev.title) : shortTitle(ev.title);
  return (
    <div className="summary">
      <Img src={ev.image || s.image} cls={isFlag(ev.image || s.image) ? "flag" : ""} />
      <span className="t ellipsis">{title}{ev.subtitle ? ` · ${ev.subtitle}` : ""}</span>
      <span className="dim" style={{ fontSize: 11 }}>{s.next ? countdown(ev, tz, L) : relDay(ev, tz, L)}</span>
    </div>
  );
}

// ---------- strings (en / zh) ----------

const T = {
  en: {
    today: "Today", tomorrow: "Tomorrow", yesterday: "Yesterday", locale: "en-US",
    live: "Live", liveNow: "Live now", recent: "Last 24h", started: "Starting soon", underway: "underway",
    next: "Next", last: "Last", noEntries: "No upcoming entries",
    inDays: (d) => `in ${d} days`, inDH: (d, h) => `in ${d}d ${h}h`, inHM: (h, m) => `in ${h}h ${m}m`, inM: (m) => `in ${m}m`,
    stale: (a) => `⚠ Couldn't refresh · data from ${a}`,
    ago: (h) => (h < 1 ? "<1h ago" : h < 48 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`),
  },
  zh: {
    today: "今天", tomorrow: "明天", yesterday: "昨天", locale: "zh-CN",
    live: "进行中", liveNow: "进行中", recent: "24小时内", started: "即将开始", underway: "进行中",
    next: "下一场", last: "最近一场", noEntries: "暂无报名赛事",
    inDays: (d) => `${d} 天后`, inDH: (d, h) => `${d}天${h}小时后`, inHM: (h, m) => `${h}小时${m}分后`, inM: (m) => `${m}分钟后`,
    stale: (a) => `⚠ 更新失败 · 数据来自${a}`,
    ago: (h) => (h < 1 ? "1小时内" : h < 48 ? `${h}小时前` : `${Math.floor(h / 24)}天前`),
  },
};

// Badminton terms. Tournament names match by substring of the English title.
const ZH_EVENTS = { MS: "男单", WS: "女单", MD: "男双", WD: "女双", XD: "混双" };
const ZH_ROUNDS = { F: "决赛", Final: "决赛", SF: "半决赛", QF: "1/4决赛", R16: "16强", R32: "32强", R64: "64强" };
const ZH_TOURNAMENTS = [
  ["World Tour Finals", "世界巡回赛总决赛"], ["All England", "全英公开赛"], ["Asian Games", "亚运会"],
  ["World Championships", "世锦赛"], ["Olympic", "奥运会"], ["Sudirman Cup", "苏迪曼杯"],
  ["Thomas", "汤姆斯杯"], ["Uber", "尤伯杯"], ["Asia Championships", "亚锦赛"],
  ["Malaysia Open", "马来西亚公开赛"], ["Malaysia Masters", "马来西亚大师赛"], ["India Open", "印度公开赛"],
  ["Indonesia Masters", "印尼大师赛"], ["Indonesia Open", "印尼公开赛"], ["Thailand Masters", "泰国大师赛"],
  ["Thailand Open", "泰国公开赛"], ["German Open", "德国公开赛"], ["Orleans Masters", "奥尔良大师赛"],
  ["Swiss Open", "瑞士公开赛"], ["Spain Masters", "西班牙大师赛"], ["Singapore Open", "新加坡公开赛"],
  ["Australian Open", "澳大利亚公开赛"], ["Japan Open", "日本公开赛"], ["Masters Japan", "日本大师赛"],
  ["China Open", "中国公开赛"], ["China Masters", "中国大师赛"], ["Macau Open", "澳门公开赛"],
  ["Hong Kong Open", "香港公开赛"], ["Taipei Open", "台北公开赛"], ["Korea Open", "韩国公开赛"],
  ["Korea Masters", "韩国大师赛"], ["Arctic Open", "北极公开赛"], ["Denmark Open", "丹麦公开赛"],
  ["French Open", "法国公开赛"], ["Hylo Open", "许洛公开赛"], ["HYLO Open", "许洛公开赛"],
  ["Syed Modi", "赛义德·莫迪国际赛"], ["Canada Open", "加拿大公开赛"], ["US Open", "美国公开赛"],
  ["Vietnam Open", "越南公开赛"],
];

const zhTournament = (t) => {
  const hit = ZH_TOURNAMENTS.find(([en]) => (t || "").indexOf(en) >= 0);
  return hit ? hit[1] : shortTitle(t);
};

// ---------- time helpers (tz undefined = the Mac's own time zone) ----------

const dayKey = (d, tz) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d); // YYYY-MM-DD
const isDateOnly = (ev) => ev.time_precision === "date";
const daysFromToday = (key, tz) => Math.round((Date.parse(key) - Date.parse(dayKey(new Date(), tz))) / DAY);

// "Today" / "Tomorrow" / "Sat 10/17" (or 今天 / 明天 / 周六 10/17)
function relDay(ev, tz, L) {
  const key = isDateOnly(ev) ? ev.start : dayKey(new Date(ev.start), tz);
  const diff = daysFromToday(key, tz);
  if (diff === 0) return L.today;
  if (diff === 1) return L.tomorrow;
  if (diff === -1) return L.yesterday;
  const [y, m, d] = key.split("-").map(Number);
  const wd = new Date(y, m - 1, d).toLocaleDateString(L.locale, { weekday: "short" });
  return `${wd} ${m}/${d}`;
}

const clock = (iso, tz) =>
  new Date(iso).toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" });

const weekday = (iso, tz) => new Date(iso).toLocaleDateString("en-US", { timeZone: tz, weekday: "short" });

function parts(ms) {
  const m = Math.max(0, Math.floor(ms / 60000));
  return { d: Math.floor(m / 1440), h: Math.floor((m % 1440) / 60), m: m % 60 };
}

function countdown(ev, tz, L) {
  if (ev.status === "live") return L.liveNow;
  if (isDateOnly(ev)) {
    const days = daysFromToday(ev.start, tz);
    return days > 1 ? L.inDays(days) : days === 1 ? L.tomorrow : days === 0 ? L.today : L.underway;
  }
  const ms = Date.parse(ev.start) - Date.now();
  if (ms <= 0) return L.started; // start time passed but not live yet (pre-game / delay)
  const p = parts(ms);
  return p.d ? L.inDH(p.d, p.h) : p.h ? L.inHM(p.h, p.m) : L.inM(p.m);
}

// Live, or started within the last 24 hours.
function isHot(ev, tz) {
  if (!ev) return false;
  if (ev.status === "live") return true;
  if (isDateOnly(ev)) return ev.start === dayKey(new Date(), tz);
  const age = Date.now() - Date.parse(ev.start);
  return age >= 0 && age < DAY;
}

const hoursAgo = (iso) => Math.floor((Date.now() - Date.parse(iso)) / 3600000);

// ---------- text helpers ----------

// "YONEX French Open 2026" -> "French Open"; "United States Grand Prix" -> "United States GP"
function shortTitle(t) {
  const s = (t || "").replace("Grand Prix", "GP").replace(/\s*\(.*?\)/g, "").replace(/\s20\d\d\b/, "").trim();
  const words = s.split(" ");
  let i = 0;
  while (i < words.length - 2 && /^[A-Z0-9-]{2,}$/.test(words[i])) i++; // sponsor prefixes
  return words.slice(i).join(" ");
}

// Hex colour + alpha (0-1) -> rgba(); falls back to grey.
function rgba(hex, a) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  const n = m ? parseInt(m[1], 16) : 0x888888;
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

// "r, g, b" of a hex colour, mixed with white until it is at least `min` bright (0-255).
function lighten(hex, min) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  const n = m ? parseInt(m[1], 16) : 0x888888;
  let c = [n >> 16, (n >> 8) & 255, n & 255];
  const luma = (v) => 0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2];
  for (let i = 0; i < 20 && luma(c) < min; i++) c = c.map((v) => v + (255 - v) * 0.1);
  return c.map(Math.round).join(", ");
}

// Light, readable tint of a team colour as CSS variables for the NHL accents.
function accentVars(hex) {
  if (!hex || hex.toLowerCase() === "#006d75") return { "--ac": TEAL, "--ac-rgb": "95, 211, 218" };
  const rgb = lighten(hex, 175);
  return { "--ac": `rgb(${rgb})`, "--ac-rgb": rgb };
}

const SESSION_ABBR = { "Sprint Quali": "SQ", Sprint: "SPR", Qualifying: "QUALI", Race: "RACE" };
const WEEKEND_ABBR = { "Sprint Quali": "SQ", Sprint: "SPR", Qualifying: "Q", Race: "R" };
// A failed image is hidden and retried (5 s, doubling up to 1 min): right after the Mac wakes the
// network is often still down, and the element lives on across re-renders.
function hideBroken(e) {
  const el = e.target, src = el.src;
  el.style.visibility = "hidden";
  const wait = Math.min(60, (Number(el.dataset.wait) || 2.5) * 2);
  el.dataset.wait = wait;
  setTimeout(() => {
    if (!el.isConnected || el.src !== src) return;
    el.removeAttribute("src"); // setting the same value again may not refetch
    el.src = src;
  }, wait * 1000);
}
function showLoaded(e) {
  e.target.style.visibility = "";
  delete e.target.dataset.wait;
}
// data.json "assets": inline copies of BWF flags (some remote ones get blocked at random).
let ASSETS = {};
const Img = ({ src, cls }) => (src ? <img src={ASSETS[src] || src} className={cls || ""} onError={hideBroken} onLoad={showLoaded} /> : null);

const Badge = ({ ev, tz, L }) =>
  ev && ev.status === "live" ? <span className="pill live">{L.live}</span>
  : isHot(ev, tz) ? <span className="pill recent">{ev.status === "final" ? L.recent : L.today}</span>
  : null;

const Stale = ({ s, L }) =>
  s.stale ? <div className="stale">{L.stale(s.updated_at ? L.ago(hoursAgo(s.updated_at)) : "—")}</div> : null;

// ---------- F1 card (Box Box style, team-colour theme) ----------

// Start lights: one more red light per day as the session nears; all five on the final day,
// then "lights out" once it is live.
function Lights({ ev }) {
  if (ev.status === "live") return <span className="lights-out f1x">LIGHTS OUT</span>;
  const days = Math.floor((Date.parse(ev.start) - Date.now()) / DAY);
  const lit = Math.max(0, Math.min(5, 5 - days));
  return <span className="lights">{[0, 1, 2, 3, 4].map((i) => <i key={i} className={i < lit ? "on" : ""} />)}</span>;
}

function Countdown({ ev, tz, L }) {
  const live = ev.status === "live";
  const p = parts(Date.parse(ev.start) - Date.now());
  const units = [["DAYS", p.d], ["HRS", p.h], ["MIN", p.m]];
  return (
    <div className={`count ${isHot(ev, tz) ? "hot" : ""}`}>
      <div>
        <div className="count-label dim">
          <span>{live ? <span className="pill live">Live</span> : "Next"} · <b>{ev.subtitle}</b></span>
          <Lights ev={ev} />
        </div>
        {live ? (
          <div className="digits"><div className="digit"><div className="n f1x">ON TRACK</div></div></div>
        ) : (
          <div className="digits">
            {units.map(([u, n], i) => [
              i > 0 && <span className="sep f1x" key={u + "s"}>:</span>,
              <div className="digit" key={u}>
                <div className="n f1x">{String(n).padStart(2, "0")}</div>
                <div className="u">{u}</div>
              </div>,
            ])}
          </div>
        )}
      </div>
      <div className="count-when dim">
        <div>{relDay(ev, tz, L)}</div>
        <div className="t f1x">{clock(ev.start, tz)}</div>
      </div>
    </div>
  );
}

function Strip({ sessions, nextStart, tz, accent }) {
  if (!sessions || !sessions.length) return null;
  return (
    <div className="strip">
      {sessions.map((s) => {
        const cls = s.status === "live" ? "live" : s.status === "final" ? "done" : s.start === nextStart ? "next" : "";
        return (
          <div className={`sess ${cls}`} key={s.name} style={cls === "next" ? { background: accent } : null}>
            <div className="nm f1x">{SESSION_ABBR[s.name] || s.name}</div>
            <div className="dt">{weekday(s.start, tz)} {clock(s.start, tz).replace(":00", "").replace(" ", "").toLowerCase()}</div>
          </div>
        );
      })}
    </div>
  );
}

// Driver row: number in the team colour, code/team, this weekend's session results, last race, standings.
// Official team emblem (Formula 1's image CDN, loaded at runtime) shown faintly behind the driver row.
const TEAM_SLUGS = [["ferrari", "ferrari"], ["red bull", "redbullracing"], ["racing bulls", "racingbulls"], ["rb f1", "racingbulls"],
  ["mercedes", "mercedes"], ["mclaren", "mclaren"], ["aston", "astonmartin"], ["alpine", "alpine"], ["williams", "williams"],
  ["haas", "haasf1team"], ["audi", "audi"], ["sauber", "audi"], ["cadillac", "cadillac"]];
function teamLogo(team) {
  const t = (team || "").toLowerCase();
  const hit = TEAM_SLUGS.find(([k]) => t.indexOf(k) >= 0 && !(k === "red bull" && t.indexOf("racing bulls") >= 0));
  return hit ? `https://media.formula1.com/image/upload/c_fit,h_160/q_auto/v1740000000/common/f1/2026/${hit[1]}/2026${hit[1]}logo.webp` : null;
}

// Live timing from the live job, only while fresh (it stops updating when the session ends).
function liveF1(sport) {
  const lv = sport.live;
  if (!lv || !lv.rows || !lv.rows.length) return null;
  const age = Date.now() - Date.parse(lv.as_of);
  // While a driver's session is on, never drop the tower (missed updates just show their age);
  // the final classification shows only until LATEST has the result.
  const on = sport.subjects.some((x) => x.next && x.next.status === "live");
  if (lv.final) return on ? lv : null;
  const over = ["Finished", "Finalised", "Ends"].indexOf(lv.status) >= 0;
  return !over && (on || age < 10 * 60000) ? lv : null;
}

// "01:23:45" / "00:12:34" -> seconds.
const hms = (t) => (t || "").split(":").reduce((a, x) => a * 60 + (+x || 0), 0);

// Live timing tower: session + part + clock, then every car (tyre, best/last lap, gap, PIT/OUT).
function LiveTower({ live }) {
  if (!live) return null;
  const racing = live.session === "Race" || live.session === "Sprint";
  return (
    <div className="f1t open live">
      <div className="f1t-h">
        <b className="f1x">{live.final ? <span className="fin">FINAL</span> : <span className="dot" />} {live.session}{live.part ? ` · ${live.part}` : ""}
          {live.flag && <span className={`flag ${live.flag === "RED FLAG" ? "red" : "yel"}`}>{live.flag}</span>}</b>
        {!live.final && Date.now() - Date.parse(live.as_of) > 60000 && <span className="age">⟳ {Math.round((Date.now() - Date.parse(live.as_of)) / 60000)}m ago</span>}
        <span>{live.final ? (racing && live.laps ? `${live.laps} laps` : "") : racing && live.laps ? `Lap ${live.laps}${live.total_laps ? "/" + live.total_laps : ""}` : live.remaining
          ? <LiveClock lv={{ seconds: hms(live.remaining), as_of: live.clock_utc, running: live.running }} /> : live.status}</span>
      </div>
      <div className="f1t-body">
        {live.rows.map((r) => (
          <div className={`f1t-r ${r.self ? "me" : ""} ${r.out ? "out" : ""}`} key={r.number}
               style={r.self ? { boxShadow: `inset 3px 0 0 ${r.color || "#fff"}` } : null}>
            <span className="p f1x">{r.pos}</span>
            <span className="c" style={{ background: r.color || "#888" }} />
            <span className="cd f1x">{r.code}</span>
            <span className="tm">{r.pit ? <span className="pit">PIT</span> : r.out ? "OUT" : r.team}</span>
            <Tyre c={r.tyre} />
            <span className="v">{r.value || "–"}</span>
            <span className="x">{r.extra}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Driver({ s, tz, live }) {
  const color = s.color || "#888888";
  const last = s.last;
  const r = s.ranking;
  const hot = isHot(last, tz);
  const weekend = ((s.next && s.next.sessions) || []).filter((x) => x.result);
  // Latest finished session this weekend (practice/quali/sprint/race), else the last race.
  const latest = weekend.length ? weekend[weekend.length - 1] : null;
  const me = live && !live.final && live.rows.find((x) => x.code === s.short); // live position overrides
  return (
    <div className={`driver ${hot ? "hot" : ""}`}
         style={hot ? null : { background: `linear-gradient(100deg, ${rgba(color, 0.38)}, ${rgba(color, 0.05)} 70%)` }}>
      {teamLogo(s.team) && <img className="tlogo" src={teamLogo(s.team)} onError={hideBroken} onLoad={showLoaded} />}
      <div className="num f1x" style={{ color: `rgb(${lighten(color, 138)})` }}>{s.badge}</div>
      <div className="who">
        <div className="code f1x">{s.short}</div>
        <div className="meta dim ellipsis">{s.team}</div>
        {weekend.length > 0 && (
          // Newest first, at most 3, so qualifying is never cut off.
          <div className="wk ellipsis">
            {weekend.slice(-3).reverse().map((x) => `${WEEKEND_ABBR[x.name] || x.name} ${x.result.summary}`).join(" · ")}
          </div>
        )}
      </div>
      <div className="stat click" onClick={(e) => toggleTable(e, "last_race")}>
        <div className="k">{me ? <span className="lv">LIVE</span> : "LATEST"}</div>
        <div className="v f1x">{me ? `P${me.pos}` : latest ? latest.result.summary : last && last.result ? last.result.summary : "–"}</div>
        <div className="s">{me ? me.best || "–" : latest ? { Qualifying: "Quali", "Sprint Quali": "Sprint Q" }[latest.name] || latest.name : last ? shortTitle(last.title).replace(" GP", "") : ""}</div>
      </div>
      <div className="stat click" onClick={(e) => toggleTable(e, "standings")}>
        <div className="k">STANDINGS</div>
        <div className="v f1x">{r ? `P${r.position}` : "–"}{r && r.change ? <Change n={r.change} /> : null}</div>
        <div className="s">{r ? `${Math.round(r.points)} pts` : ""}</div>
      </div>
    </div>
  );
}

// Full last-race classification / driver standings, opened from the driver stats.
function toggleTable(e, kind) {
  const card = e.currentTarget.closest(".card");
  card.querySelectorAll(".f1t").forEach((t) => {
    t.classList.toggle("open", t.dataset.kind === kind && !t.classList.contains("open"));
  });
}

// Pirelli compound colours; shown as the compound's initial in that colour.
const TYRES = { SOFT: "#ff3333", MEDIUM: "#ffd12e", HARD: "#f0f0ec", INTERMEDIATE: "#43b02a", WET: "#0067ad" };
const Tyre = ({ c }) => (c && TYRES[c]
  ? <span className="tyre" style={{ color: TYRES[c] }}>{c[0]}</span>
  : <span className="tyre" />);

function F1Table({ kind, table, stale }) {
  if (!table) return null;
  const tyres = table.rows.some((r) => r.tyre);
  return (
    <div className="f1t" data-kind={kind}>
      <div className="f1t-h">
        <b className="f1x">{shortTitle(table.title)}</b>
        <span>{table.subtitle}{stale ? " · ⚠ stale" : ""}</span>
      </div>
      <div className="f1t-body">
        {table.rows.map((r) => (
          <div className={`f1t-r ${r.self ? "me" : ""}`} key={r.code + r.pos}
               style={r.self ? { boxShadow: `inset 3px 0 0 ${r.color || "#fff"}` } : null}>
            <span className="p f1x">{r.pos}</span>
            <span className="c" style={{ background: r.color || "#888" }} />
            <span className="cd f1x">{r.code}</span>
            <span className="tm">{r.team}</span>
            {kind === "standings" && <span className="cg"><Change n={r.change} /></span>}
            {tyres && <Tyre c={r.tyre} />}
            <span className="v">{r.value}</span>
            <span className="x">{r.extra}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// Circuit outline split into S1/S2/S3 colours; white dot = start/finish line.
function Track({ track, width }) {
  if (!track || !track.points || track.points.length < 2) return null;
  const pts = track.points;
  const cuts = track.sectors || [];
  const bounds = [0, cuts[0] || pts.length, cuts[1] || pts.length, pts.length];
  const line = (a, b) => pts.slice(a, b + 1).concat(b + 1 > pts.length ? [pts[0]] : []).map((p) => p.join(",")).join(" ");
  const pad = 4;
  const height = width * (track.h + pad * 2) / (track.w + pad * 2);
  return (
    <div className="track">
      <svg width={width} height={height} viewBox={`${-pad} ${-pad} ${track.w + pad * 2} ${track.h + pad * 2}`}>
        <polyline points={line(0, pts.length)} fill="none" stroke="rgba(0,0,0,0.45)" strokeWidth="7"
                  strokeLinejoin="round" strokeLinecap="round" />
        {cuts.length === 2 ? [0, 1, 2].map((i) => (
          <polyline key={i} points={line(bounds[i], Math.min(bounds[i + 1], pts.length - 1))} fill="none"
                    stroke={SECTOR_COLORS[i]} strokeWidth="3.6" strokeLinejoin="round" strokeLinecap="round" />
        )) : (
          <polyline points={line(0, pts.length)} fill="none" stroke="#fff" strokeWidth="3.6"
                    strokeLinejoin="round" strokeLinecap="round" />
        )}
        <circle cx={pts[0][0]} cy={pts[0][1]} r="3.4" fill="#fff" stroke="#000" strokeWidth="1" />
      </svg>
      {cuts.length === 2 && (
        <div className="legend">
          {["S1", "S2", "S3"].map((t, i) => <span key={t} style={{ color: SECTOR_COLORS[i] }}>{t}</span>)}
        </div>
      )}
    </div>
  );
}

function F1Card({ sport, tz }) {
  const L = T.en;
  const ev = (sport.subjects.find((s) => s.next) || {}).next;
  // Theme from the first two drivers' team colours (Ferrari red -> Red Bull blue); one driver: just theirs.
  const c1 = (sport.subjects[0] || {}).color || "#ed1131";
  const c2 = (sport.subjects[1] || sport.subjects[0] || {}).color || "#1e3a8a";
  // Faint carbon-fibre weave over the team-colour gradient.
  const carbon = "repeating-linear-gradient(45deg, rgba(255,255,255,0.025) 0 2px, transparent 2px 4px), "
    + "repeating-linear-gradient(-45deg, rgba(0,0,0,0.09) 0 2px, transparent 2px 4px)";
  const bg = `${carbon}, linear-gradient(140deg, ${rgba(c1, 0.6)} 0%, rgba(20, 20, 26, 0.68) 50%, ${rgba(c2, 0.55)} 100%)`;
  const accent = `linear-gradient(135deg, ${rgba(c1, 0.75)}, ${rgba(c2, 0.75)})`;
  const collapsed = isCollapsed(sport, tz);
  return (
    <div className={`card f1 ${collapsed ? "collapsed" : ""}`} style={{ background: bg }}>
      <Header>
        <span><span className="f1-logo f1x">F1</span>{sport.next_round && <span className="f1-round f1x">ROUND {sport.next_round}</span>}</span>
        <span className="right"><Badge ev={ev} tz={tz} L={L} /><Chevron sport={sport} tz={tz} collapsed={collapsed} /></span>
      </Header>
      <Summary sport={sport} tz={tz} L={L} />
      <div className="body">
        {ev ? (
          <div>
            <div className="gp-row">
              <div className="gp">
                <Img src={ev.image} cls="flag" />
                <div>
                  <div className="gp-name f1x">{shortTitle(ev.title)}</div>
                  <div className="gp-loc dim">{ev.location}</div>
                </div>
              </div>
              <Track track={ev.track} width={112} />
            </div>
            <Countdown ev={ev} tz={tz} L={L} />
            <Strip sessions={ev.sessions} nextStart={ev.start} tz={tz} accent={accent} />
          </div>
        ) : (
          <div className="dim" style={{ marginBottom: 8 }}>Season complete</div>
        )}
        {sport.subjects.map((s) => (
          <div key={s.id}><Driver s={s} tz={tz} live={liveF1(sport)} /><Stale s={s} L={L} /></div>
        ))}
        <LiveTower live={liveF1(sport)} />
        {sport.tables && <F1Table kind="last_race" table={sport.tables.last_session || sport.tables.last_race} stale={sport.tables_stale} />}
        {sport.tables && <F1Table kind="standings" table={sport.tables.standings} stale={sport.tables_stale} />}
      </div>
    </div>
  );
}

// ---------- head-to-head card (Apple Sports style) ----------

const isFlag = (url) => /flag/i.test(url || "");

// Live game clock: count down locally every second from the polled value (seconds at as_of)
// while the clock is running; every data refresh re-renders the span and corrects any drift
// (e.g. whistles, which the widget cannot see).
const fmtClock = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

function liveSeconds(el) {
  const sec = +el.dataset.sec;
  if (el.dataset.running !== "1") return sec;
  return Math.max(0, Math.round(sec - (Date.now() - Date.parse(el.dataset.asof)) / 1000));
}

if (typeof window !== "undefined" && !window.__sportsClockTicker) {
  window.__sportsClockTicker = setInterval(() => {
    document.querySelectorAll("[data-live-clock]").forEach((el) => { el.textContent = fmtClock(liveSeconds(el)); });
  }, 1000);
}

const LiveClock = ({ lv }) => {
  if (lv.seconds == null || !lv.as_of) return <span>{lv.clock}</span>;
  const running = lv.running && !lv.intermission;
  const sec = running ? Math.max(0, Math.round(lv.seconds - (Date.now() - Date.parse(lv.as_of)) / 1000)) : lv.seconds;
  return (
    <span data-live-clock="" data-sec={lv.seconds} data-asof={lv.as_of} data-running={running ? "1" : "0"}>
      {fmtClock(sec)}
    </span>
  );
};

// Faint ice markings behind the NHL matchup, kept clear of the text: goal lines + creases at
// the ends, blue lines between the logos and the centre, red line only as ticks at the boards.
const RinkLines = () => (
  <svg className="rink-lines" viewBox="0 0 400 100" preserveAspectRatio="none">
    <line x1="20" y1="8" x2="20" y2="92" stroke="rgba(255,69,58,0.28)" strokeWidth="1.2" />
    <line x1="380" y1="8" x2="380" y2="92" stroke="rgba(255,69,58,0.28)" strokeWidth="1.2" />
    <path d="M20,41 A9,9 0 0 1 20,59 Z" fill="rgba(10,132,255,0.16)" />
    <path d="M380,41 A9,9 0 0 0 380,59 Z" fill="rgba(10,132,255,0.16)" />
    <line x1="118" y1="0" x2="118" y2="100" stroke="rgba(10,132,255,0.3)" strokeWidth="2.5" />
    <line x1="282" y1="0" x2="282" y2="100" stroke="rgba(10,132,255,0.3)" strokeWidth="2.5" />
    <line x1="200" y1="0" x2="200" y2="9" stroke="rgba(255,69,58,0.4)" strokeWidth="2.5" />
    <line x1="200" y1="91" x2="200" y2="100" stroke="rgba(255,69,58,0.4)" strokeWidth="2.5" />
  </svg>
);

// The matchup column is narrow: a Chinese doubles pair becomes its two surnames ("梁伟铿 / 王昶" → "梁王").
// Only when every part is Chinese; mixed names (e.g. "Chen / Lin") stay as they are.
function pairShort(name) {
  const parts = name.split(" / ");
  return parts.length > 1 && parts.every((p) => /^[\u4e00-\u9fff]{2,3}$/.test(p)) ? parts.map((p) => p[0]).join("") : name;
}

function Matchup({ ev, tz, L, zh, rink, teams }) {
  const [a, b] = ev.competitors;
  const live = ev.status === "live";
  const streak = (c) => ((c.form || "").match(/·\s*([A-Z]+)(\d+)/) || []);
  const canOpen = (c) => !c.self && teams && teams[c.short]; // opponent's team card
  const Team = ({ c }) => (
    <div className={`team ${canOpen(c) ? "tlink" : ""}`} onClick={canOpen(c) ? (e) => toggleTeam(e, c.short) : null}>
      <Img src={c.logo} cls={isFlag(c.logo) ? "flag" : ""} />
      <div className="ab ellipsis"><span>{zh && c.name_zh ? pairShort(c.name_zh) : c.short}</span>
        {live && lv && lv.serve && lv.serve === (c.self ? "self" : "opp") ? <span className="srv" /> : null}</div>
      {c.record && <div className="rec">{c.record}</div>}
      {sit && sit.team === c.short ? (
        // Power play / empty net: penalty time counts down with the game clock.
        <div className="pp">{sit.label}{sit.seconds != null && (
          <LiveClock lv={{ seconds: sit.seconds, as_of: lv.as_of, running: lv.running, intermission: lv.intermission }} />
        )}</div>
      ) : rink && streak(c)[1] ? <div className={`streak ${streak(c)[1]}`}>{streak(c)[1]}{streak(c)[2]}</div>
        : c.form && <div className="frm">{c.form}</div>}
    </div>
  );
  const lv = ev.live;
  const sit = live && lv && lv.situation;
  const title = zh ? zhTournament(ev.title) : shortTitle(ev.title);
  return (
    <div className={`matchup ${rink ? "rink" : ""} ${live && ev.detail ? "live" : ""} ${!live && isHot(ev, tz) ? "hot" : ""}`}
         onClick={live && ev.detail ? toggleDetail : null}>
      {rink && <RinkLines />}
      <Team c={a} />
      {live && lv && lv.games ? (
        // Badminton: current game big, finished games below; competitors are [self, opponent].
        <div className="mid">
          <div className="live-score">{lv.games[lv.games.length - 1][0]}<i>:</i>{lv.games[lv.games.length - 1][1]}</div>
          <div className="live-state">
            <span className="dot" />
            <span>{zh ? `第${lv.games.length}局` : lv.period}{lv.elapsed ? ` · ${lv.elapsed}` : ""}{lv.court ? ` · ${lv.court}` : ""}</span>
          </div>
          {lv.games.length > 1 && (
            <div className="live-sog">{lv.games.slice(0, -1).map((g) => `${g[0]}-${g[1]}`).join("  ")} · {a.score || 0}:{b.score || 0}</div>
          )}
        </div>
      ) : live ? (
        <div className="mid">
          <div className="live-score">{a.score || 0}<i>:</i>{b.score || 0}</div>
          <div className="live-state">
            <span className="dot" />
            {lv ? (lv.intermission ? <span>{lv.period} INT · <LiveClock lv={lv} /></span>
              : <span>{lv.period}{lv.clock || lv.seconds != null ? " · " : ""}<LiveClock lv={lv} /></span>) : L.live}
          </div>
          {lv && lv.sog && <div className="live-sog">SOG {lv.sog.away}–{lv.sog.home}{sit ? ` · ${sit.strength}` : ""}</div>}
        </div>
      ) : (
        <div className="mid">
          <div className="big">{isDateOnly(ev) ? relDay(ev, tz, L) : clock(ev.start, tz)}</div>
          <div className="sm dim">{`${isDateOnly(ev) ? "" : relDay(ev, tz, L) + " · "}${countdown(ev, tz, L)}`}</div>
          <div className="sm faint ellipsis">{title}</div>
        </div>
      )}
      <Team c={b} />
    </div>
  );
}

// Compact final score: SJS 3 – 2 NSH   SO  W
function ScoreRow({ ev, tz, L }) {
  const [a, b] = ev.competitors;
  const suffix = ((ev.result && ev.result.summary) || "").match(/\b(OT|SO)\b/);
  const outcome = ev.result && ev.result.outcome;
  const dimIf = (c) => (c.winner === false ? "lose" : "");
  return (
    <div className={`score-row ${isHot(ev, tz) ? "hot" : ""}`}>
      <Img src={a.logo} />
      <span className={dimIf(a)}>{a.short}</span>
      <span className={`s ${dimIf(a)}`}>{a.score}</span>
      <span className="faint">–</span>
      <span className={`s ${dimIf(b)}`}>{b.score}</span>
      <span className={dimIf(b)}>{b.short}</span>
      <Img src={b.logo} />
      <span className="gap" />
      <span className="faint" style={{ fontSize: 10 }}>{relDay(ev, tz, L)}{suffix ? ` · ${suffix[1]}` : ""}</span>
      {outcome && <span className={`wl ${outcome}`}>{outcome === "win" ? "W" : "L"}</span>}
    </div>
  );
}

// NHL game detail toggles open from the scoreboard (finished) or the live matchup.
function toggleDetail(e) {
  const panel = e.currentTarget.parentElement.querySelector(".gd");
  if (panel) panel.classList.toggle("open");
}

// Last game as a symmetric scoreboard capsule: away · FINAL · home, loser dimmed.
function Scoreboard({ ev, tz, L }) {
  const [a, b] = ev.competitors;
  const suffix = ((ev.result && ev.result.summary) || "").match(/\b(OT|SO)\b/);
  const outcome = ev.result && ev.result.outcome;
  const lose = (c) => (c.winner === false ? "lose" : "");
  return (
    <div className={`sb ${isHot(ev, tz) ? "hot" : ""}`} onClick={toggleDetail}>
      <div className={`side ${lose(a)}`}><Img src={a.logo} /><span className="ab">{a.short}</span><span className="pts">{a.score}</span></div>
      <div className="mid">
        <span className="fin">FINAL{suffix ? `/${suffix[1]}` : ""}</span>
        <div className="when">{relDay(ev, tz, L)}</div>
      </div>
      <div className={`side home ${lose(b)}`}><span className="pts">{b.score}</span><span className="ab">{b.short}</span><Img src={b.logo} /></div>
      {outcome && <span className={`wl ${outcome}`}>{outcome === "win" ? "W" : "L"}</span>}
      {ev.detail && <span className="tog">▾</span>}
    </div>
  );
}

const PERIOD_NAMES = { 1: "1st Period", 2: "2nd Period", 3: "3rd Period", OT: "Overtime" };

function GameDetail({ ev }) {
  const d = ev.detail;
  if (!d) return null;
  const [a, b] = ev.competitors;
  const logo = {};
  ev.competitors.forEach((c) => { logo[c.short] = c.logo; });
  const tint = (c) => (c.self ? "var(--ac)" : "rgba(255,255,255,0.4)");
  const sog = d.sog || {};
  const total = (sog.away || 0) + (sog.home || 0) || 1;
  let periods = ["1", "2", "3"].concat(d.goals.some((g) => g.period === "OT") ? ["OT"] : []);
  if (ev.status === "live" && ev.live) {
    // Only periods that have started.
    const cur = { "1ST": 1, "2ND": 2, "3RD": 3 }[ev.live.period] || 4;
    periods = periods.filter((p, i) => i < cur);
  }
  return (
    <div className="gd">
      <div className="gd-h">Shots on goal</div>
      <div className="sog">
        <span><span className="faint">{a.short}</span> {sog.away}</span>
        <span className="bar">
          <i style={{ width: `${(100 * (sog.away || 0)) / total}%`, background: tint(a) }} />
          <i style={{ flex: 1, background: tint(b) }} />
        </span>
        <span>{sog.home} <span className="faint">{b.short}</span></span>
      </div>
      {d.stats && d.stats.length > 0 && (
        <div>
          <div className="gd-h">Team stats</div>
          {d.stats.map((st) => {
            const sum = (st.a || 0) + (st.h || 0);
            const share = sum ? (100 * (st.a || 0)) / sum : 50;
            return (
              <div className="tst" key={st.key}>
                <span className="v">{st.away}</span>
                <div className="mid">
                  <div className="lb">{st.label}</div>
                  <span className="bar">
                    <i style={{ width: `${share}%`, background: tint(a) }} />
                    <i style={{ flex: 1, background: tint(b) }} />
                  </span>
                </div>
                <span className="v">{st.home}</span>
              </div>
            );
          })}
        </div>
      )}
      {periods.map((p) => {
        const goals = d.goals.filter((g) => g.period === p);
        return (
          <div key={p}>
            <div className="gd-h">{PERIOD_NAMES[p] || p}{goals.length ? null : <em>No scoring</em>}</div>
            {goals.map((g, i) => {
              const [x, y] = g.score.split("–");
              const awayScored = g.team === a.short;
              return (
                <div className="goal" key={i}>
                  <span className="t">{g.time}</span>
                  <Img src={logo[g.team]} />
                  <div className="who">
                    <b>{g.scorer}</b>{g.scorer_total ? <i> ({g.scorer_total})</i> : null}
                    {g.strength && <span className="tag">{g.strength}</span>}
                    {g.empty_net && <span className="tag">EN</span>}
                    <div className="ast">{g.assists.length ? g.assists.join(", ") : "Unassisted"}</div>
                  </div>
                  <span className="sc">{awayScored ? <b>{x}</b> : x} – {awayScored ? y : <b>{y}</b>}</span>
                </div>
              );
            })}
          </div>
        );
      })}
      {d.shootout && d.shootout.length > 0 && (
        <div>
          <div className="gd-h">Shootout</div>
          {[a, b].map((c) => (
            <div className="so" key={c.short}>
              <Img src={c.logo} />
              <span>{c.short}</span>
              <span className="att">
                {d.shootout.filter((x) => x.team === c.short).map((x, i) => (
                  <i key={i} className={x.result === "goal" ? "goal-hit" : ""} />
                ))}
              </span>
            </div>
          ))}
          {d.shootout.filter((x) => x.winner).map((x) => <div className="so-win" key={x.player}>Winner · {x.player}</div>)}
        </div>
      )}
      {d.stars && d.stars.length > 0 && (
        <div>
          <div className="gd-h">Three stars</div>
          <div className="stars">
            {d.stars.map((st) => (
              <div key={st.star}>
                <div className="st">{"★".repeat(st.star)}</div>
                <Img src={logo[st.team]} />
                <div className="nm">{st.name}</div>
                <div className="ln">{st.pos} · {st.line}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// NHL standings panel: division / conference / wild card tabs; red rule = last playoff spot.
function toggleStandings(e) {
  const panel = e.currentTarget.closest(".subj").querySelector(".nst");
  if (panel) panel.classList.toggle("open");
}

const STANDING_TABS = [["division", "Division"], ["conference", "Conference"], ["wildcard", "Wild Card"]];

function pickStandings(e) {
  e.currentTarget.closest(".nst").dataset.tab = e.currentTarget.dataset.tab;
}

function NHLStandings({ tables }) {
  if (!tables || !tables.division) return null;
  const Table = ({ t }) => (
    <div>
      <div className="nst-h"><b>{t.title}</b><span>{t.subtitle}</span></div>
      <div className="nst-cols"><span className="p">#</span><span className="ab">TEAM</span><span className="nm" /><span className="chgc" /><span className="gp">GP</span><span className="rec">W-L-OT</span><span className="pt">PTS</span></div>
      {t.rows.map((r) => (
        <div className={`nst-r ${r.self ? "me" : ""} ${r.cut ? "cut" : ""}`} key={r.code}>
          <span className="p">{r.pos}</span>
          {r.playoff != null && <span className="in">{r.playoff ? "●" : ""}</span>}
          <Img src={r.logo} />
          <span className="ab">{r.code}</span>
          <span className="nm">{r.name}</span>
          <span className="chgc"><Change n={r.change} /></span>
          <span className="gp">{r.gp}</span>
          <span className="rec">{r.extra}</span>
          <span className="pt">{r.value}</span>
        </div>
      ))}
    </div>
  );
  return (
    <div className="nst" data-tab="division">
      <div className="nst-tabs">
        {STANDING_TABS.filter(([k]) => tables[k]).map(([k, label]) => (
          <span key={k} data-tab={k} onClick={pickStandings}>{label}</span>
        ))}
      </div>
      {STANDING_TABS.filter(([k]) => tables[k]).map(([k]) => (
        <div className="nst-tab" data-tab={k} key={k}><Table t={tables[k]} /></div>
      ))}
    </div>
  );
}

// NHL team card: recent games, season stats and leaders. `code` finds the panel inside the subject.
function toggleTeam(e, code) {
  e.stopPropagation(); // a live matchup toggles the game detail on click
  const panel = e.currentTarget.closest(".subj").querySelector(`.tc[data-team="${code}"]`);
  if (panel) panel.classList.toggle("open");
}

function TeamCard({ t }) {
  if (!t) return null;
  return (
    <div className="tc" data-team={t.code}>
      <div className="tc-h">
        <Img src={t.logo} />
        <div className="who"><b className="ellipsis">{t.name}</b><span>{t.record} · {t.points} pts · {t.gp} GP</span></div>
        {t.streak && <span className={`streak ${t.streak.replace(/\d+/, "")}`}>{t.streak}</span>}
      </div>
      <div className="tc-ranks">
        {t.ranks.map((r) => <span key={r.label}>{r.label} <b>#{r.position}</b></span>)}
      </div>
      {t.recent.length > 0 && <div className="gd-h">Last {t.recent.length} games</div>}
      {t.recent.map((g) => (
        <div className="tc-g" key={g.date + g.opponent}>
          <span className="d">{g.date.split("-").slice(1).map(Number).join("/")}</span>
          <span className="at">{g.home ? "vs" : "@"}</span>
          <Img src={g.logo} />
          <span className="op">{g.opponent}</span>
          {g.extra && <span className="ex">{g.extra}</span>}
          <span className="sc">{g.score}</span>
          <span className={`wl ${g.outcome}`}>{g.outcome === "win" ? "W" : "L"}</span>
        </div>
      ))}
      <div className="gd-h">Season</div>
      <div className="tc-stats">
        {t.stats.map((x) => <div key={x.label}>{x.value}<span>{x.label}</span></div>)}
      </div>
      {(t.scorers.length > 0 || t.goalie) && <div className="gd-h">Leaders</div>}
      {t.scorers.map((p) => (
        <div className="tc-p" key={p.name}>
          <span className="ps">{p.pos}</span><span className="nm ellipsis">{p.name}</span>
          <span className="ln">{p.goals}G {p.assists}A · {p.points} pts</span>
        </div>
      ))}
      {t.goalie && (
        <div className="tc-p">
          <span className="ps">G</span><span className="nm ellipsis">{t.goalie.name}</span>
          <span className="ln">{t.goalie.record} · {t.goalie.save_pct} · {t.goalie.gaa} GAA</span>
        </div>
      )}
    </div>
  );
}

// ---------- badminton extras ----------

// World top 10 for the subject's event, opened by clicking the rank (shares the .nst panel).
function BWFRanking({ t, zh, event }) {
  return (
    <div className="nst bwf">
      <div className="nst-h"><b>{zh ? `世界排名 · ${ZH_EVENTS[event] || event}` : t.title}</b><span>{zh ? `前 ${t.rows.length}` : t.subtitle}</span></div>
      {t.rows.map((row) => (
        <div className={`nst-r ${row.self ? "me" : ""}`} key={row.pos}>
          <span className="p">{row.pos}</span>
          <Img src={row.logo} cls="flag" />
          <span className="nm">{zh && row.name_zh ? row.name_zh : row.name}</span>
          <span className="chgc"><Change n={row.extra} /></span>
          <span className="pts">{row.value}</span>
        </div>
      ))}
    </div>
  );
}

const Shuttle = () => (
  <svg className="shuttle" viewBox="0 0 24 24">
    <path d="M12 22a3 3 0 0 0 3-3v-1H9v1a3 3 0 0 0 3 3z" fill="#ffd76a" />
    <path d="M9 18 4 4l5 2 3-4 3 4 5-2-5 14z" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M12 2v16M9 6l1 12M15 6l-1 12" stroke="rgba(255,255,255,0.6)" strokeWidth="1" />
  </svg>
);

// Faint court lines behind the last-match board: sidelines, service lines, centre line, net.
const CourtLines = () => (
  <svg className="court-lines" viewBox="0 0 400 100" preserveAspectRatio="none">
    <g stroke="rgba(255,255,255,0.13)" strokeWidth="1.5" fill="none">
      <rect x="6" y="6" width="388" height="88" />
      <line x1="6" y1="16" x2="394" y2="16" /><line x1="6" y1="84" x2="394" y2="84" />
      <line x1="30" y1="6" x2="30" y2="94" /><line x1="370" y1="6" x2="370" y2="94" />
      <line x1="142" y1="6" x2="142" y2="94" /><line x1="258" y1="6" x2="258" y2="94" />
      <line x1="30" y1="50" x2="142" y2="50" /><line x1="258" y1="50" x2="370" y2="50" />
    </g>
    <line x1="200" y1="0" x2="200" y2="100" stroke="rgba(255,255,255,0.32)" strokeWidth="2" strokeDasharray="3 2" />
  </svg>
);

function toggleBD(e) {
  const panel = e.currentTarget.parentElement.querySelector(".bd");
  if (panel) panel.classList.toggle("open");
}

// Score progression: one section per game, our points (gold) vs opponent (white) per rally.
function ScoreChart({ games }) {
  const W = 300, H = 96, top = 14, bottom = 6, gap = 8;
  const total = games.reduce((a, g) => a + g.points.length, 0);
  const maxPts = Math.max(21, ...games.map((g) => Math.max(g.self, g.opp)));
  const usable = W - gap * (games.length - 1);
  const y = (v) => H - bottom - ((H - top - bottom) * v) / maxPts;
  let x0 = 0;
  const parts = games.map((g, gi) => {
    const w = (usable * g.points.length) / total;
    const x = (i) => x0 + (w * (i + 1)) / g.points.length;
    const line = (k) => `M${x0},${y(0)} ` + g.points.map((p, i) => `L${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join(" ");
    const won = g.self > g.opp;
    const el = (
      <g key={gi}>
        <rect x={x0} y={top - 2} width={w} height={H - top - bottom + 2} rx="3" fill="rgba(255,255,255,0.035)" />
        <line x1={x0} y1={y(11)} x2={x0 + w} y2={y(11)} stroke="rgba(255,255,255,0.08)" strokeDasharray="2 2" />
        <path d={line(1)} fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="1.4" strokeLinejoin="round" />
        <path d={line(0)} fill="none" stroke="#ffd76a" strokeWidth="1.8" strokeLinejoin="round" />
        <text x={x0 + 2} y={9} fontSize="8" fill="rgba(255,255,255,0.5)">G{gi + 1}</text>
        <text x={x0 + w - 2} y={9} fontSize="8.5" textAnchor="end" fontWeight="700" fill={won ? "#ffd76a" : "rgba(255,255,255,0.75)"}>
          {g.self}-{g.opp}
        </text>
      </g>
    );
    x0 += w + gap;
    return el;
  });
  return <svg className="chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">{parts}</svg>;
}

function BadmintonDetail({ ev, zh, selfName }) {
  const d = ev.detail;
  if (!d) return null;
  const [me, op] = ev.competitors;
  const hasPts = d.games.some((g) => g.points && g.points.length);
  const st = d.stats || {};
  const Stat = ({ label, pair }) => (pair && pair[0] != null ? (
    <div className="stat2">
      <span className="lbl">{label}</span>
      <span className="v" style={{ color: "#ffd76a" }}>{pair[0]}</span>
      <span className="bar">
        <i style={{ width: `${(100 * pair[0]) / ((pair[0] + pair[1]) || 1)}%`, background: "#ffd76a" }} />
        <i style={{ flex: 1, background: "rgba(255,255,255,0.4)" }} />
      </span>
      <span className="v">{pair[1]}</span>
    </div>
  ) : null);
  return (
    <div className="bd">
      <div className="bd-meta">
        {d.duration && <span>{zh ? `用时 ${d.duration} 分钟` : `${d.duration} min`}</span>}
        {d.venue && <span>{d.venue}</span>}
      </div>
      <div className="bd-h">{zh ? "得分走势" : "Score progression"}</div>
      {hasPts ? (
        <div>
          <ScoreChart games={d.games} />
          <div className="legend2">
            <span><i style={{ background: "#ffd76a" }} />{selfName || me.name}</span>
            <span><i style={{ background: "rgba(255,255,255,0.65)" }} />{zh && op.name_zh ? op.name_zh : op.name}</span>
          </div>
        </div>
      ) : <div className="nopts">{zh ? "暂无逐分数据" : "No point-by-point data"}</div>}
      {st.rallies_won && st.rallies_won[0] != null && (
        <div>
          <div className="bd-h">{zh ? "技术统计" : "Stats"}</div>
          <Stat label={zh ? "总得分" : "Points won"} pair={st.rallies_won} />
          <Stat label={zh ? "最长连续得分" : "Longest run"} pair={st.max_streak} />
          <Stat label={zh ? "局点" : "Game points"} pair={st.game_points} />
        </div>
      )}
    </div>
  );
}

// Tennis-style board with per-game scores. selfName replaces our side's name.
function Board({ ev, tz, selfName, zh, court }) {
  const n = Math.max(...ev.competitors.map((c) => (c.games || []).length));
  const other = (i) => ev.competitors[1 - i].games || [];
  return (
    <div className={`board ${court ? "court" : ""} ${isHot(ev, tz) ? "hot" : ""}`} onClick={court && ev.detail ? toggleBD : null}>
      {court && <CourtLines />}
      {ev.competitors.map((c, i) => {
        const games = c.games || [];
        return (
          <div className={`board-r ${c.winner === false ? "lose" : ""}`} key={i}>
            <Img src={c.logo} />
            <span className="nm ellipsis" style={c.self ? { fontWeight: 700 } : null}>
              {c.self && selfName ? selfName : zh && c.name_zh ? c.name_zh : c.name}
            </span>
            {Array.from({ length: n }, (_, k) => (
              <span key={k} className={`g ${games[k] > (other(i)[k] || 0) ? "w" : "l"}`}>
                {games[k] != null ? games[k] : ""}
              </span>
            ))}
            <span className="tri">{c.winner ? "◀" : ""}</span>
          </div>
        );
      })}
      {court && ev.detail && <span className="tog">▾</span>}
    </div>
  );
}

function NextLine({ ev, tz, L, zh }) {
  const title = zh ? zhTournament(ev.title) : shortTitle(ev.title);
  return (
    <div className={`line ${isHot(ev, tz) ? "hot" : ""}`}>
      <Img src={ev.image} />
      <span className="t ellipsis">{title}{ev.subtitle ? ` · ${ev.subtitle}` : ""}</span>
      <span className="dim" style={{ fontSize: 11 }}>{relDay(ev, tz, L)} · {countdown(ev, tz, L)}</span>
    </div>
  );
}

// Knockout path: actual or most likely opponent for each remaining round.
// Clicking "等N队" opens every possible opponent with their world ranking.
function toggleCands(e) {
  e.stopPropagation();
  const list = e.currentTarget.closest(".path-wrap").querySelector(".cands");
  if (list) list.classList.toggle("open");
}

function Path({ path, zh }) {
  if (!path || !path.length) return null;
  const name = (c) => (zh && c.name_zh ? c.name_zh : c.name);
  return (
    <div className="path">
      {path.map((p) => (
        <div className="path-wrap" key={p.round}>
          <div className={`path-r ${p.confirmed ? "" : "maybe"}`}>
            <span className="rd">{zh ? ZH_ROUNDS[p.round] || p.round : p.round}</span>
            <Img src={p.logo} />
            <span className="nm ellipsis">
              {name(p)}
              {!p.confirmed && p.pool > 1 ? (
                <span className="faint"> <span className="more" onClick={toggleCands}>{zh ? `等${p.pool}队` : `+${p.pool - 1}`}</span></span>
              ) : null}
            </span>
            {p.seed && <span className="seed">{p.seed}</span>}
          </div>
          {p.candidates && (
            <div className="cands">
              {p.candidates.map((c, i) => (
                <div className="cand" key={i}>
                  <span className="wr">{c.rank ? `#${c.rank}` : "—"}</span>
                  <Img src={c.logo} />
                  <span className="nm ellipsis">{name(c)}</span>
                  {c.seed && <span className="seed">{c.seed}</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

const Change = ({ n }) =>
  n == null ? null
  : n > 0 ? <span className="chg up">▲{n}</span>
  : n < 0 ? <span className="chg down">▼{-n}</span>
  : <span className="chg same">–</span>;

function Subject({ s, tz, L, zh, sportId, tables, teams }) {
  const nhl = sportId === "nhl";
  const own = nhl && teams ? teams[s.short] : null;
  const opp = nhl && teams && s.next && s.next.competitors ? s.next.competitors.find((c) => !c.self) : null;
  const r = s.ranking;
  const bwfTable = sportId === "badminton" && tables && r ? tables[r.label] : null;
  const canStand = (nhl && tables && tables.division) || bwfTable;
  const { next, last } = s;
  const hasGames = last && last.competitors && last.competitors.some((c) => c.games);
  const round = last && last.subtitle ? last.subtitle.split(" vs ")[0] : "";
  const lastLabel = hasGames
    ? `${L.last} · ${zh ? zhTournament(last.title) : shortTitle(last.title)} · ${zh ? ZH_ROUNDS[round] || round : round}`
    : L.last;
  return (
    <div className="subj" style={nhl ? accentVars(s.color) : null}>
      <div className="subj-h">
        <Img src={s.image} cls={`logo ${isFlag(s.image) ? "flag" : ""}`} />
        <span className="nm ellipsis">{own ? <span className="tlink" onClick={(e) => toggleTeam(e, own.code)}>{s.name}</span> : s.name}</span>
        {r && <span className={`rank ${canStand ? "click" : ""}`} onClick={canStand ? toggleStandings : null}>
          {zh ? ZH_EVENTS[r.label] || r.label : r.label} <b>#{r.position}</b><Change n={r.change} />
        </span>}
      </div>
      {r && r.note && <div className="note">{r.note}</div>}
      {nhl && canStand && <NHLStandings tables={tables} />}
      {own && <TeamCard t={own} />}
      {bwfTable && <BWFRanking t={bwfTable} zh={zh} event={r.label} />}

      {next && next.competitors ? (
        <div>
          <Matchup ev={next} tz={tz} L={L} zh={zh} rink={nhl} teams={nhl ? teams : null} />
          {opp && <TeamCard t={teams[opp.short]} key={opp.short} />}
          {nhl && next.status === "live" && <GameDetail ev={next} />}
          <Path path={next.path} zh={zh} />
        </div>
      )
        : next ? (
          <div>
            <div className="row-h"><span>{L.next}</span><Badge ev={next} tz={tz} L={L} /></div>
            <NextLine ev={next} tz={tz} L={L} zh={zh} />
            <Path path={next.path} zh={zh} />
          </div>
        ) : (
          <div className="row-h">
            <span>{L.next}</span>
            <span className="faint" style={{ letterSpacing: 0, textTransform: "none" }}>{L.noEntries}</span>
          </div>
        )}

      {last && (
        <div>
          <div className="row-h"><span className="ellipsis">{lastLabel}</span><Badge ev={last} tz={tz} L={L} /></div>
          {hasGames && sportId === "badminton" ? (
            <div>
              <Board ev={last} tz={tz} selfName={zh ? s.short : null} zh={zh} court />
              <BadmintonDetail ev={last} zh={zh} selfName={zh ? s.short : null} />
            </div>
          )
            : hasGames ? <Board ev={last} tz={tz} selfName={zh ? s.short : null} zh={zh} />
            : nhl && last.competitors ? <div><Scoreboard ev={last} tz={tz} L={L} /><GameDetail ev={last} /></div>
            : last.competitors ? <ScoreRow ev={last} tz={tz} L={L} />
            : <NextLine ev={last} tz={tz} L={L} zh={zh} />}
        </div>
      )}
      <Stale s={s} L={L} />
    </div>
  );
}

function H2HCard({ sport, tz }) {
  const zh = ZH_SPORTS.indexOf(sport.id) >= 0;
  const L = zh ? T.zh : T.en;
  const only = sport.subjects.length === 1 ? sport.subjects[0] : null;
  const r = only && only.ranking;
  // One team: its colour is the card theme (e.g. Sharks teal). Several: blend the first two.
  const colors = sport.subjects.map((s) => s.color).filter(Boolean);
  const style = colors.length > 1
    ? { background: `linear-gradient(150deg, ${rgba(colors[0], 0.62)} 0%, rgba(12, 14, 16, 0.68) 50%, ${rgba(colors[1], 0.55)} 100%)` }
    : colors.length ? Object.assign({ background: `linear-gradient(160deg, ${rgba(colors[0], 0.7)} 0%, rgba(12, 14, 16, 0.66) 75%)` }, accentVars(colors[0]))
    : null;
  const collapsed = isCollapsed(sport, tz);
  return (
    <div className={`card ${sport.id} ${collapsed ? "collapsed" : ""}`} style={style}>
      <Header>
        <span>{sport.id === "badminton" && <Shuttle />}{sport.name}</span>
        <span className="right">
          {r && r.detail && <span className="accent">{r.detail} · {r.points} pts</span>}
          <Chevron sport={sport} tz={tz} collapsed={collapsed} />
        </span>
      </Header>
      <Summary sport={sport} tz={tz} L={L} zh={zh} />
      <div className="body">
        {sport.subjects.map((s) => <Subject s={s} tz={tz} L={L} zh={zh} sportId={sport.id} tables={sport.id === "nhl" ? (sport.tables || {})[s.short] : sport.tables} teams={sport.teams} key={s.id} />)}
      </div>
    </div>
  );
}

// ---------- root ----------

export const render = ({ output, error }, dispatch) => {
  let data;
  try {
    data = JSON.parse(output);
    ASSETS = data.assets || {};
  } catch (e) {
    return <div className="card err">No data yet{error ? ` (${error})` : ""}</div>;
  }
  const tz = data.timezone && data.timezone !== "auto" ? data.timezone : undefined;
  const pos = loadPos();
  const followed = data.sports.filter((sp) => sp.subjects.length); // the rest is turned off
  const hidden = loadHidden(followed.map((sp) => sp.id));
  return (
    <div data-root="" style={{ transform: `translate(${pos.x}px, ${pos.y}px)`, maxHeight: `calc(100vh - ${20 + pos.y}px)` }}>
      <Follow sports={data.sports} hidden={hidden} dispatch={dispatch} />
      {followed.map((sp) => (
        <div key={sp.id} data-sport={sp.id} style={{ display: hidden.indexOf(sp.id) >= 0 ? "none" : "block" }}>
          {sp.id === "f1" ? <F1Card sport={sp} tz={tz} /> : <H2HCard sport={sp} tz={tz} />}
        </div>
      ))}
    </div>
  );
};
