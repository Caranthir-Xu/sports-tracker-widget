// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: red; icon-glyph: trophy;

// Sports Tracker — iOS widget (Scriptable). Needs the "Sports Data" module in the same folder.
//
// Widget parameter (long-press widget → Edit Widget → Parameter):
//   f1 | nhl | badminton   show that sport;  empty = whatever is coming up next.
//   A sport you don't follow counts as empty.
// Sizes: small (next event), medium (one sport), large (all followed sports), lock screen.
// Tapping a widget opens the full detail page. Running the script in the app shows a preview menu.

// ---------- what to follow (same as config.yaml on the Mac) ----------
// Picks synced from the Mac replace these. Delete a sport's block to leave it out.
const CONFIG = {
  timezone: "auto", // the phone's time zone; or fix one, e.g. "Asia/Shanghai"
  sports: [
    { id: "f1", name: "F1", provider: "f1", subjects: [
      { id: "f1-leclerc", name: "Charles Leclerc", short: "LEC", number: 16, jolpica_id: "leclerc" },
      { id: "f1-verstappen", name: "Max Verstappen", short: "VER", number: 3, jolpica_id: "max_verstappen" },
    ] },
    { id: "nhl", name: "NHL", provider: "nhl", subjects: [
      { id: "nhl-sjs", name: "San Jose Sharks", short: "SJS", abbrev: "SJS", color: "#006D75" },
    ] },
    { id: "badminton", name: "羽毛球", provider: "badminton", subjects: [
      { id: "bwf-liang-wang", name: "梁伟铿 / 王昶", short: "梁伟铿 / 王昶", event: "MD", player_id: 90531, search: "LIANG Wei Keng" },
      { id: "bwf-chen-yufei", name: "陈雨菲", short: "陈雨菲", event: "WS", player_id: 78778, search: "CHEN Yu Fei" },
    ] },
  ],
};
const REFRESH_MIN = 15;          // widget data older than this is refetched
const ZH_SPORTS = ["badminton"]; // sports shown in Chinese

const DATA = importModule("Sports Data");

// ---------- colours ----------
const C = {
  text: new Color("#ffffff"), dim: new Color("#ffffff", 0.6), faint: new Color("#ffffff", 0.38),
  amber: new Color("#ffb340"), live: new Color("#ff453a"), win: new Color("#30d158"), loss: new Color("#ff6961"),
  teal: new Color("#5fd3da"), card: new Color("#000000", 0.22),
};
const SECTOR = ["#ff3b4f", "#3aa0ff", "#ffd23f"];
const DAY = 24 * 3600 * 1000;

// ---------- time helpers (TZ undefined = the phone's own time zone) ----------
const T = {
  en: { today: "Today", tomorrow: "Tomorrow", yesterday: "Yesterday", locale: "en-US", next: "Next", last: "Last",
        none: "No upcoming entries", live: "LIVE", recent: "Last 24h" },
  zh: { today: "今天", tomorrow: "明天", yesterday: "昨天", locale: "zh-CN", next: "下一场", last: "最近一场",
        none: "暂无报名赛事", live: "进行中", recent: "24小时内" },
};
const TZ = CONFIG.timezone && CONFIG.timezone !== "auto" ? CONFIG.timezone : undefined;
const dayKey = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const isDateOnly = (ev) => ev.time_precision === "date";
const daysFromToday = (key) => Math.round((Date.parse(key) - Date.parse(dayKey(new Date()))) / DAY);
const clock = (s) => new Date(s).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
const weekday = (s) => new Date(s).toLocaleDateString("en-US", { timeZone: TZ, weekday: "short" });

function relDay(ev, L) {
  const key = isDateOnly(ev) ? ev.start : dayKey(new Date(ev.start));
  const diff = daysFromToday(key);
  if (diff === 0) return L.today;
  if (diff === 1) return L.tomorrow;
  if (diff === -1) return L.yesterday;
  const [y, m, d] = key.split("-").map(Number);
  return `${new Date(y, m - 1, d).toLocaleDateString(L.locale, { weekday: "short" })} ${m}/${d}`;
}

function parts(ms) {
  const m = Math.max(0, Math.floor(ms / 60000));
  return { d: Math.floor(m / 1440), h: Math.floor((m % 1440) / 60), m: m % 60 };
}

function countdown(ev, zh) {
  if (ev.status === "live") return zh ? "进行中" : "Live now";
  if (isDateOnly(ev)) {
    const n = daysFromToday(ev.start);
    if (zh) return n > 1 ? `${n} 天后` : n === 1 ? "明天" : n === 0 ? "今天" : "进行中";
    return n > 1 ? `in ${n} days` : n === 1 ? "tomorrow" : n === 0 ? "today" : "underway";
  }
  const ms = Date.parse(ev.start) - Date.now();
  if (ms <= 0) return zh ? "即将开始" : "Starting soon"; // start time passed but not live yet
  const p = parts(ms);
  if (zh) return p.d ? `${p.d}天${p.h}小时后` : p.h ? `${p.h}小时${p.m}分后` : `${p.m}分钟后`;
  return p.d ? `in ${p.d}d ${p.h}h` : p.h ? `in ${p.h}h ${p.m}m` : `in ${p.m}m`;
}

function isHot(ev) {
  if (!ev) return false;
  if (ev.status === "live") return true;
  if (isDateOnly(ev)) return ev.start === dayKey(new Date());
  const age = Date.now() - Date.parse(ev.start);
  return age >= 0 && age < DAY;
}

// Sort key: live first, then soonest upcoming.
function eventTime(ev) {
  if (!ev) return Infinity;
  if (ev.status === "live") return -Infinity;
  const t = isDateOnly(ev) ? Date.parse(ev.start + "T12:00:00Z") : Date.parse(ev.start);
  return t < Date.now() - 6 * 3600 * 1000 ? Infinity : t;
}

// ---------- text helpers ----------
function shortTitle(t) {
  const s = (t || "").replace("Grand Prix", "GP").replace(/\s*\(.*?\)/g, "").replace(/\s20\d\d\b/, "").trim();
  const w = s.split(" ");
  let i = 0;
  while (i < w.length - 2 && /^[A-Z0-9-]{2,}$/.test(w[i])) i++;
  return w.slice(i).join(" ");
}
const ZH_EVENTS = { MS: "男单", WS: "女单", MD: "男双", WD: "女双", XD: "混双" };
const ZH_ROUNDS = { F: "决赛", Final: "决赛", SF: "半决赛", QF: "1/4决赛", R16: "16强", R32: "32强", R64: "64强" };
const ZH_TOURNAMENTS = [
  ["World Tour Finals", "世界巡回赛总决赛"], ["All England", "全英公开赛"], ["Asian Games", "亚运会"],
  ["World Championships", "世锦赛"], ["Olympic", "奥运会"], ["Sudirman Cup", "苏迪曼杯"], ["Thomas", "汤姆斯杯"],
  ["Uber", "尤伯杯"], ["Asia Championships", "亚锦赛"], ["Malaysia Open", "马来西亚公开赛"],
  ["Malaysia Masters", "马来西亚大师赛"], ["India Open", "印度公开赛"], ["Indonesia Masters", "印尼大师赛"],
  ["Indonesia Open", "印尼公开赛"], ["Thailand Masters", "泰国大师赛"], ["Thailand Open", "泰国公开赛"],
  ["German Open", "德国公开赛"], ["Orleans Masters", "奥尔良大师赛"], ["Swiss Open", "瑞士公开赛"],
  ["Spain Masters", "西班牙大师赛"], ["Singapore Open", "新加坡公开赛"], ["Australian Open", "澳大利亚公开赛"],
  ["Japan Open", "日本公开赛"], ["Masters Japan", "日本大师赛"], ["China Open", "中国公开赛"],
  ["China Masters", "中国大师赛"], ["Macau Open", "澳门公开赛"], ["Hong Kong Open", "香港公开赛"],
  ["Taipei Open", "台北公开赛"], ["Korea Open", "韩国公开赛"], ["Korea Masters", "韩国大师赛"],
  ["Arctic Open", "北极公开赛"], ["Denmark Open", "丹麦公开赛"], ["French Open", "法国公开赛"],
  ["Hylo Open", "许洛公开赛"], ["HYLO Open", "许洛公开赛"], ["Syed Modi", "赛义德·莫迪国际赛"],
  ["Canada Open", "加拿大公开赛"], ["US Open", "美国公开赛"], ["Vietnam Open", "越南公开赛"],
];
const zhTournament = (t) => { const h = ZH_TOURNAMENTS.find(([en]) => (t || "").indexOf(en) >= 0); return h ? h[1] : shortTitle(t); };
const title = (ev, zh) => (zh ? zhTournament(ev.title) : shortTitle(ev.title));
const cname = (c, zh) => (zh && c.name_zh ? c.name_zh : c.short || c.name);
// Narrow matchup columns: a Chinese doubles pair becomes its two surnames ("梁伟铿 / 王昶" → "梁王").
const pairShort = (name) => {
  const parts = String(name).split(" / ");
  return parts.length > 1 && parts.every((p) => /^[\u4e00-\u9fff]{2,3}$/.test(p)) ? parts.map((p) => p[0]).join("") : name;
};
const round = (ev, zh) => { const r = (ev.subtitle || "").split(" vs ")[0]; return zh ? ZH_ROUNDS[r] || r : r; };

// ---------- images (cached on disk) ----------
const fm = FileManager.local();
const IMG_DIR = fm.joinPath(fm.documentsDirectory(), "sports-tracker/img");
if (!fm.fileExists(IMG_DIR)) fm.createDirectory(IMG_DIR, true);

// Widgets have tight memory limits, so images are kept tiny: flags are emoji, and NHL logos
// (SVG upstream, unsupported) come from ESPN's resizer at 96 px.
const ESPN_NHL = { SJS: "sj", LAK: "la", NJD: "nj", TBL: "tb", UTA: "utah", VGK: "vgk", WSH: "wsh", MTL: "mtl" };
function pngUrl(url) {
  if (!url) return null;
  if (url.startsWith("https://media.formula1.com/")) return url; // f_png: already PNG
  const nhl = url.match(/nhl\/svg\/([A-Z]{3})_/);
  if (!nhl) return null; // everything else uses emoji flags
  return `https://a.espncdn.com/combiner/i?img=/i/teamlogos/nhl/500/${ESPN_NHL[nhl[1]] || nhl[1].toLowerCase()}.png&w=96&h=96`;
}

// ISO3 / IOC country code -> flag emoji (Chinese Taipei shows as text, like BWF does).
const ISO2 = { USA: "US", CHN: "CN", KOR: "KR", JPN: "JP", INA: "ID", IDN: "ID", MAS: "MY", MYS: "MY", IND: "IN",
  THA: "TH", DEN: "DK", DNK: "DK", FRA: "FR", HKG: "HK", SGP: "SG", SIN: "SG", GBR: "GB", ENG: "GB", GER: "DE",
  DEU: "DE", CAN: "CA", AUS: "AU", ESP: "ES", NED: "NL", NLD: "NL", BEL: "BE", ITA: "IT", MEX: "MX", BRA: "BR",
  QAT: "QA", UAE: "AE", ARE: "AE", KSA: "SA", SAU: "SA", BRN: "BH", BHR: "BH", AZE: "AZ", MON: "MC", MCO: "MC",
  AUT: "AT", HUN: "HU", SUI: "CH", CHE: "CH", VIE: "VN", VNM: "VN", PHI: "PH", TUR: "TR", UKR: "UA", BUL: "BG",
  POL: "PL", SWE: "SE", NOR: "NO", FIN: "FI", IRL: "IE", NZL: "NZ", RSA: "ZA", ISR: "IL", POR: "PT", PRT: "PT",
  CZE: "CZ", MAC: "MO", SCO: "GB", BAH: "BH", TPE: "TW", TWN: "TW" };
function flag(code) {
  if (!code) return "";
  if (code === "TPE") return "TPE";
  const two = ISO2[code] || (code.length === 2 ? code : null);
  return two ? String.fromCodePoint(...[...two.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0))) : code;
}

async function image(url) {
  url = pngUrl(url);
  if (!url) return null;
  const path = fm.joinPath(IMG_DIR, url.replace(/[^a-z0-9]/gi, "_").slice(-120));
  if (fm.fileExists(path)) return fm.readImage(path);
  try {
    const img = await new Request(url).loadImage();
    fm.writeImage(path, img);
    return img;
  } catch (e) { return null; }
}

// ---------- widget building blocks ----------
// F1 racing type: heavy italic, like the desktop card.
const raceFont = (size) => new Font("HelveticaNeue-BoldItalic", size);
const F1_RED = "#ff2a1f";
function txt(stack, s, size, color, weight) {
  const t = stack.addText(String(s == null ? "" : s));
  t.font = weight === "race" ? raceFont(size) : weight === "heavy" ? Font.heavySystemFont(size) : weight === "bold" ? Font.boldSystemFont(size)
    : weight === "semi" ? Font.semiboldSystemFont(size) : weight === "round" ? Font.boldRoundedSystemFont(size)
    : Font.systemFont(size);
  t.textColor = color || C.text;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.6;
  return t;
}
const hstack = (p, spacing) => { const s = p.addStack(); s.layoutHorizontally(); s.centerAlignContent(); if (spacing != null) s.spacing = spacing; return s; };
const vstack = (p, spacing) => { const s = p.addStack(); s.layoutVertically(); if (spacing != null) s.spacing = spacing; return s; };

async function img(stack, url, w, h, radius) {
  const i = await image(url);
  if (!i) return null;
  const wi = stack.addImage(i);
  wi.imageSize = new Size(w, h || w);
  if (radius) wi.cornerRadius = radius;
  return wi;
}

function gradient(c1, a1, c2, a2) {
  const g = new LinearGradient();
  g.colors = [new Color(c1, a1), new Color(c2, a2)];
  g.locations = [0, 1];
  g.startPoint = new Point(0, 0);
  g.endPoint = new Point(1, 1);
  return g;
}

function pill(stack, s, color) {
  const p = stack.addStack();
  p.backgroundColor = color;
  p.cornerRadius = 4;
  p.setPadding(1, 4, 1, 4);
  txt(p, s, 8, C.text, "heavy");
}

// Circuit outline with S1/S2/S3 colours, drawn to an image.
function trackImage(track, w, maxH) {
  if (!track || !track.points) return null;
  const pad = 4, scale = Math.min((w - pad * 2) / track.w, ((maxH || 1e9) - pad * 2) / track.h), h = track.h * scale + pad * 2;
  w = track.w * scale + pad * 2;
  const ctx = new DrawContext();
  ctx.size = new Size(w, h);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const P = (p) => new Point(pad + p[0] * scale, pad + p[1] * scale);
  const pts = track.points;
  const cuts = track.sectors || [];
  const bounds = cuts.length === 2 ? [0, cuts[0], cuts[1], pts.length] : [0, pts.length];
  const outline = new Path();
  outline.move(P(pts[0]));
  pts.slice(1).concat([pts[0]]).forEach((p) => outline.addLine(P(p)));
  ctx.addPath(outline);
  ctx.setStrokeColor(new Color("#000000", 0.5));
  ctx.setLineWidth(5);
  ctx.strokePath();
  for (let i = 0; i < bounds.length - 1; i++) {
    const path = new Path();
    path.move(P(pts[bounds[i]]));
    for (let k = bounds[i] + 1; k <= Math.min(bounds[i + 1], pts.length - 1); k++) path.addLine(P(pts[k]));
    if (bounds[i + 1] >= pts.length) path.addLine(P(pts[0]));
    ctx.addPath(path);
    ctx.setStrokeColor(new Color(cuts.length === 2 ? SECTOR[i] : "#ffffff"));
    ctx.setLineWidth(2.6);
    ctx.strokePath();
  }
  const s = P(pts[0]);
  ctx.setFillColor(Color.white());
  ctx.fillEllipse(new Rect(s.x - 2.5, s.y - 2.5, 5, 5));
  return ctx.getImage();
}

// A hex colour mixed with white until it is at least `min` bright (0-255) (= desktop lighten).
function lighten(hex, min) {
  const n = /^#[0-9a-f]{6}$/i.test(hex || "") ? parseInt(hex.slice(1), 16) : 0x888888;
  let c = [n >> 16, (n >> 8) & 255, n & 255];
  const luma = (v) => 0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2];
  for (let i = 0; i < 20 && luma(c) < min; i++) c = c.map((v) => v + (255 - v) * 0.1);
  return "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
}

// Official team emblem from Formula 1's image CDN (= desktop teamLogo).
const TEAM_SLUGS = [["ferrari", "ferrari"], ["red bull", "redbullracing"], ["racing bulls", "racingbulls"], ["rb f1", "racingbulls"],
  ["mercedes", "mercedes"], ["mclaren", "mclaren"], ["aston", "astonmartin"], ["alpine", "alpine"], ["williams", "williams"],
  ["haas", "haasf1team"], ["audi", "audi"], ["sauber", "audi"], ["cadillac", "cadillac"]];
function teamLogo(team, h) {
  const t = String(team || "").toLowerCase();
  const hit = TEAM_SLUGS.find(([k]) => t.includes(k) && !(k === "red bull" && t.includes("racing bulls")));
  return hit ? `https://media.formula1.com/image/upload/c_fit,h_${h || 160}/f_png/q_auto/v1740000000/common/f1/2026/${hit[1]}/2026${hit[1]}logo.webp` : null;
}

// Five start lights: one more lit per day as the session nears; all off once live.
function lightsImage(ev) {
  const days = Math.floor((Date.parse(ev.start) - Date.now()) / DAY);
  const lit = ev.status === "live" ? 0 : Math.max(0, Math.min(5, 5 - days));
  const d = 6, gap = 3, pad = 3, w = pad * 2 + d * 5 + gap * 4, h = d + pad * 2;
  const ctx = new DrawContext();
  ctx.size = new Size(w, h);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const bg = new Path();
  bg.addRoundedRect(new Rect(0, 0, w, h), 3, 3);
  ctx.addPath(bg);
  ctx.setFillColor(new Color("#0b0b0d"));
  ctx.fillPath();
  for (let i = 0; i < 5; i++) {
    ctx.setFillColor(new Color(i < lit ? F1_RED : "#7a2c2c"));
    ctx.fillEllipse(new Rect(pad + i * (d + gap), pad, d, d));
  }
  return ctx.getImage();
}

function mix(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("");
}
// Colour at t (0-1) along evenly spaced stops.
function stopColor(colors, t) {
  const k = Math.min(colors.length - 2, Math.floor(t * (colors.length - 1)));
  return mix(colors[k], colors[k + 1], t * (colors.length - 1) - k);
}

// Widget background painted as one image: horizontal colour bands (left→right gradient each),
// optionally with a chequered strip on top. iOS stretches a background image to the real widget
// size, so nothing depends on knowing the exact widget width.
function bandsBackground(size, bands) {
  const ctx = new DrawContext();
  ctx.size = size;
  ctx.opaque = true;
  ctx.respectScreenScale = false; // 1x is enough for soft gradients and saves ~90% memory vs 3x
  ctx.setFillColor(new Color("#14141a"));
  ctx.fillRect(new Rect(0, 0, size.width, size.height));
  let y = 0;
  const strips = 48;
  for (const band of bands) {
    const h = Math.round(size.height * band.share);
    for (let i = 0; i < strips; i++) {
      // Opaque strips (alpha pre-mixed over the base) so the 1 px overlaps don't show as seams.
      ctx.setFillColor(new Color(mix("#14141a", stopColor(band.colors, i / (strips - 1)), band.alpha || 1)));
      if (!band.carbon) { ctx.fillRect(new Rect((size.width * i) / strips, y, size.width / strips + 1, h)); continue; }
      // F1: diagonal gradient, so the strips lean (drawn beyond both sides to fill the corners).
      const lean = h * 0.45, step = (size.width + lean) / strips, x = i * step;
      const p = new Path();
      p.move(new Point(x, y)); p.addLine(new Point(x + step + 1, y));
      p.addLine(new Point(x + step + 1 - lean, y + h)); p.addLine(new Point(x - lean, y + h)); p.closeSubpath();
      ctx.addPath(p);
      ctx.fillPath();
    }
    if (band.carbon) { // faint carbon weave
      ctx.setStrokeColor(new Color("#ffffff", 0.035));
      ctx.setLineWidth(1);
      for (let x = -h; x < size.width; x += 5) {
        const p = new Path(); p.move(new Point(x, y)); p.addLine(new Point(x + h, y + h));
        ctx.addPath(p); ctx.strokePath();
      }
    }
    if (band.checker) {
      const sq = 3;
      for (let x = 0; x < size.width; x += sq) {
        for (let r = 0; r < 2; r++) {
          ctx.setFillColor(new Color(((x / sq + r) % 2) ? "#111111" : "#ffffff", 0.6));
          ctx.fillRect(new Rect(x, y + r * sq, sq, sq));
        }
      }
    }
    y += h;
  }
  return ctx.getImage();
}

const BAND_COLORS = (sport) => sport.id === "f1" ? f1Stops(sport) : sport.id === "badminton" ? ["#0e7052", "#0a2a20"]
  : sport.subjects.length === 1 && sport.subjects[0].color ? [darken(sport.subjects[0].color, 95), sport.subjects[0].color.toLowerCase() === "#006d75" ? "#0c2a2e" : "#14161a"]
  : ["#2a2d35", "#14161a"]; // several teams: neutral, each card has its team's colour

function addImage(stack, image) {
  const wi = stack.addImage(image);
  wi.imageSize = image.size;
  return wi;
}

// ---------- F1 ----------
function f1Colors(sport) {
  return [(sport.subjects[0] || {}).color || "#ED1131", (sport.subjects[1] || {}).color || "#4781D7"];
}

// First driver's colour -> near black -> second driver's colour (= the desktop card).
const f1Stops = (sport) => { const [a, b] = f1Colors(sport); return [mix("#14141a", a, 0.62), "#17171d", mix("#14141a", b, 0.6)]; };

// Text rows aligned to a side: Scriptable's vertical stacks can't align their children.
function line(parent, side, fill) {
  const r = hstack(parent, side === "center" ? 0 : 3);
  if (side !== "left") r.addSpacer();
  fill(r);
  if (side !== "right") r.addSpacer();
}

// Text drawn at exact positions. A flexible spacer is at least ~8 pt wide on iOS, so centring text
// in a narrow column with spacers would cut it off. items: [text, centre x, y, size, color, font]
function textImage(w, h, items) {
  const ctx = new DrawContext();
  ctx.size = new Size(w, h);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  ctx.setTextAlignedCenter();
  for (const [s, x, y, size, color, font] of items) {
    ctx.setFont(font || raceFont(size));
    ctx.setTextColor(color);
    ctx.drawTextInRect(String(s), new Rect(x - 30, y, 60, size * 1.4));
  }
  return ctx.getImage();
}

// DAYS : HRS : MIN (static: iOS refreshes widgets every 15+ min).
function f1Digits(parent, ev, size, colWidth) {
  const p = parts(Date.parse(ev.start) - Date.now()), unitSize = size > 22 ? 7 : 6, sep = 9, items = [];
  [["DAYS", p.d], ["HRS", p.h], ["MIN", p.m]].forEach(([unit, n], i) => {
    const x = i * (colWidth + sep) + colWidth / 2;
    if (i) items.push([":", x - (colWidth + sep) / 2, 0, Math.round(size * 0.85), new Color("#ffffff", 0.3)]);
    items.push([String(n).padStart(2, "0"), x, 0, size, C.text]);
    items.push([unit, x, size * 1.17, unitSize, C.dim, Font.boldSystemFont(unitSize)]);
  });
  addImage(parent, textImage(colWidth * 3 + sep * 2, Math.ceil(size * 1.17 + unitSize * 1.3), items));
}

// Countdown panel (= desktop .count): red edge, DAYS : HRS : MIN, session and start time.
function f1Count(parent, ev, big, compact) {
  const h = big ? 46 : compact ? 33 : 36, box = hstack(parent, 0);
  box.size = new Size(0, h);
  box.cornerRadius = 9;
  box.backgroundColor = new Color("#000000", 0.42);
  const edge = box.addStack();
  edge.size = new Size(3, h);
  edge.backgroundColor = new Color(F1_RED);
  edge.addSpacer();
  box.addSpacer(big ? 8 : 6);
  if (ev.status === "live") {
    txt(box, "LIGHTS OUT", big ? 24 : 19, C.win, "race");
  } else {
    f1Digits(box, ev, big ? 27 : 20, big ? 40 : 31);
  }
  const when = vstack(box, big ? 3 : 1);
  line(when, "right", (r) => { txt(r, String(ev.subtitle || "").toUpperCase(), big ? 11 : 10, C.text, "race"); addImage(r, lightsImage(ev)); });
  line(when, "right", (r) => { txt(r, relDay(ev, T.en), 9, C.dim); txt(r, clock(ev.start), big ? 15 : 13, C.text, "race"); });
  box.addSpacer(8);
}

// Driver row background: team colour fading to dark over the faint team emblem (= desktop .tlogo).
// The emblem is painted first and covered at 80-88%, because DrawContext can't draw images translucent.
async function driverBackground(s, w, h, hot) {
  const W = Math.round(w) * 2, H = Math.round(h) * 2, ctx = new DrawContext();
  ctx.size = new Size(W, H);
  ctx.opaque = true;
  ctx.respectScreenScale = false; // already 2x
  ctx.setFillColor(new Color("#17171d"));
  ctx.fillRect(new Rect(0, 0, W, H));
  const url = teamLogo(s.team), logo = url ? await image(url) : null;
  if (logo) {
    const lh = H * 1.35, lw = (lh * logo.size.width) / logo.size.height;
    ctx.drawImageInRect(logo, new Rect(W * 0.45 - lw / 2, (H - lh) / 2, lw, lh));
  }
  const c = hot ? "#ffb340" : s.color || "#888888", n = 40;
  for (let i = 0; i < n; i++) { // whole pixels: translucent strips must not overlap
    const x0 = Math.round((W * i) / n), x1 = Math.round((W * (i + 1)) / n);
    ctx.setFillColor(new Color(mix(mix("#17171d", c, 0.62), mix("#17171d", c, 0.16), i / (n - 1)), w < 200 ? 0.88 : 0.8)); // fainter where text sits on it
    ctx.fillRect(new Rect(x0, 0, x1 - x0, H));
  }
  return ctx.getImage();
}

const shortTeam = (t) => String(t || "").replace(/ (Racing|F1 Team)$/, "");

// One driver: number, name + team, latest result and championship place. `wide` = a full-width row.
// The stack itself stretches (width 0); `w` only sets the proportions of its background.
async function f1Driver(parent, s, w, h, wide) {
  const low = h < 34; // short rows need smaller text
  const r = hstack(parent, 4);
  r.size = new Size(0, h);
  r.setPadding(0, 6, 0, 8);
  r.cornerRadius = 7;
  r.backgroundImage = await driverBackground(s, w, h, isHot(s.last));
  const ns = wide ? 21 : 17, nw = wide ? 28 : 23;
  addImage(r, textImage(nw, Math.ceil(ns * 1.2), [[s.badge, nw / 2, 0, ns, new Color(lighten(s.color, 138))]]));
  const who = vstack(r, 0);
  txt(who, s.short, wide && !low ? 16 : 13, C.text, "race");
  txt(who, shortTeam(s.team), wide && !low ? 9 : 7, C.dim);
  r.addSpacer();
  const lt = latestF1(s), rk = s.ranking, ch = rk && rk.change;
  // Places gained or lost since the last round.
  const moved = (x, n) => { if (n) txt(x, n > 0 ? `▲${n}` : `▼${-n}`, 7, n > 0 ? C.win : C.loss, "bold"); };
  const stat = (value, label, change) => {
    const col = vstack(r, 0);
    col.size = new Size(wide ? 58 : 34, 0);
    line(col, "right", (x) => {
      txt(x, value, wide && !low ? 17 : 13, C.text, "race");
      if (wide) moved(x, change);
    });
    line(col, "right", (x) => { txt(x, label, wide && !low ? 9 : 7, C.dim); if (!wide) moved(x, change); });
  };
  stat(lt.value, wide ? lt.label : "LATEST");
  stat(rk ? `P${rk.position}` : "–", rk && (wide || !ch) ? `${Math.round(rk.points)} pts` : "", ch); // narrow: no room for both
}

// opts.compact: the band of the three-sport large widget; opts.rows: full-width driver rows;
// opts.full: F1 has the large widget to itself (bigger, with the weekend sessions).
async function f1Block(parent, sport, opts) {
  const ev = (sport.subjects.find((s) => s.next) || {}).next;
  const gap = opts.compact ? 3 : 6, width = largeSize().width - 28;
  const top = hstack(parent, 6);
  const left = vstack(top, 1);
  const lbl = hstack(left, 5);
  txt(lbl, "F1", opts.compact ? 11 : 13, new Color(F1_RED), "race");
  if (sport.next_round) pill(lbl, `ROUND ${sport.next_round}`, new Color("#ffffff", 0.16));
  if (ev && ev.status === "live") pill(lbl, "LIVE", C.live);
  if (ev && ev.location) txt(lbl, ev.location, 9, C.dim);
  if (ev) {
    const row = hstack(left, 5);
    if (ev.country) txt(row, flag(ev.country), opts.compact ? 14 : 16);
    txt(row, shortTitle(ev.title).toUpperCase(), opts.compact ? 16 : 19, C.text, "race");
  } else {
    txt(left, "Season complete", 12, C.dim);
  }
  top.addSpacer();
  if (ev && ev.track && opts.track) {
    const im = trackImage(ev.track, 96, opts.compact ? 32 : opts.full ? 58 : 42);
    if (im) addImage(top, im);
  }
  if (ev) { parent.addSpacer(gap); f1Count(parent, ev, opts.full, opts.compact); }
  const n = sport.subjects.length, sessions = opts.full && n <= 4; // more drivers need the room
  if (ev && sessions && (ev.sessions || []).length) {
    parent.addSpacer(gap);
    const strip = hstack(parent, 4);
    for (const x of ev.sessions) {
      const c = vstack(strip, 0), on = x.start === ev.start;
      c.setPadding(4, 2, 4, 2);
      c.cornerRadius = 5;
      c.backgroundColor = on ? new Color(mix("#14141a", f1Colors(sport)[0], 0.75)) : new Color("#ffffff", 0.08);
      line(c, "center", (r) => txt(r, { "Sprint Quali": "SQ", Sprint: "SPR", Qualifying: "QUALI", Race: "RACE" }[x.name] || x.name, 11, x.status === "final" ? C.dim : C.text, "race"));
      line(c, "center", (r) => txt(r, weekday(x.start), 8, C.dim));
    }
  }
  if (opts.rows) {
    const h = opts.full ? Math.min(52, Math.floor((sessions ? 172 : 212) / n) - 5) : Math.min(42, Math.floor((opts.height - 88) / n) - 4); // room left
    for (const s of sport.subjects) { parent.addSpacer(opts.full ? 5 : 4); await f1Driver(parent, s, width, h, true); }
    return;
  }
  parent.addSpacer(gap);
  const h = opts.compact ? Math.max(27, Math.min(36, Math.floor(((opts.height || 0) - 72) / Math.ceil(n / 2)) - 3)) : 34;
  if (n === 1) { await f1Driver(parent, sport.subjects[0], width, h, true); return; }
  for (let i = 0; i < n; i += 2) {
    if (i) parent.addSpacer(gap);
    const two = sport.subjects.slice(i, i + 2), pair = hstack(parent, 6);
    for (const s of two) await f1Driver(pair, s, two.length > 1 ? (width - 6) / 2 : width, h, two.length === 1);
  }
}

// Small widget: next session with the countdown and where the drivers stand.
function f1Small(w, sport, ev) {
  w.setPadding(14, 12, 12, 12);
  const lbl = hstack(w, 5);
  txt(lbl, "F1", 13, new Color(F1_RED), "race");
  if (ev.status === "live") pill(lbl, "LIVE", C.live);
  lbl.addSpacer();
  if (ev.country) txt(lbl, flag(ev.country), 14);
  w.addSpacer(2);
  txt(w, shortTitle(ev.title).toUpperCase(), 16, C.text, "race"); // shrinks to fit
  w.addSpacer();
  if (ev.status === "live") txt(w, "LIGHTS OUT", 20, C.win, "race");
  else {
    f1Digits(w, ev, 25, 36);
  }
  w.addSpacer(4);
  txt(w, String(ev.subtitle || "").toUpperCase(), 10, C.text, "race");
  txt(w, `${relDay(ev, T.en)} ${clock(ev.start)}`, 9, isHot(ev) ? C.amber : C.dim);
  w.addSpacer(4);
  const who = hstack(w, 4);
  for (const s of sport.subjects) {
    if (!s.ranking) continue;
    txt(who, s.short, 11, new Color(lighten(s.color, 138)), "race");
    txt(who, `P${s.ranking.position}`, 11, C.text, "race");
    who.addSpacer(4);
  }
}

// Pirelli compound initial in its colour (= desktop Tyre).
const TYRES = { SOFT: "#ff3333", MEDIUM: "#ffd12e", HARD: "#f0f0ec", INTERMEDIATE: "#43b02a", WET: "#0067ad" };
const tyreHTML = (c) => (c && TYRES[c] ? `<span class="tyre" style="color:${TYRES[c]}">${c[0]}</span>` : `<span class="tyre"></span>`);

// Latest finished F1 session this weekend (practice/quali/sprint/race), else the last race.
function latestF1(s) {
  const done = ((s.next && s.next.sessions) || []).filter((x) => x.result);
  if (done.length) {
    const x = done[done.length - 1];
    return { value: x.result.summary, label: { Qualifying: "Quali", "Sprint Quali": "Sprint Q" }[x.name] || x.name };
  }
  const l = s.last;
  return { value: l && l.result ? l.result.summary : "–", label: l ? shortTitle(l.title).replace(" GP", "") : "" };
}

// ---------- NHL ----------
// Faint ice markings drawn as the matchup background (same layout as the desktop RinkLines).
// tint: { color, right } = the followed team's colour, strongest on its side.
function rinkImage(tint) {
  const w = 400, h = 100;
  const ctx = new DrawContext();
  ctx.size = new Size(w, h);
  ctx.opaque = false;
  ctx.respectScreenScale = false; // faint lines; 1x keeps widget memory low
  if (tint) {
    for (let i = 0; i < 40; i++) {
      const t = i / 39;
      ctx.setFillColor(new Color(mix(darken(tint.color, 105), "#1a1e24", Math.min(1, (tint.right ? 1 - t : t) * 1.35))));
      ctx.fillRect(new Rect(i * 10, 0, 10, h));
    }
  }
  const line = (x1, y1, x2, y2, color, width) => {
    const p = new Path(); p.move(new Point(x1, y1)); p.addLine(new Point(x2, y2));
    ctx.addPath(p); ctx.setStrokeColor(color); ctx.setLineWidth(width); ctx.strokePath();
  };
  const red = new Color("#ff453a", 0.3), blue = new Color("#0a84ff", 0.32);
  line(20, 8, 20, 92, red, 1.2); line(380, 8, 380, 92, red, 1.2);
  line(118, 0, 118, 100, blue, 2.5); line(282, 0, 282, 100, blue, 2.5);
  line(200, 0, 200, 9, new Color("#ff453a", 0.45), 2.5); line(200, 91, 200, 100, new Color("#ff453a", 0.45), 2.5);
  ctx.setFillColor(new Color("#0a84ff", 0.16));
  ctx.fillEllipse(new Rect(11, 41, 18, 18)); ctx.fillEllipse(new Rect(371, 41, 18, 18));
  return ctx.getImage();
}

function streakOf(c) {
  const m = (c.form || "").match(/·\s*([A-Z]+)(\d+)/);
  return m ? { code: m[1], n: m[2] } : null;
}

// Widget background: bright team colours (Penguins gold) darkened until white text is readable.
function darken(hex, max) {
  const n = /^#[0-9a-f]{6}$/i.test(hex || "") ? parseInt(hex.slice(1), 16) : 0x2a2d35;
  const c = [n >> 16, (n >> 8) & 255, n & 255];
  const k = Math.min(1, max / (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] || 1));
  return "#" + c.map((v) => Math.round(v * k).toString(16).padStart(2, "0")).join("");
}

async function nhlBlock(parent, sport, opts) {
  const s = sport.subjects[0];
  const accent = !s.color || s.color.toLowerCase() === "#006d75" ? C.teal : new Color(lighten(s.color, 205));
  const r = s.ranking;
  const h = hstack(parent, 5);
  await img(h, s.image, 16);
  txt(h, "NHL", 9, C.dim, "bold");
  h.addSpacer();
  if (r) txt(h, `${r.label} #${r.position} · ${r.points} pts`, 9, accent, "bold");
  if (r && r.change) txt(h, r.change > 0 ? `▲${r.change}` : `▼${-r.change}`, 9, new Color(r.change > 0 ? "#30d158" : "#ff6961"), "bold"); // since last game
  if (r && r.note && opts.note) txt(parent, r.note, 9, C.dim);
  parent.addSpacer(3);
  const ev = s.next;
  if (ev && ev.competitors) {
    // Matchup on a faint ice sheet.
    const m = hstack(parent, 6);
    m.setPadding(opts.compact ? 3 : 6, 4, opts.compact ? 3 : 6, 4);
    m.cornerRadius = 12;
    m.backgroundColor = isHot(ev) && ev.status !== "live" ? new Color("#ffb340", 0.16) : new Color("#e1f5ff", 0.07);
    m.backgroundImage = rinkImage();
    // Equal fixed-width team columns with centred contents keep the time dead centre.
    const team = async (c) => {
      const t = vstack(m, 1);
      t.size = new Size(58, 0);
      await centred(t, (r) => img(r, c.logo, opts.compact ? 20 : 26));
      await centred(t, (r) => txt(r, c.short, 11, C.text, "heavy"));
      if (!opts.compact) {
        if (c.record) await centred(t, (r) => txt(r, c.record, 8, C.dim));
        await centred(t, (r) => streakPill(r, c));
      }
    };
    await team(ev.competitors[0]);
    const mid = vstack(m, 1);
    const line = (fill) => { const r = hstack(mid); r.addSpacer(); fill(r); r.addSpacer(); };
    // No live score in widgets (iOS refreshes them too rarely); the detail page has it.
    line((r) => txt(r, clock(ev.start), opts.compact ? 15 : 18, C.text, "semi"));
    if (ev.status === "live") line((r) => txt(r, "● LIVE", 9, C.live, "bold"));
    else {
      line((r) => txt(r, `${relDay(ev, T.en)} · ${countdown(ev)}`, 9, accent, "semi"));
    }
    await team(ev.competitors[1]);
  } else {
    txt(parent, "No upcoming games", 11, C.dim);
  }
  if (s.last && s.last.competitors) {
    parent.addSpacer(opts.compact ? 2 : 5);
    await lastGame(parent, s, opts.compact ? 20 : 27);
  }
}

async function centred(parent, fill) {
  const r = hstack(parent, 0);
  r.addSpacer();
  await fill(r);
  r.addSpacer();
}

function streakPill(row, c) {
  const st = streakOf(c);
  if (st) pill(row, `${st.code}${st.n}`, new Color(st.code === "W" ? "#30d158" : "#ff453a", 0.45));
}

// Last game as a scoreboard capsule: away · FINAL · home, loser dimmed. Both sides stretch
// equally, so FINAL sits in the middle.
async function lastGame(parent, s, h) {
  const last = s.last, row = hstack(parent, 0);
  row.size = new Size(0, h);
  row.setPadding(0, 8, 0, 8);
  row.cornerRadius = 9;
  row.backgroundColor = isHot(last) ? new Color("#ffb340", 0.16) : new Color("#000000", 0.3);
  const [a, b] = last.competitors;
  const col = (c) => (c.winner === false ? C.faint : C.text);
  const o = (last.result || {}).outcome;
  const left = hstack(row, 5);
  left.size = new Size(0, h);
  await img(left, a.logo, 16);
  txt(left, a.short, 10, col(a), "bold");
  txt(left, a.score, 15, col(a), "round");
  left.addSpacer();
  const suffix = ((last.result || {}).summary || "").match(/\b(OT|SO)\b/);
  const mid = vstack(row, 0);
  mid.size = new Size(70, 0);
  await centred(mid, (r) => txt(r, `FINAL${suffix ? "/" + suffix[1] : ""}`, 8, C.dim, "heavy"));
  if (h >= 24) await centred(mid, (r) => txt(r, relDay(last, T.en), 8, C.faint));
  const right = hstack(row, 5);
  right.size = new Size(0, h);
  right.addSpacer();
  txt(right, b.score, 15, col(b), "round");
  txt(right, b.short, 10, col(b), "bold");
  await img(right, b.logo, 16);
  if (o) pill(right, o === "win" ? "W" : "L", o === "win" ? new Color("#30d158", 0.5) : new Color("#ff453a", 0.5));
}

// ---- NHL in the large widget: every team gets the same height, and the content follows from it ----

// Next game in a box of height h: both teams with their streaks, time in the middle.
async function matchup(parent, s, h) {
  const ev = s.next, m = hstack(parent, 0);
  m.size = new Size(0, h);
  m.setPadding(0, 6, 0, 6);
  m.cornerRadius = 11;
  if (!ev || !ev.competitors) {
    m.backgroundColor = new Color("#000000", 0.25);
    m.addSpacer();
    await img(m, s.image, 18);
    txt(m, `  ${s.short} · No upcoming games`, 10, C.dim);
    m.addSpacer();
    return;
  }
  const [a, b] = ev.competitors, big = h >= 78;
  m.backgroundImage = rinkImage({ color: s.color || "#444444", right: b.short === s.short });
  const names = async (t, c, wrap) => {
    await wrap(t, (r) => txt(r, c.short, big ? 14 : h >= 38 ? 13 : 12, C.text, "heavy"));
    if (h >= 50 && c.record) await wrap(t, (r) => txt(r, c.record, 8, C.dim));
    await wrap(t, (r) => streakPill(r, c));
  };
  const team = async (c, right) => {
    if (big) { // logo above the name
      const t = vstack(m, 1);
      t.size = new Size(78, 0);
      await centred(t, (r) => img(r, c.logo, Math.min(72, h - 45)));
      await names(t, c, centred);
      return;
    }
    const box = hstack(m, 0); // logo beside the name, mirrored on the right
    const size = Math.min(40, h - 10), logo = () => img(box, c.logo, size);
    box.size = new Size(size + 57, 0); // exact, so no flexible spacer is needed
    if (!right) { await logo(); box.addSpacer(3); }
    const t = vstack(box, 1);
    t.size = new Size(54, 0);
    await names(t, c, centred);
    if (right) { box.addSpacer(3); await logo(); }
  };
  await team(a, false);
  const mid = vstack(m, big ? 2 : 0), accent = new Color(lighten(s.color, 205));
  // No live score in widgets (iOS refreshes them too rarely); the detail page has it.
  await centred(mid, (r) => txt(r, clock(ev.start), h >= 90 ? 24 : h >= 56 ? 20 : 15, C.text, "semi"));
  await centred(mid, (r) => (ev.status === "live" ? txt(r, "● LIVE", 9, C.live, "bold")
    : txt(r, h >= 56 ? `${relDay(ev, T.en)} · ${countdown(ev)}` : relDay(ev, T.en), 9, accent, "semi")));
  await team(b, true);
}

// height = room for the whole block. Many teams: next games only; with room to spare also the
// standing and the last game of each.
async function nhlLarge(parent, sport, height) {
  const n = sport.subjects.length, gap = 4;
  const h = Math.min(270, Math.floor((height - gap * (n - 1)) / n));
  for (let i = 0; i < n; i++) {
    const s = sport.subjects[i], r = s.ranking;
    const last = s.last && s.last.competitors && h >= (n === 1 ? 80 : 104);
    if (i) parent.addSpacer(gap);
    if (!last) { await matchup(parent, s, h); continue; }
    const top = hstack(parent, 5), lastH = h >= 104 ? 24 : 20;
    top.size = new Size(0, 14);
    const accent = new Color(lighten(s.color, 205));
    txt(top, h >= 104 ? s.name : "NHL", 10, C.text, "bold");
    top.addSpacer();
    if (r) txt(top, `${r.label} #${r.position} · ${r.points} pts`, 9, accent, "bold");
    if (r && r.change) txt(top, r.change > 0 ? `▲${r.change}` : `▼${-r.change}`, 9, r.change > 0 ? C.win : C.loss, "bold"); // since last game
    const note = r && r.note && h >= 130;
    if (note) txt(parent, r.note, 9, C.dim);
    parent.addSpacer(2);
    await matchup(parent, s, h - 14 - 2 - 3 - lastH - (note ? 11 : 0));
    parent.addSpacer(3);
    await lastGame(parent, s, lastH);
  }
}

// ---------- Badminton ----------
async function badmintonBlock(parent, sport, opts) {
  const zh = ZH_SPORTS.indexOf(sport.id) >= 0;
  const L = zh ? T.zh : T.en;
  const outer = parent;
  txt(outer, `🏸 ${sport.name}`, 9, new Color("#e1fff0", 0.7), "bold");
  // Large widget: room per subject decides between two lines, three lines, and a roomy card.
  const n0 = sport.subjects.length, per = opts.height ? Math.floor((opts.height - 12) / n0) : 42;
  const card = per >= 72, k = card ? 3 : 0;
  for (const s of sport.subjects) {
    outer.addSpacer(card ? 5 : opts.height ? Math.max(2, Math.min(12, per - 40)) : 3);
    parent = outer;
    if (card) {
      parent = vstack(outer, 4);
      parent.size = new Size(0, Math.min(110, per - 5));
      parent.setPadding(0, 10, 0, 10);
      parent.cornerRadius = 10;
      parent.backgroundColor = new Color("#000000", 0.2);
      parent.addSpacer();
    }
    const h = hstack(parent, 5);
    if (s.country) txt(h, flag(s.country), 11 + k);
    txt(h, s.name, 12 + k, C.text, "bold");
    h.addSpacer();
    const r = s.ranking;
    if (r) {
      txt(h, zh ? ZH_EVENTS[r.label] || r.label : r.label, 10, C.dim, "semi");
      txt(h, `#${r.position}`, 12 + k, GOLD, "round");
      if (r.change) txt(h, r.change > 0 ? `▲${r.change}` : `▼${-r.change}`, 9, r.change > 0 ? C.win : C.loss, "bold");
    }
    const n = s.next;
    const nl = hstack(parent, 4);
    txt(nl, L.next, 9, C.faint, "bold");
    if (n) {
      txt(nl, n.competitors ? `${round(n, zh)} vs ${cname(n.competitors[1], zh)}` : title(n, zh), card ? 11 : 10, C.text);
      nl.addSpacer();
      txt(nl, `${relDay(n, L)} · ${countdown(n, zh)}`, card ? 10 : 9, isHot(n) ? C.amber : C.dim);
    } else {
      txt(nl, L.none, 10, C.dim);
    }
    const l = s.last;
    if (l && l.result && per >= 40) {
      const ll = hstack(parent, 4);
      txt(ll, L.last, 9, C.faint, "bold");
      const opp = l.competitors ? cname(l.competitors[1], zh) : "";
      txt(ll, `${title(l, zh)} ${round(l, zh)} ${l.result.outcome === "win" ? (zh ? "胜" : "W") : (zh ? "负" : "L")} ${opp}`, card ? 11 : 10, C.text);
      ll.addSpacer();
      txt(ll, l.result.summary, card ? 10 : 9, isHot(l) ? C.amber : C.dim, "semi");
    }
    if (card) parent.addSpacer();
  }
}

const BLOCKS = { f1: f1Block, nhl: nhlBlock, badminton: badmintonBlock };

const COURT_GREEN = ["#0e7052", "#0a2a20"]; // badminton theme (BWF court mats are green)
const GOLD = new Color("#ffd76a");

function sportBackground(w, sport) {
  if (sport.id === "f1") { w.backgroundImage = bandsBackground(new Size(170, 170), [{ share: 1, colors: f1Stops(sport), checker: true, carbon: true }]); return; }
  if (sport.id === "badminton") { w.backgroundGradient = gradient(COURT_GREEN[0], 1, COURT_GREEN[1], 1); return; }
  const c = sport.subjects.length === 1 && sport.subjects[0].color;
  w.backgroundGradient = c ? gradient(darken(c, 95), 1, "#0c0e10", 1) : gradient("#2a2d35", 1, "#16181d", 1);
}

// Next thing happening across sports (or within one sport).
function nextUp(data, sportId) {
  if (!data.sports.some((sp) => sp.id === sportId)) sportId = null; // not followed: any sport
  let best = null;
  for (const sp of data.sports) {
    if (sportId && sp.id !== sportId) continue;
    for (const s of sp.subjects) {
      const t = eventTime(s.next);
      if (!best || t < best.t) best = { t, sport: sp, subject: s, ev: s.next };
    }
  }
  return best;
}

function staleNote(w, data, sports) {
  const stale = sports.some((sp) => sp.subjects.some((s) => s.stale));
  if (!stale) return;
  w.addSpacer(2);
  const age = Math.round((Date.now() - Date.parse(data.generated_at)) / 60000);
  txt(w, `⚠ partly stale · ${age} min`, 8, C.amber);
}

// ---------- widgets per size ----------
// Widgets have room for this many subjects per sport: the ones playing soonest, in the followed
// order. The detail page shows everyone.
const WIDGET_SUBJECTS = { f1: 2, nhl: 1, badminton: 2 };
function forWidget(data) {
  const pick = (sp) => {
    const t = sp.subjects.map((s) => eventTime(s.next));
    return sp.subjects.map((_, i) => i).sort((a, b) => (t[a] === t[b] ? a - b : t[a] < t[b] ? -1 : 1))
      .slice(0, WIDGET_SUBJECTS[sp.id] || 2).sort((a, b) => a - b).map((i) => sp.subjects[i]);
  };
  return Object.assign({}, data, { sports: data.sports.map((sp) => Object.assign({}, sp, { subjects: pick(sp) })) });
}

async function smallWidget(data, param) {
  data = forWidget(data);
  const w = new ListWidget();
  const n = nextUp(data, param);
  if (!n || !n.ev) { txt(w, "Nothing scheduled", 12, C.dim); return w; }
  sportBackground(w, n.sport);
  if (n.sport.id === "f1") { f1Small(w, n.sport, n.ev); return w; }
  const zh = ZH_SPORTS.indexOf(n.sport.id) >= 0;
  const L = zh ? T.zh : T.en;
  const ev = n.ev;
  txt(w, n.sport.name, 9, C.dim, "bold");
  w.addSpacer(4);
  txt(w, n.subject.name, 13, C.text, "bold");
  txt(w, ev.competitors ? (zh ? `${round(ev, zh)} vs ${cname(ev.competitors[1], zh)}` : ev.subtitle) : title(ev, zh), 11, C.dim);
  w.addSpacer();
  if (ev.status === "live") pill(w, L.live, C.live);
  txt(w, isDateOnly(ev) ? relDay(ev, L) : clock(ev.start), 24, C.text, "round");
  txt(w, isDateOnly(ev) ? countdown(ev, zh) : `${relDay(ev, L)} · ${countdown(ev, zh)}`, 10, isHot(ev) ? C.amber : C.dim, "semi");
  return w;
}

async function mediumWidget(data, param) {
  data = forWidget(data);
  const sport = nextUp(data, param).sport;
  const w = new ListWidget();
  sportBackground(w, sport);
  if (sport.id === "f1") {
    const L = largeSize();
    w.backgroundImage = bandsBackground(new Size(L.width, Math.round(L.width * 0.47)),
      [{ share: 1, colors: f1Stops(sport), checker: true, carbon: true }]);
    w.setPadding(13, 14, 9, 14);
    await f1Block(w, sport, { track: true, note: true });
  } else {
    w.setPadding(12, 14, 12, 14);
    await BLOCKS[sport.id](w, sport, { track: true, note: true });
  }
  staleNote(w, data, [sport]);
  return w;
}

// Large widget size in points, by screen size (Apple's published widget sizes; 402x874 measured on iOS 27).
function largeSize() {
  const sc = Device.screenSize();
  const w = Math.min(sc.width, sc.height), h = Math.max(sc.width, sc.height);
  const table = [[440, 956, 382, 400], [430, 932, 364, 382], [428, 926, 364, 382], [414, 896, 360, 379],
    [402, 874, 350, 364], [393, 852, 338, 354], [390, 844, 338, 354], [375, 812, 329, 345],
    [360, 780, 329, 345], [414, 736, 348, 357], [375, 667, 321, 324], [320, 568, 292, 311]];
  const hit = table.find(([sw, sh]) => sw === Math.round(w) && sh === Math.round(h));
  return hit ? new Size(hit[2], hit[3]) : new Size(Math.round(w * 0.86), Math.round(w * 0.9));
}

const BAND_PAD = { f1: 11, nhl: 10, badminton: 8 };
// Heights (points) for n subjects in the large widget. Least: enough to show them at all.
function leastHeight(id, n, count) {
  if (id === "f1") return count > 1 ? 72 + 30 * Math.ceil(n / 2) : 280;
  if (id === "nhl") return n === 1 && count > 1 ? 82 : 36 * n;
  return 12 + 30 * n;
}
// Steps the spare height is spent on, in this order: [sport, height for n subjects, all or nothing].
// NHL: 48 shows streaks and records, 108 also the last game. Badminton: 42 adds the last match, 76 is a card.
const UPGRADES = [
  ["nhl", (n) => 48 * n], ["badminton", (n) => 12 + 42 * n, true], ["f1", (n) => 88 + 30 * n, true],
  ["nhl", (n) => 108 * n], ["badminton", (n) => 12 + 76 * n, true], ["f1", (n) => 88 + 42 * n],
];

// What the large widget shows: every sport's next event, then the other followed ones in the
// order they play, as many as fit; then the room left makes the blocks bigger.
function forLarge(data, height) {
  const count = data.sports.length, queue = [];
  const picked = data.sports.map(() => []);
  data.sports.forEach((sp, k) => sp.subjects.forEach((s, i) => queue.push({ k, i, s, t: eventTime(s.next) })));
  queue.sort((a, b) => (a.t === b.t ? a.k - b.k || a.i - b.i : a.t < b.t ? -1 : 1));
  const need = () => data.sports.reduce((sum, sp, k) => sum + BAND_PAD[sp.id] + leastHeight(sp.id, picked[k].length || 1, count), 0);
  const rest = queue.filter((q) => picked[q.k].length || !picked[q.k].push(q.s));
  for (const q of rest) {
    picked[q.k].push(q.s);
    if (need() > height) picked[q.k].pop();
  }
  let spare = Math.max(0, height - need());
  const heights = data.sports.map((sp, k) => BAND_PAD[sp.id] + leastHeight(sp.id, picked[k].length, count));
  for (const [id, target, whole] of UPGRADES) {
    const k = data.sports.findIndex((sp) => sp.id === id);
    if (k < 0) continue;
    const want = BAND_PAD[id] + target(picked[k].length) - heights[k];
    if (want <= 0 || (whole && want > spare)) continue;
    const add = Math.min(want, spare);
    heights[k] += add;
    spare -= add;
  }
  heights.forEach((h, k) => { heights[k] = h + spare / count; });
  const total = heights.reduce((a, b) => a + b, 0);
  return { sports: data.sports.map((sp, k) => Object.assign({}, sp, { subjects: picked[k] })), share: heights.map((h) => h / total) };
}

// Large: one full-bleed colour band per followed sport (F1 / NHL / badminton). The bands and the F1 chequered
// strip are one background image (stretched by iOS to the real size); content stacks are
// transparent with heights in the same proportions.
async function largeWidget(data) {
  const size = largeSize(), { sports, share } = forLarge(data, size.height), count = sports.length;
  const w = new ListWidget();
  w.setPadding(0, 0, 0, 0);
  w.backgroundImage = bandsBackground(size, sports.map((sp, k) => ({
    share: share[k], colors: BAND_COLORS(sp), checker: sp.id === "f1", carbon: sp.id === "f1",
  })));
  for (let k = 0; k < count; k++) {
    const sport = sports[k], box = w.addStack();
    box.layoutVertically();
    // Width 0 = stretch to the widget (rows contain spacers); only the height is fixed.
    box.size = new Size(0, Math.floor(size.height * share[k]));
    box.setPadding(sport.id === "f1" ? 7 : 5, 14, 4, 14);
    box.addSpacer(); // centre the content vertically in its band
    const opts = { track: sport.id === "f1", note: count === 1, full: count === 1, height: Math.floor(size.height * share[k]) - BAND_PAD[sport.id] };
    opts.rows = opts.full || (sport.id === "f1" && opts.height >= 87 + 30 * sport.subjects.length);
    opts.compact = !opts.rows;
    await (sport.id === "nhl" ? nhlLarge(box, sport, opts.height) : BLOCKS[sport.id](box, sport, opts));
    if (sport.subjects.some((x) => x.stale)) txt(box, "⚠ stale", 8, C.amber);
    box.addSpacer();
  }
  return w;
}

function lockScreenWidget(data, param, family) {
  data = forWidget(data);
  const w = new ListWidget();
  const n = nextUp(data, param);
  if (!n || !n.ev) { txt(w, "—", 12); return w; }
  const ev = n.ev;
  const zh = ZH_SPORTS.indexOf(n.sport.id) >= 0;
  const L = zh ? T.zh : T.en;
  const what = ev.competitors ? (n.sport.id === "nhl" ? `${ev.competitors[0].short} @ ${ev.competitors[1].short}` : `vs ${cname(ev.competitors[1], zh)}`)
    : n.sport.id === "f1" ? `${shortTitle(ev.title).replace(" GP", "")} ${ev.subtitle}` : title(ev, zh);
  const when = isDateOnly(ev) ? relDay(ev, L) : `${relDay(ev, L)} ${clock(ev.start)}`;
  if (family === "accessoryInline") { txt(w, `${what} · ${when}`, 12); return w; }
  if (family === "accessoryCircular") {
    w.addSpacer();
    const p = parts(Date.parse(ev.start) - Date.now());
    const big = isDateOnly(ev) ? `${Math.max(0, daysFromToday(ev.start))}d` : p.d ? `${p.d}d` : `${p.h}h`;
    const t1 = txt(w, n.sport.id === "f1" ? "F1" : n.sport.id === "nhl" ? n.subject.short : "🏸", 10, C.text, "bold"); t1.centerAlignText();
    const t2 = txt(w, ev.status === "live" ? "LIVE" : big, 16, C.text, "round"); t2.centerAlignText();
    w.addSpacer();
    return w;
  }
  txt(w, n.sport.id === "f1" ? "F1" : n.sport.id === "nhl" ? "NHL" : n.sport.name, 10, C.dim, "bold");
  txt(w, what, 13, C.text, "bold");
  txt(w, ev.status === "live" ? L.live : `${when} · ${countdown(ev, zh)}`, 11, C.text);
  return w;
}

// ---------- detail page (WebView, interactive) ----------
const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const hex2rgba = (hex, a) => { const n = parseInt((hex || "#888888").slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

function trackSVG(track) {
  if (!track || !track.points) return "";
  const pts = track.points, cuts = track.sectors || [], pad = 4;
  const seg = (a, b) => pts.slice(a, b + 1).concat(b + 1 > pts.length ? [pts[0]] : []).map((p) => p.join(",")).join(" ");
  const bounds = [0, cuts[0] || pts.length, cuts[1] || pts.length, pts.length];
  const lines = cuts.length === 2
    ? [0, 1, 2].map((i) => `<polyline points="${seg(bounds[i], Math.min(bounds[i + 1], pts.length - 1))}" stroke="${SECTOR[i]}"/>`).join("")
    : `<polyline points="${seg(0, pts.length)}" stroke="#fff"/>`;
  return `<div class="trackbox"><svg class="track" viewBox="${-pad} ${-pad} ${track.w + pad * 2} ${track.h + pad * 2}">
    <polyline points="${seg(0, pts.length)}" stroke="rgba(0,0,0,.45)" stroke-width="7"/>${lines}
    <circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="3.4" fill="#fff" stroke="#000"/></svg>
    ${cuts.length === 2 ? `<div class="legend">${["S1", "S2", "S3"].map((t, i) => `<b style="color:${SECTOR[i]}">${t}</b>`).join(" ")}</div>` : ""}</div>`;
}

// Live timing tower (= desktop LiveTower): session + part + clock, every car with tyre, lap, gap, PIT/OUT.
function f1LiveHTML(lv) {
  const racing = lv.session === "Race" || lv.session === "Sprint";
  const hmsSec = (t) => String(t || "").split(":").reduce((a, x) => a * 60 + (+x || 0), 0);
  const clock = lv.final ? (racing && lv.laps ? `${lv.laps} laps` : "") : racing && lv.laps ? `Lap ${lv.laps}${lv.total_laps ? "/" + lv.total_laps : ""}`
    : lv.remaining ? liveClockHTML({ seconds: hmsSec(lv.remaining), as_of: lv.clock_utc, running: lv.running }) : esc(lv.status || "");
  return `<div class="f1t open lvt"><div class="f1t-h"><b class="f1x">${lv.final ? '<em class="fin">FINAL</em>' : '<u class="dot"></u>'} ${esc((lv.session || "").toUpperCase())}${lv.part ? " · " + esc(lv.part) : ""}${lv.flag ? `<em class="flag ${lv.flag === "RED FLAG" ? "red" : "yel"}">${esc(lv.flag)}</em>` : ""}</b><span>${clock}</span></div>`
    + lv.rows.map((r) => `<div class="f1t-r ${r.self ? "me" : ""} ${r.out ? "out" : ""}" ${r.self ? `style="box-shadow:inset 3px 0 0 ${r.color || "#fff"}"` : ""}><span class="p f1x">${r.pos || ""}</span><span class="c" style="background:${r.color || "#888"}"></span><span class="cd f1x">${esc(r.code)}</span><span class="tm">${r.pit ? '<em class="pit">PIT</em>' : r.out ? "OUT" : esc(r.team || "")}</span>${tyreHTML(r.tyre)}<span class="v">${esc(r.value || "–")}</span><span class="x">${esc(r.extra || "")}</span></div>`).join("")
    + `</div>`;
}

function f1HTML(sport) {
  // Live timing only while fresh (the detail page fetches it on open).
  // Live tower (= desktop liveF1): kept while a driver's session is on; the final classification
  // only until LATEST has the result.
  const lv0 = sport.live, age0 = lv0 ? Date.now() - Date.parse(lv0.as_of) : 0;
  const on = sport.subjects.some((x) => x.next && x.next.status === "live");
  const live = lv0 && lv0.rows && lv0.rows.length && (lv0.final ? on
    : !["Finished", "Finalised", "Ends"].includes(lv0.status) && (on || age0 < 10 * 60000)) ? lv0 : null;
  const ev = (sport.subjects.find((s) => s.next) || {}).next;
  const [c1, c2] = f1Colors(sport);
  const carbon = "repeating-linear-gradient(45deg,rgba(255,255,255,.025) 0 2px,transparent 2px 4px),repeating-linear-gradient(-45deg,rgba(0,0,0,.09) 0 2px,transparent 2px 4px)";
  let h = `<section class="card f1" style="background:${carbon},linear-gradient(140deg,${hex2rgba(c1, .6)},rgba(20,20,26,.75) 50%,${hex2rgba(c2, .55)})">
    <h6><span class="f1x logo">F1</span>${sport.next_round ? `<span class="f1x round">ROUND ${sport.next_round}</span>` : ""}</h6>`;
  if (ev) {
    const p = parts(Date.parse(ev.start) - Date.now());
    const days = Math.floor((Date.parse(ev.start) - Date.now()) / DAY);
    const lit = Math.max(0, Math.min(5, 5 - days));
    const lights = ev.status === "live" ? `<span class="f1x lout">LIGHTS OUT</span>`
      : `<span class="lights">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < lit ? "on" : ""}"></i>`).join("")}</span>`;
    h += `<div class="row"><div><div class="gp">${ev.image ? `<img class="flag" src="${esc(ev.image)}">` : ""}<span class="f1x">${esc(shortTitle(ev.title).toUpperCase())}</span></div><div class="dim">${esc(ev.location)}</div></div>${trackSVG(ev.track)}</div>
      <div class="count ${isHot(ev) ? "hot" : ""}"><div><div class="lbl">NEXT · <b>${esc(ev.subtitle)}</b> ${lights}</div>
      <div class="digits">${[["DAYS", p.d], ["HRS", p.h], ["MIN", p.m]].map(([u, n], i) => `${i ? `<span class="f1x sep">:</span>` : ""}<div><b class="f1x">${String(n).padStart(2, "0")}</b><i>${u}</i></div>`).join("")}</div></div>
      <div class="when"><div class="dim">${esc(relDay(ev, T.en))}</div><b class="f1x">${esc(clock(ev.start))}</b></div></div>
      <div class="strip">${(ev.sessions || []).map((s) => `<div class="${s.status === "final" ? "done" : s.start === ev.start ? "next" : ""}" ${s.start === ev.start ? `style="background:linear-gradient(135deg,${hex2rgba(c1, .75)},${hex2rgba(c2, .75)})"` : ""}><div><b class="f1x">${esc({ "Sprint Quali": "SQ", Sprint: "SPR", Qualifying: "QUALI", Race: "RACE" }[s.name] || s.name)}</b><span>${esc(weekday(s.start))} ${esc(clock(s.start).replace(":00", "").replace(" ", "").toLowerCase())}</span>${s.result ? `<em>${sport.subjects.map((d) => { const x = ((d.next || {}).sessions || []).find((y) => y.name === s.name); return x && x.result ? `${d.short} ${x.result.summary}` : ""; }).join(" · ")}</em>` : ""}</div></div>`).join("")}</div>`;
  }
  for (const s of sport.subjects) {
    const l = s.last, r = s.ranking;
    h += `<div class="driver ${isHot(l) ? "hot" : ""}" style="background:linear-gradient(100deg,${hex2rgba(s.color, .4)},${hex2rgba(s.color, .05)} 70%)">
      ${teamLogo(s.team) ? `<img class="tlogo" src="${teamLogo(s.team)}">` : ""}<div class="num f1x" style="color:${lighten(s.color, 138)}">${esc(s.badge)}</div>
      <div class="who"><b class="f1x">${esc(s.short)}</b><div class="dim">${esc(s.team || "")}</div></div>
      ${(() => { // live position overrides LATEST while a session is on
        const me = live && !live.final && live.rows.find((x) => x.code === s.short);
        return me ? `<div class="stat tap" onclick="tbl('last_race')"><i class="lv">LIVE</i><b class="f1x">P${me.pos}</b><span>${esc(me.best || "–")}</span></div>`
          : `<div class="stat tap" onclick="tbl('last_race')"><i>LATEST</i><b class="f1x">${esc(latestF1(s).value)}</b><span>${esc(latestF1(s).label)}</span></div>`;
      })()}
      <div class="stat tap" onclick="tbl('standings')"><i>STANDINGS</i><b class="f1x">${r ? "P" + r.position : "–"}${r ? chgHTML(r.change) : ""}</b><span>${r ? Math.round(r.points) + " pts" : ""}</span></div></div>`;
  }
  // Timing-tower tables, toggled by the stats above.
  if (live) h += f1LiveHTML(live);
  for (const kind of ["last_race", "standings"]) {
    // The "last_race" panel shows the latest finished session of the weekend when there is one.
    const t = kind === "last_race" ? (sport.tables || {}).last_session || (sport.tables || {}).last_race : (sport.tables || {})[kind];
    if (!t) continue;
    h += `<div class="f1t" id="t_${kind}"><div class="f1t-h"><b class="f1x">${esc(shortTitle(t.title).toUpperCase())}</b><span>${esc(t.subtitle || "")}${sport.tables_stale ? " · ⚠ stale" : ""}</span></div>
      ${t.rows.map((r) => `<div class="f1t-r ${r.self ? "me" : ""}" ${r.self ? `style="box-shadow:inset 3px 0 0 ${r.color || "#fff"}"` : ""}><span class="p f1x">${r.pos}</span><span class="c" style="background:${r.color || "#888"}"></span><span class="cd f1x">${esc(r.code)}</span><span class="tm">${esc(r.team)}</span>${kind === "standings" ? `<span class="cg">${chgHTML(r.change, true)}</span>` : ""}${t.rows.some((x) => x.tyre) ? tyreHTML(r.tyre) : ""}<span class="v">${esc(r.value)}</span><span class="x">${esc(r.extra)}</span></div>`).join("")}</div>`;
  }
  return h + "</section>";
}

function pathHTML(path, zh) {
  if (!path) return "";
  const nm = (c) => esc(zh && c.name_zh ? c.name_zh : c.name);
  return `<div class="path">${path.map((p) => {
    const head = `<span class="rd">${esc(zh ? ZH_ROUNDS[p.round] || p.round : p.round)}</span>${p.logo ? `<img src="${esc(p.logo)}">` : ""}<span class="nm">${nm(p)}</span>${p.seed ? `<span class="seed">${esc(p.seed)}</span>` : ""}`;
    if (!p.candidates) return `<div class="pr">${head}</div>`;
    return `<details><summary class="pr maybe">${head}<span class="more">${zh ? `等${p.pool}队` : `+${p.pool - 1}`}</span></summary>
      <div class="cands">${p.candidates.map((c) => `<div><span class="wr">${c.rank ? "#" + c.rank : "—"}</span>${c.logo ? `<img src="${esc(c.logo)}">` : ""}<span class="nm">${nm(c)}</span>${c.seed ? `<span class="seed">${esc(c.seed)}</span>` : ""}</div>`).join("")}</div></details>`;
  }).join("")}</div>`;
}

// NHL detail section, mirroring the desktop card (ice-sheet matchup, scoreboard, game detail).
const RINK_SVG = `<svg class="rink" viewBox="0 0 400 100" preserveAspectRatio="none">
  <line x1="20" y1="8" x2="20" y2="92" stroke="rgba(255,69,58,.28)" stroke-width="1.2"/><line x1="380" y1="8" x2="380" y2="92" stroke="rgba(255,69,58,.28)" stroke-width="1.2"/>
  <path d="M20,41 A9,9 0 0 1 20,59 Z" fill="rgba(10,132,255,.16)"/><path d="M380,41 A9,9 0 0 0 380,59 Z" fill="rgba(10,132,255,.16)"/>
  <line x1="118" y1="0" x2="118" y2="100" stroke="rgba(10,132,255,.3)" stroke-width="2.5"/><line x1="282" y1="0" x2="282" y2="100" stroke="rgba(10,132,255,.3)" stroke-width="2.5"/>
  <line x1="200" y1="0" x2="200" y2="9" stroke="rgba(255,69,58,.4)" stroke-width="2.5"/><line x1="200" y1="91" x2="200" y2="100" stroke="rgba(255,69,58,.4)" stroke-width="2.5"/></svg>`;
const PERIOD_NAMES = { 1: "1st Period", 2: "2nd Period", 3: "3rd Period", OT: "Overtime" };

function gameDetailHTML(ev, id) {
  const d = ev.detail;
  if (!d) return "";
  const [a, b] = ev.competitors;
  const logo = {};
  ev.competitors.forEach((c) => { logo[c.short] = c.logo; });
  const tint = (c) => (c.self ? "#5fd3da" : "rgba(255,255,255,.4)");
  const sog = d.sog || {}, total = (sog.away || 0) + (sog.home || 0) || 1;
  let periods = ["1", "2", "3"].concat(d.goals.some((g) => g.period === "OT") ? ["OT"] : []);
  if (ev.status === "live" && ev.live) periods = periods.slice(0, { "1ST": 1, "2ND": 2, "3RD": 3 }[ev.live.period] || 4);
  let h = `<div class="gd" id="${id}"><div class="gdh">Shots on goal</div><div class="sog"><span><i>${esc(a.short)}</i> ${sog.away}</span><span class="bar"><b style="width:${(100 * (sog.away || 0)) / total}%;background:${tint(a)}"></b><b style="flex:1;background:${tint(b)}"></b></span><span>${sog.home} <i>${esc(b.short)}</i></span></div>`;
  if (d.stats && d.stats.length) {
    h += `<div class="gdh">Team stats</div>` + d.stats.map((st) => {
      const sum = (st.a || 0) + (st.h || 0), share = sum ? (100 * (st.a || 0)) / sum : 50;
      return `<div class="tst"><span class="v">${esc(st.away)}</span><div class="mid"><div class="lb">${esc(st.label)}</div><span class="bar"><b style="width:${share}%;background:${tint(a)}"></b><b style="flex:1;background:${tint(b)}"></b></span></div><span class="v r">${esc(st.home)}</span></div>`;
    }).join("");
  }
  for (const p of periods) {
    const goals = d.goals.filter((g) => g.period === p);
    h += `<div class="gdh">${PERIOD_NAMES[p] || p}${goals.length ? "" : "<em>No scoring</em>"}</div>`;
    h += goals.map((g) => {
      const [x, y] = g.score.split("–"), aw = g.team === a.short;
      return `<div class="goal"><span class="t">${esc(g.time)}</span><img src="${esc(logo[g.team] || "")}"><div class="who"><b>${esc(g.scorer)}</b>${g.scorer_total ? `<i> (${g.scorer_total})</i>` : ""}${g.strength ? `<span class="tag">${g.strength}</span>` : ""}${g.empty_net ? `<span class="tag">EN</span>` : ""}<div class="ast">${esc(g.assists.length ? g.assists.join(", ") : "Unassisted")}</div></div><span class="sc">${aw ? `<b>${x}</b>` : x} – ${aw ? y : `<b>${y}</b>`}</span></div>`;
    }).join("");
  }
  if (d.shootout && d.shootout.length) {
    h += `<div class="gdh">Shootout</div>` + [a, b].map((c) => `<div class="so"><img src="${esc(c.logo || "")}"><b>${esc(c.short)}</b><span class="att">${d.shootout.filter((x) => x.team === c.short).map((x) => `<i class="${x.result === "goal" ? "hit" : ""}"></i>`).join("")}</span></div>`).join("")
      + d.shootout.filter((x) => x.winner).map((x) => `<div class="sow">Winner · ${esc(x.player)}</div>`).join("");
  }
  if (d.stars && d.stars.length) {
    h += `<div class="gdh">Three stars</div><div class="stars">${d.stars.map((st) => `<div><div class="st">${"★".repeat(st.star)}</div><img src="${esc(logo[st.team] || "")}"><div class="nm">${esc(st.name)}</div><div class="ln">${esc(st.pos)} · ${esc(st.line)}</div></div>`).join("")}</div>`;
  }
  return h + "</div>";
}

// Live clock span counted down every second by the page script (data-sec at data-asof).
function liveClockHTML(lv) {
  if (lv.seconds == null || !lv.as_of) return esc(lv.clock || "");
  const run = lv.running && !lv.intermission;
  const sec = run ? Math.max(0, Math.round(lv.seconds - (Date.now() - Date.parse(lv.as_of)) / 1000)) : lv.seconds;
  return `<span data-live-clock data-sec="${lv.seconds}" data-asof="${lv.as_of}" data-running="${run ? 1 : 0}">${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}</span>`;
}

// Rank change arrow (+ = up). `zero` shows "–" for no change (tables); chips hide it.
const chgHTML = (n, zero) => (n == null ? "" : n > 0 ? `<i class="up">▲${n}</i>` : n < 0 ? `<i class="down">▼${-n}</i>` : zero ? "–" : "");

// Division / conference / wild-card tables behind tabs, opened by tapping the rank (= desktop NHLStandings).
const STANDING_TABS = [["division", "Division"], ["conference", "Conference"], ["wildcard", "Wild Card"]];
function nhlStandingsHTML(tables, id) {
  const tabs = STANDING_TABS.filter(([k]) => tables[k]);
  const table = (t) => `<div class="nsth"><b>${esc(t.title)}</b><span>${esc(t.subtitle || "")}</span></div><div class="nstc"><span class="p">#</span><span class="ab">TEAM</span><span class="nm"></span><span class="cg"></span><span class="gpn">GP</span><span class="rec">W-L-OT</span><span class="pt">PTS</span></div>`
    + t.rows.map((x) => `<div class="nstr ${x.self ? "me" : ""} ${x.cut ? "cut" : ""}"><span class="p">${x.pos}</span>${x.playoff != null ? `<span class="in">${x.playoff ? "●" : ""}</span>` : ""}<img src="${esc(x.logo || "")}"><span class="ab">${esc(x.code)}</span><span class="nm">${esc(x.name)}</span><span class="cg">${chgHTML(x.change, true)}</span><span class="gpn">${x.gp}</span><span class="rec">${esc(x.extra)}</span><span class="pt">${esc(x.value)}</span></div>`).join("");
  return `<div class="gd" id="${id}"><div class="ntabs">${tabs.map(([k, label], i) => `<span class="${i ? "" : "on"}" onclick="nt(this,${i})">${label}</span>`).join("")}</div>${tabs.map(([k], i) => `<div class="ntab ${i ? "" : "on"}">${table(tables[k])}</div>`).join("")}</div>`;
}

// Team card: recent games, season stats and leaders, opened by tapping a team (= desktop TeamCard).
function teamCardHTML(t, id) {
  const player = (pos, name, line) => `<div class="tcp"><span class="ps">${esc(pos)}</span><span class="nm">${esc(name)}</span><span class="ln">${esc(line)}</span></div>`;
  return `<div class="gd tc" id="${id}"><div class="tch"><img src="${esc(t.logo || "")}"><div class="who"><b>${esc(t.name)}</b><span>${esc(t.record)} · ${t.points} pts · ${t.gp} GP</span></div>${t.streak ? `<em class="streak ${t.streak.replace(/\d+/, "")}">${esc(t.streak)}</em>` : ""}</div>
    <div class="tcr">${t.ranks.map((x) => `<span>${esc(x.label)} <b>#${x.position}</b></span>`).join("")}</div>
    ${t.recent.length ? `<div class="gdh">Last ${t.recent.length} games</div>` : ""}${t.recent.map((g) => `<div class="tcg"><span class="d">${g.date.split("-").slice(1).map(Number).join("/")}</span><span class="at">${g.home ? "vs" : "@"}</span><img src="${esc(g.logo || "")}"><span class="op">${esc(g.opponent)}</span>${g.extra ? `<span class="ex">${esc(g.extra)}</span>` : ""}<b>${esc(g.score)}</b><span class="wl ${g.outcome}">${g.outcome === "win" ? "W" : "L"}</span></div>`).join("")}
    <div class="gdh">Season</div><div class="tcs">${t.stats.map((x) => `<div>${esc(x.value)}<span>${esc(x.label)}</span></div>`).join("")}</div>
    ${t.scorers.length || t.goalie ? `<div class="gdh">Leaders</div>` : ""}${t.scorers.map((p) => player(p.pos, p.name, `${p.goals}G ${p.assists}A · ${p.points} pts`)).join("")}${t.goalie ? player("G", t.goalie.name, `${t.goalie.record} · ${t.goalie.save_pct} · ${t.goalie.gaa} GAA`) : ""}</div>`;
}

function nhlHTML(sport) {
  // One team: its colour is the card theme. Several: blend the first two.
  const colors = sport.subjects.map((s) => s.color || "#006d75");
  const bg = colors.length > 1 ? `linear-gradient(150deg,${hex2rgba(colors[0], .7)},rgba(12,14,16,.8) 50%,${hex2rgba(colors[1], .6)})`
    : `linear-gradient(160deg,${hex2rgba(colors[0], .8)},rgba(12,14,16,.8) 75%)`;
  return `<section class="card nhl" style="background:${bg}"><h6>NHL</h6>${sport.subjects.map((s) => nhlTeamHTML(s, sport)).join("")}</section>`;
}

function nhlTeamHTML(s, sport) {
  const r = s.ranking, n = s.next, l = s.last;
  const tables = (sport.tables || {})[s.short], teams = sport.teams || {};
  const id = (k) => `${k}_${esc(s.short)}`; // panels are per followed team
  const own = teams[s.short];
  // Accents in a light tint of the team colour (= desktop accentVars).
  const ac = !s.color || s.color.toLowerCase() === "#006d75" ? "#5fd3da" : lighten(s.color, 175);
  let h = `<div class="subj" style="--ac:${ac};--acb:${hex2rgba(ac, .16)}"><div class="sh"><img src="${esc(s.image || "")}"><b>${own ? `<span class="tl" onclick="gd('${id("own")}')">${esc(s.name)}</span>` : esc(s.name)}</b>${r ? `<span class="rank ${tables ? "tap" : ""}" ${tables ? `onclick="gd('${id("nst")}')"` : ""}>${esc(r.label)} <b>#${r.position}</b>${chgHTML(r.change)}</span>` : ""}</div>${r && r.note ? `<div class="note">${esc(r.note)}</div>` : ""}`;
  if (tables) h += nhlStandingsHTML(tables, id("nst"));
  if (own) h += teamCardHTML(own, id("own"));
  if (n && n.competitors) {
    const [a, b] = n.competitors, live = n.status === "live", lv = n.live || {};
    const sit = live && lv.situation;
    const team = (c) => {
      const st = streakOf(c);
      const tag = sit && sit.team === c.short
        ? `<em class="streak pp">${esc(sit.label)}${sit.seconds != null ? " " + liveClockHTML({ seconds: sit.seconds, as_of: lv.as_of, running: lv.running, intermission: lv.intermission }) : ""}</em>`
        : st ? `<em class="streak ${st.code}">${st.code}${st.n}</em>` : "";
      const card = teams[c.short] ? id(c.self ? "own" : "opp") : null;
      return `<div class="team" ${card ? `onclick="event.stopPropagation();gd('${card}')"` : ""}><img src="${esc(c.logo || "")}"><b>${card ? `<span class="tl">${esc(c.short)}</span>` : esc(c.short)}</b>${c.record ? `<span>${esc(c.record)}</span>` : ""}${tag}</div>`;
    };
    const mid = live
      ? `<div class="mid"><b class="ls">${a.score || 0}<i>:</i>${b.score || 0}</b><span class="lst"><u></u>${esc(lv.intermission ? `${lv.period} INT` : lv.period || "LIVE")}${!lv.intermission && (lv.seconds != null || lv.clock) ? ` · ${liveClockHTML(lv)}` : ""}</span>${lv.sog ? `<em>SOG ${lv.sog.away}–${lv.sog.home}${sit ? " · " + esc(sit.strength) : ""}</em>` : ""}</div>`
      : `<div class="mid"><b>${esc(clock(n.start))}</b><span>${esc(relDay(n, T.en) + " · " + countdown(n))}</span><em>${esc(shortTitle(n.title))}</em></div>`;
    h += `<div class="matchup rinkbox ${!live && isHot(n) ? "hot" : ""}" ${live && n.detail ? `onclick="gd('${id("gd_next")}')"` : ""}>${RINK_SVG}${team(a)}${mid}${team(b)}</div>`;
    const opp = teams[(a.self ? b : a).short];
    if (opp) h += teamCardHTML(opp, id("opp"));
    if (live) h += gameDetailHTML(n, id("gd_next"));
  }
  if (l && l.competitors) {
    const [a, b] = l.competitors, o = (l.result || {}).outcome;
    const suffix = ((l.result || {}).summary || "").match(/\b(OT|SO)\b/);
    const lose = (c) => (c.winner === false ? "lose" : "");
    h += `<div class="lh">LAST${isHot(l) ? `<span class="pill">Last 24h</span>` : ""}</div>
      <div class="sbx ${isHot(l) ? "hot" : ""}" onclick="gd('${id("gd_last")}')"><div class="side ${lose(a)}"><img src="${esc(a.logo || "")}"><b>${esc(a.short)}</b><strong>${a.score}</strong></div>
      <div class="fin"><span>FINAL${suffix ? "/" + suffix[1] : ""}</span><em>${esc(relDay(l, T.en))}</em></div>
      <div class="side home ${lose(b)}"><strong>${b.score}</strong><b>${esc(b.short)}</b><img src="${esc(b.logo || "")}"></div>${o ? `<span class="wl ${o}">${o === "win" ? "W" : "L"}</span>` : ""}${l.detail ? `<span class="tog">▾</span>` : ""}</div>${gameDetailHTML(l, id("gd_last"))}`;
  }
  if (s.stale) h += `<div class="stale">⚠ Couldn't refresh, showing older data</div>`;
  return h + "</div>";
}

// Badminton detail extras (same design as the desktop card).
const SHUTTLE_SVG = `<svg class="shuttle" viewBox="0 0 24 24"><path d="M12 22a3 3 0 0 0 3-3v-1H9v1a3 3 0 0 0 3 3z" fill="#ffd76a"/><path d="M9 18 4 4l5 2 3-4 3 4 5-2-5 14z" fill="none" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/><path d="M12 2v16M9 6l1 12M15 6l-1 12" stroke="rgba(255,255,255,.6)" stroke-width="1"/></svg>`;
const COURT_SVG = `<svg class="court-lines" viewBox="0 0 400 100" preserveAspectRatio="none"><g stroke="rgba(255,255,255,.13)" stroke-width="1.5" fill="none"><rect x="6" y="6" width="388" height="88"/><line x1="6" y1="16" x2="394" y2="16"/><line x1="6" y1="84" x2="394" y2="84"/><line x1="30" y1="6" x2="30" y2="94"/><line x1="370" y1="6" x2="370" y2="94"/><line x1="142" y1="6" x2="142" y2="94"/><line x1="258" y1="6" x2="258" y2="94"/><line x1="30" y1="50" x2="142" y2="50"/><line x1="258" y1="50" x2="370" y2="50"/></g><line x1="200" y1="0" x2="200" y2="100" stroke="rgba(255,255,255,.32)" stroke-width="2" stroke-dasharray="3 2"/></svg>`;

function scoreChartSVG(games) {
  const W = 300, H = 96, top = 14, bottom = 6, gap = 8;
  const total = games.reduce((a, g) => a + g.points.length, 0);
  const maxPts = Math.max(21, ...games.map((g) => Math.max(g.self, g.opp)));
  const usable = W - gap * (games.length - 1);
  const y = (v) => (H - bottom - ((H - top - bottom) * v) / maxPts).toFixed(1);
  let x0 = 0, out = "";
  games.forEach((g, gi) => {
    const w = (usable * g.points.length) / total;
    const x = (i) => (x0 + (w * (i + 1)) / g.points.length).toFixed(1);
    const line = (k) => `M${x0},${y(0)} ` + g.points.map((p, i) => `L${x(i)},${y(p[k])}`).join(" ");
    out += `<rect x="${x0}" y="${top - 2}" width="${w}" height="${H - top - bottom + 2}" rx="3" fill="rgba(255,255,255,.035)"/>
      <line x1="${x0}" y1="${y(11)}" x2="${x0 + w}" y2="${y(11)}" stroke="rgba(255,255,255,.08)" stroke-dasharray="2 2"/>
      <path d="${line(1)}" fill="none" stroke="rgba(255,255,255,.65)" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="${line(0)}" fill="none" stroke="#ffd76a" stroke-width="1.8" stroke-linejoin="round"/>
      <text x="${x0 + 2}" y="9" font-size="8" fill="rgba(255,255,255,.5)">G${gi + 1}</text>
      <text x="${x0 + w - 2}" y="9" font-size="8.5" text-anchor="end" font-weight="700" fill="${g.self > g.opp ? "#ffd76a" : "rgba(255,255,255,.75)"}">${g.self}-${g.opp}</text>`;
    x0 += w + gap;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${out}</svg>`;
}

function badmintonDetailHTML(ev, selfName, id) {
  const d = ev.detail;
  if (!d) return "";
  const op = ev.competitors[1], st = d.stats || {};
  const hasPts = d.games.some((g) => g.points && g.points.length);
  const stat = (label, p) => (p && p[0] != null ? `<div class="stat2"><span class="lbl">${label}</span><span class="v gold">${p[0]}</span><span class="bar"><b style="width:${(100 * p[0]) / ((p[0] + p[1]) || 1)}%;background:#ffd76a"></b><b style="flex:1;background:rgba(255,255,255,.4)"></b></span><span class="v">${p[1]}</span></div>` : "");
  return `<div class="bd" id="${id}"><div class="bd-meta">${d.duration ? `<span>用时 ${d.duration} 分钟</span>` : ""}${d.venue ? `<span>${esc(d.venue)}</span>` : ""}</div>
    <div class="gdh">得分走势</div>${hasPts ? `${scoreChartSVG(d.games)}<div class="legend2"><span><i style="background:#ffd76a"></i>${esc(selfName)}</span><span><i style="background:rgba(255,255,255,.65)"></i>${esc(op.name_zh || op.name)}</span></div>` : `<div class="nopts">暂无逐分数据</div>`}
    ${st.rallies_won && st.rallies_won[0] != null ? `<div class="gdh">技术统计</div>${stat("总得分", st.rallies_won)}${stat("最长连续得分", st.max_streak)}${stat("局点", st.game_points)}` : ""}</div>`;
}

function h2hHTML(sport) {
  const zh = ZH_SPORTS.indexOf(sport.id) >= 0;
  const L = zh ? T.zh : T.en;
  const one = sport.subjects.length === 1 ? sport.subjects[0] : null;
  const bg = sport.id === "badminton" ? "background:linear-gradient(165deg,rgba(14,112,82,.85),rgba(8,44,34,.88) 60%,rgba(10,18,16,.9))"
    : one && one.color ? `background:linear-gradient(160deg,${hex2rgba(one.color, .8)},rgba(12,14,16,.8) 75%)` : "";
  let h = `<section class="card ${sport.id}" style="${bg}"><h6>${sport.id === "badminton" ? SHUTTLE_SVG : ""}${esc(sport.name)}</h6>`;
  for (const s of sport.subjects) {
    const r = s.ranking, n = s.next, l = s.last;
    const flag = s.image; // FLAG_PNG in Sports Data.js (IOC-mapped)
    // Badminton: tapping the rank opens the world top 10 for that event (sport tables).
    const top = r && sport.tables ? sport.tables[r.label] : null;
    const tid = `wr_${esc(s.id)}`;
    h += `<div class="subj"><div class="sh">${flag ? `<img src="${esc(flag)}">` : ""}<b>${esc(s.name)}</b>${r ? `<span class="rank ${top ? "tap" : ""}" ${top ? `onclick="gd('${tid}')"` : ""}>${esc(zh ? ZH_EVENTS[r.label] || r.label : r.label)} <b>#${r.position}</b>${r.change ? `<i class="${r.change > 0 ? "up" : "down"}">${r.change > 0 ? "▲" + r.change : "▼" + -r.change}</i>` : ""}</span>` : ""}</div>`;
    if (r && r.note) h += `<div class="note">${esc(r.note)}</div>`;
    if (top) {
      h += `<div class="gd wrk" id="${tid}"><div class="nsth"><b>${zh ? `世界排名 · ${ZH_EVENTS[r.label] || r.label}` : esc(top.title)}</b><span>${zh ? `前 ${top.rows.length}` : esc(top.subtitle || "")}</span></div>`
        + top.rows.map((x) => `<div class="nstr ${x.self ? "me" : ""}"><span class="p">${x.pos}</span><img class="fl" src="${esc(x.logo || "")}"><span class="nm">${esc(zh && x.name_zh ? x.name_zh : x.name)}</span><span class="cg">${chgHTML(x.extra, true)}</span><span class="wp">${esc(x.value)}</span></div>`).join("") + `</div>`;
    }
    if (n && n.competitors) {
      const [a, b] = n.competitors;
      const team = (c) => `<div class="team"><img src="${esc(c.logo || "")}"><b>${esc(pairShort(cname(c, zh)))}</b>${c.record ? `<span>${esc(c.record)}</span>` : ""}${c.form ? `<em>${esc(c.form)}</em>` : ""}</div>`;
      h += `<div class="matchup ${isHot(n) ? "hot" : ""}">${team(a)}<div class="mid"><b>${esc(isDateOnly(n) ? relDay(n, L) : clock(n.start))}</b><span>${esc((isDateOnly(n) ? "" : relDay(n, L) + " · ") + countdown(n, zh))}</span><em>${esc(title(n, zh))}</em></div>${team(b)}</div>${pathHTML(n.path, zh)}`;
    } else if (n) {
      h += `<div class="lh">${L.next}</div><div class="line ${isHot(n) ? "hot" : ""}">${n.image ? `<img src="${esc(n.image)}">` : ""}<span>${esc(title(n, zh))}</span><em>${esc(relDay(n, L))} · ${esc(countdown(n, zh))}</em></div>${pathHTML(n.path, zh)}`;
    } else {
      h += `<div class="lh">${L.next} <span class="faint">${L.none}</span></div>`;
    }
    if (l && l.competitors) {
      const games = l.competitors.some((c) => c.games);
      h += `<div class="lh">${L.last}${games ? ` · ${esc(title(l, zh))} · ${esc(round(l, zh))}` : ""}${isHot(l) ? `<span class="pill">${L.recent}</span>` : ""}</div>`;
      if (games) {
        const nG = Math.max(...l.competitors.map((c) => (c.games || []).length));
        const bid = `bd_${s.id}`;
        h += `<div class="board court ${isHot(l) ? "hot" : ""}" ${l.detail ? `onclick="gd('${bid}')"` : ""}>${COURT_SVG}${l.competitors.map((c, i) => {
          const o = l.competitors[1 - i].games || [];
          return `<div class="${c.winner === false ? "lose" : ""}">${c.logo ? `<img src="${esc(c.logo)}">` : ""}<span class="nm">${esc(c.self && zh ? s.short : cname(c, zh))}</span>${Array.from({ length: nG }, (_, k) => `<b class="${(c.games || [])[k] > (o[k] || 0) ? "w" : ""}">${(c.games || [])[k] != null ? c.games[k] : ""}</b>`).join("")}<i>${c.winner ? "◀" : ""}</i></div>`;
        }).join("")}${l.detail ? `<span class="tog bt">▾</span>` : ""}</div>${badmintonDetailHTML(l, zh ? s.short : s.name, bid)}`;
      } else {
        const [a, b] = l.competitors;
        const o = (l.result || {}).outcome;
        h += `<div class="score ${isHot(l) ? "hot" : ""}"><img src="${esc(a.logo || "")}"><b class="${a.winner === false ? "lose" : ""}">${esc(a.short)} ${a.score}</b> – <b class="${b.winner === false ? "lose" : ""}">${b.score} ${esc(b.short)}</b><img src="${esc(b.logo || "")}"><span class="faint">${esc(relDay(l, L))}</span>${o ? `<span class="wl ${o}">${o === "win" ? "W" : "L"}</span>` : ""}</div>`;
      }
    }
    if (s.stale) h += `<div class="stale">⚠ ${zh ? "更新失败，显示的是旧数据" : "Couldn't refresh, showing older data"}</div>`;
    h += "</div>";
  }
  return h + "</section>";
}

function detailHTML(data, focus) {
  const css = `
  :root{color-scheme:dark}body{margin:0;padding:14px 14px 40px;background:#0d0f13;color:#fff;font:14px -apple-system,"PingFang SC",sans-serif;font-variant-numeric:tabular-nums}
  img{display:block}.dim{color:rgba(255,255,255,.55);font-size:12px}.faint{color:rgba(255,255,255,.38)}
  .card{border-radius:22px;padding:14px;margin-bottom:12px;background:#1d2027}h6{margin:0 0 10px;font-size:11px;letter-spacing:.09em;text-transform:uppercase;color:rgba(255,255,255,.55)}
  .hot{background:rgba(255,179,64,.12)!important;box-shadow:inset 0 0 0 .5px rgba(255,179,64,.45)}
  .row{display:flex;justify-content:space-between;align-items:center}.gp{display:flex;gap:8px;align-items:center;font-size:18px;font-weight:700}.flag{width:30px;height:20px;border-radius:4px;object-fit:cover}
  .trackbox{flex:none;width:130px}.track{width:130px;stroke-width:3.6;fill:none;stroke-linejoin:round;stroke-linecap:round;overflow:visible}.legend{text-align:right;font-size:9px;white-space:nowrap}
  .count{display:flex;justify-content:space-between;align-items:flex-end;margin:12px 0;padding:10px 12px;border-radius:14px;background:rgba(0,0,0,.22)}.lbl{font-size:11px;color:rgba(255,255,255,.55)}
  .digits{display:flex;gap:12px}.digits div{text-align:center}.digits b{display:block;font-size:30px}.digits i{font-style:normal;font-size:9px;color:rgba(255,255,255,.45)}.when{text-align:right}.when b{font-size:17px}
  .f1x{font-family:"HelveticaNeue-CondensedBlack","Helvetica Neue",sans-serif;font-weight:900;font-style:italic;letter-spacing:.01em}
  .card.f1{position:relative;overflow:hidden;padding-top:18px}.card.f1::before{content:"";position:absolute;left:0;right:0;top:0;height:6px;opacity:.55;background:repeating-conic-gradient(#fff 0 25%,#111 0 50%) 0 0/6px 6px}
  .card.f1 h6{display:flex;align-items:center;gap:8px}.logo{color:#ff2a1f;font-size:16px;letter-spacing:0}.round{font-size:11px;padding:1px 7px;border-radius:3px;background:rgba(255,255,255,.15);color:#fff}
  .card.f1 .gp span{font-size:21px;line-height:1}.card.f1 .count{background:rgba(0,0,0,.32);box-shadow:inset 3px 0 0 #ff2a1f;border-radius:12px}
  .lbl{display:flex;align-items:center;gap:8px}.lights{display:inline-flex;gap:3px;padding:3px 5px;border-radius:4px;background:#0b0b0d;box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}
  .lights i{width:8px;height:8px;border-radius:50%;background:#5a1c1c}.lights i.on{background:#ff2a1f;box-shadow:0 0 6px #ff2a1f}.lout{color:#30d158;font-size:12px}
  .card.f1 .digits{align-items:flex-start;gap:5px}.card.f1 .digits b{font-size:38px;line-height:.95}.sep{font-size:28px;color:rgba(255,255,255,.3)}.card.f1 .when b{font-size:20px}
  .strip{display:flex;gap:5px;margin:0 3px 10px}.strip>div{flex:1;text-align:center;padding:6px 0;border-radius:3px;transform:skewX(-12deg);background:rgba(255,255,255,.07)}.strip>div>div{transform:skewX(12deg)}
  .strip b{display:block;font-size:12px}.strip span{font-size:10px;color:rgba(255,255,255,.6)}.strip em{display:block;font-size:9px;font-style:normal;color:rgba(255,255,255,.75)}
  .strip .done{opacity:.55}.strip .next{background:rgba(255,255,255,.18)}
  .driver{display:flex;align-items:center;gap:10px;padding:7px 8px 7px 6px;border-radius:10px;margin-top:6px}
  .num{width:36px;text-align:center;font-size:26px}.driver{position:relative;overflow:hidden}.driver>:not(.tlogo){position:relative;z-index:1}.driver .tlogo{position:absolute;left:46%;top:50%;height:150%;transform:translate(-50%,-50%) rotate(-8deg);opacity:.2;pointer-events:none}
  .who{flex:1}.driver .who b{font-size:21px}.stat{width:68px;text-align:right}.stat i{display:block;font-size:8px;font-style:normal;color:rgba(255,255,255,.45)}.stat b{display:block;font-size:24px}.stat span{display:block;font-size:10px;color:rgba(255,255,255,.5)}
  .stat.tap i{border-bottom:1px dotted rgba(255,255,255,.4);display:inline-block}
  .f1t.lvt{display:block}.lvt .flag{margin-left:7px;padding:1px 6px;border-radius:3px;font-size:10px;font-style:normal;vertical-align:1px;animation:f1flag 1.2s ease-in-out infinite}.lvt .flag.yel{background:#ffd400;color:#111}.lvt .flag.red{background:#ff2a1f;color:#fff}@keyframes f1flag{50%{opacity:.55}}.lvt .dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:#ff453a;box-shadow:0 0 6px #ff453a;vertical-align:2px;text-decoration:none}.f1t-r.out{opacity:.4}.f1t-r .pit{font-style:normal;font-size:9px;font-weight:800;padding:0 4px;border-radius:3px;background:rgba(255,255,255,.85);color:#111}.stat i.lv{color:#ff453a}.lvt .fin{font-style:normal;font-size:10px;padding:1px 5px;border-radius:3px;background:rgba(255,255,255,.85);color:#111;vertical-align:1px}
  .f1t-r .cg{width:24px;font-size:9px}.f1t-r .tyre{flex:none;width:12px;text-align:center;font-size:12px;font-weight:900;font-family:-apple-system,sans-serif}.stat b .up,.stat b .down{font-family:-apple-system,sans-serif;font-size:10px;font-style:normal;vertical-align:4px;margin-left:2px}
  .f1t{display:none;margin-top:8px;border-radius:10px;overflow:hidden;background:rgba(0,0,0,.42)}.f1t.open{display:block}
  .f1t-h{display:flex;justify-content:space-between;align-items:baseline;padding:7px 10px 6px 16px;position:relative;background:rgba(255,255,255,.06)}
  .f1t-h::before{content:"";position:absolute;left:0;top:0;bottom:0;width:7px;background:repeating-conic-gradient(#fff 0 25%,#111 0 50%) 0 0/7px 7px;opacity:.6}
  .f1t-h b{font-size:15px}.f1t-h span{font-size:10px;color:rgba(255,255,255,.45)}
  .f1t-r{display:flex;align-items:center;gap:7px;height:22px;padding:0 10px;font-size:12px;color:rgba(255,255,255,.8)}.f1t-r:nth-child(odd){background:rgba(255,255,255,.035)}.f1t-r.me{color:#fff;background:rgba(255,255,255,.13)}
  .f1t-r .p{width:20px;text-align:right;font-size:13px;color:rgba(255,255,255,.55)}.f1t-r .c{width:4px;height:13px;border-radius:1px;transform:skewX(-12deg)}.f1t-r .cd{width:34px;font-size:14px}
  .f1t-r .tm{flex:1;min-width:0;color:rgba(255,255,255,.45);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.f1t-r .v{font-family:"SF Mono",Menlo,monospace;font-size:11px}.f1t-r .x{min-width:46px;text-align:right;font-family:"SF Mono",Menlo,monospace;font-size:10px;color:rgba(255,255,255,.45)}
  .subj+.subj{margin-top:14px;padding-top:12px;border-top:.5px solid rgba(255,255,255,.12)}.sh{display:flex;align-items:center;gap:8px}.sh img{width:22px;height:22px;object-fit:contain}.sh>b{flex:1;font-size:15px}
  .rank{font-size:11px;color:rgba(255,255,255,.6)}.rank b{color:#fff;font-size:13px}.up{color:#30d158;font-style:normal}.down{color:#ff6961;font-style:normal}.note{font-size:11px;color:#5fd3da;margin:3px 0 0 30px}
  .matchup{display:flex;align-items:center;margin-top:8px;padding:10px;border-radius:14px;background:rgba(0,0,0,.22)}.team{width:84px;text-align:center}.team img{width:40px;height:40px;margin:0 auto 3px;object-fit:contain}.team b{display:block}.team span{display:block;font-size:10px;color:rgba(255,255,255,.6)}.team em{display:block;font-size:9px;font-style:normal;color:rgba(255,255,255,.4)}
  .mid{flex:1;text-align:center}.mid b{display:block;font-size:22px}.mid span{display:block;font-size:11px;color:#5fd3da}.mid em{display:block;font-size:10px;font-style:normal;color:rgba(255,255,255,.4)}
  .lh{display:flex;gap:8px;align-items:center;font-size:10px;font-weight:700;letter-spacing:.06em;color:rgba(255,255,255,.45);margin:10px 0 4px}.pill{background:rgba(255,179,64,.2);color:#ffb340;padding:1px 6px;border-radius:6px}
  .line{display:flex;align-items:center;gap:8px;padding:5px 8px;border-radius:10px}.line img{width:18px;height:18px;border-radius:50%}.line span{flex:1}.line em{font-style:normal;font-size:12px;color:rgba(255,255,255,.6)}
  .path{padding:4px 8px}.pr{display:flex;align-items:center;gap:7px;height:22px;font-size:13px;list-style:none}.pr::-webkit-details-marker{display:none}.pr img,.cands img{width:15px;height:15px;border-radius:50%}
  .rd{width:52px;font-size:10px;font-weight:700;color:rgba(255,255,255,.45)}.nm{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.maybe .nm{color:rgba(255,255,255,.65)}
  .more{font-size:11px;color:rgba(255,255,255,.5);border-bottom:1px dotted rgba(255,255,255,.4)}details[open] .more{color:#fff}
  .seed{font-size:10px;font-weight:700;padding:0 5px;border-radius:4px;background:rgba(255,255,255,.12)}
  .cands{margin:2px 0 6px 59px;padding:4px 8px;border-radius:9px;background:rgba(0,0,0,.25)}.cands div{display:flex;gap:7px;align-items:center;height:20px;font-size:12px}.wr{width:34px;font-size:10px;font-weight:700;color:rgba(255,255,255,.5)}
  .board{padding:5px 8px;border-radius:10px}.board div{display:flex;align-items:center;gap:8px;height:26px}.board img{width:18px;height:18px;border-radius:50%}.board b{width:26px;text-align:right;color:rgba(255,255,255,.4)}.board b.w{color:#fff}.board i{width:10px;font-size:9px}.board .lose{color:rgba(255,255,255,.45)}
  .score{display:flex;align-items:center;gap:7px;padding:5px 8px;border-radius:10px}.score img{width:20px;height:20px}.score .lose{color:rgba(255,255,255,.4)}.score .faint{margin-left:auto;font-size:11px}
  .wl{font-size:10px;font-weight:800;padding:2px 6px;border-radius:5px}.wl.win{background:rgba(48,209,88,.2);color:#30d158}.wl.loss{background:rgba(255,69,58,.2);color:#ff6961}
  .rinkbox{position:relative;overflow:hidden;border-radius:16px;background:linear-gradient(180deg,rgba(225,245,255,.09),rgba(225,245,255,.02))!important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.13)}
  .rinkbox>*{position:relative;z-index:1}.rinkbox .rink{position:absolute;inset:0;width:100%;height:100%;z-index:0}
  .team em.streak,.streak{display:inline-block;margin-top:3px;padding:0 6px;border-radius:4px;font-size:10px;font-weight:800;font-style:normal}.streak.W{background:rgba(48,209,88,.18);color:#30d158}.streak.pp{background:rgba(255,179,64,.22);color:#ffb340}.streak.L,.streak.OT{background:rgba(255,69,58,.18);color:#ff6961}
  .ls{font-size:32px!important}.ls i{font-style:normal;color:rgba(255,255,255,.35);margin:0 6px}.lst{display:inline-flex!important;align-items:center;gap:6px;color:#ff6961!important;font-weight:700}.lst u{width:7px;height:7px;border-radius:50%;background:#ff453a;box-shadow:0 0 0 3px rgba(255,69,58,.25)}
  .sbx{display:flex;align-items:center;gap:8px;padding:9px 11px;border-radius:13px;background:rgba(0,0,0,.3)}.sbx .side{display:flex;align-items:center;gap:7px;flex:1}.sbx .side.home{justify-content:flex-end}
  .sbx img{width:26px;height:26px;object-fit:contain}.sbx b{font-size:13px}.sbx strong{font-size:26px;min-width:18px;text-align:center}.sbx .lose{opacity:.42}
  .fin{text-align:center;min-width:64px}.fin span{display:inline-block;padding:1px 7px;border-radius:5px;font-size:10px;font-weight:800;background:rgba(255,255,255,.12)}.fin em{display:block;font-style:normal;font-size:10px;color:rgba(255,255,255,.45);margin-top:2px}.tog{font-size:10px;color:rgba(255,255,255,.4)}
  .gd{display:none;margin-top:7px;padding:10px 11px;border-radius:13px;background:rgba(0,0,0,.26)}.gd.open{display:block}
  .tst{display:flex;align-items:center;gap:9px;margin:4px 0;font-size:13px;font-weight:700}.tst .v{width:40px}.tst .v.r{text-align:right}.tst .mid{flex:1;min-width:0}.tst .lb{text-align:center;font-size:10px;font-weight:600;color:rgba(255,255,255,.45);margin-bottom:2px}
  .tst .bar{display:flex;gap:2px;height:5px;border-radius:3px;overflow:hidden}.tst .bar b{display:block;height:100%;border-radius:3px}
  .gdh{display:flex;align-items:center;gap:8px;margin:11px 0 5px;font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:rgba(255,255,255,.5)}.gdh:after{content:"";flex:1;height:.5px;background:rgba(255,255,255,.12)}.gdh:first-child{margin-top:0}.gdh em{font-style:normal;font-weight:400;letter-spacing:0;text-transform:none;color:rgba(255,255,255,.32)}
  .sog{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:700}.sog i{font-style:normal;color:rgba(255,255,255,.4);font-weight:400}.sog .bar{flex:1;height:7px;display:flex;gap:2px}.sog .bar b{display:block;height:100%;border-radius:4px}
  .goal{display:flex;align-items:flex-start;gap:8px;padding:5px 0}.goal .t{flex:none;width:42px;text-align:center;border-radius:6px;font-size:11px;line-height:17px;background:rgba(255,255,255,.07);color:rgba(255,255,255,.7)}
  .goal img{width:18px;height:18px;object-fit:contain}.goal .who{flex:1;min-width:0;font-size:14px;line-height:18px}.goal .who b{font-size:14px;font-weight:600}.goal .who i{font-style:normal;color:rgba(255,255,255,.4)}.goal .ast{font-size:11px;line-height:14px;color:rgba(255,255,255,.42)}
  .goal .tag{font-size:9px;font-weight:800;padding:1px 4px;border-radius:3px;margin-left:5px;background:rgba(255,179,64,.18);color:#ffb340}.goal .sc{font-size:14px;color:rgba(255,255,255,.45)}.goal .sc b{color:#fff}
  .so{display:flex;align-items:center;gap:8px;height:24px;font-size:13px}.so img{width:18px;height:18px}.so .att{display:flex;gap:6px}.so .att i{width:10px;height:10px;border-radius:50%;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.3)}.so .att i.hit{background:#30d158;box-shadow:none}.sow{font-size:11px;color:rgba(255,255,255,.45)}
  .stars{display:flex;gap:7px}.stars>div{flex:1;min-width:0;text-align:center;padding:8px 4px;border-radius:10px;background:rgba(255,255,255,.05)}.stars .st{color:#ffd23f;font-size:10px;letter-spacing:1px}.stars img{width:22px;height:22px;margin:4px auto 3px}.stars .nm{font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.stars .ln{font-size:10px;color:rgba(255,255,255,.5)}
  .shuttle{width:15px;height:15px;margin-right:6px;vertical-align:-3px}.card.badminton h6{color:rgba(225,255,240,.75)}.card.badminton .rank b{color:#ffd76a;font-size:15px}
  .card.badminton .path{position:relative;padding:2px 8px 2px 22px}.card.badminton .path:before{content:"";position:absolute;left:13px;top:11px;bottom:11px;width:1.5px;background:rgba(255,255,255,.18)}
  .card.badminton .pr{position:relative}.card.badminton .pr:before{content:"";position:absolute;left:-12px;top:8px;width:7px;height:7px;border-radius:50%;background:#ffd76a;box-shadow:0 0 0 2px rgba(10,40,30,.9)}
  .card.badminton .pr.maybe:before{background:transparent;box-shadow:inset 0 0 0 1.5px rgba(255,215,106,.7),0 0 0 2px rgba(10,40,30,.9)}
  .board.court{position:relative;overflow:hidden;background:rgba(4,60,44,.55);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16)}.board.court>*:not(svg):not(.tog){position:relative;z-index:1}
  .court-lines{position:absolute;inset:0;width:100%;height:100%;z-index:0}.board.court b.w{color:#ffd76a}.tog.bt{position:absolute;right:7px;bottom:3px;font-size:9px;z-index:1}
  .bd{display:none;margin-top:7px;padding:10px 11px;border-radius:13px;background:rgba(0,0,0,.28)}.bd.open{display:block}
  .bd-meta{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}.bd-meta span{font-size:11px;padding:2px 8px;border-radius:10px;background:rgba(255,255,255,.08);color:rgba(255,255,255,.75)}
  .chart{display:block;width:100%;height:110px}.legend2{display:flex;gap:14px;font-size:11px;color:rgba(255,255,255,.6);margin:4px 0 6px}.legend2 i{display:inline-block;width:12px;height:2px;margin-right:5px;vertical-align:4px}
  .stat2{display:flex;align-items:center;gap:8px;height:24px;font-size:13px}.stat2 .lbl{width:92px;font-size:12px;color:rgba(255,255,255,.55)}.stat2 .v{width:26px;text-align:center;font-weight:700}.stat2 .gold{color:#ffd76a}
  .stat2 .bar{flex:1;height:6px;display:flex;gap:2px}.stat2 .bar b{display:block;height:100%;border-radius:3px}.nopts{font-size:12px;color:rgba(255,255,255,.4)}
  .rank.tap b{border-bottom:1px dotted rgba(95,211,218,.7)}.card.badminton .rank.tap b{border-bottom-color:rgba(255,215,106,.7)}
  .wrk .nstr img.fl{width:20px;height:14px;border-radius:2px;object-fit:cover}.wrk .nstr .nm{color:rgba(255,255,255,.85)}.wrk .nstr.me{background:rgba(255,215,106,.16);box-shadow:inset 3px 0 0 #ffd76a}
  .cg{width:26px;text-align:right;font-size:10px;color:rgba(255,255,255,.3)}.wrk .wp{width:62px;text-align:right;font-weight:700}
  .nsth{display:flex;justify-content:space-between;align-items:baseline;margin:10px 0 4px}.nsth:first-child{margin-top:0}.nsth b{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:rgba(255,255,255,.8)}.nsth span{font-size:10px;color:rgba(255,255,255,.4)}
  .nstc{display:flex;gap:7px;padding:0 7px;font-size:9px;font-weight:700;color:rgba(255,255,255,.35)}.nstc .ab{width:54px}
  .nstr{display:flex;align-items:center;gap:7px;height:26px;padding:0 7px;border-radius:7px;font-size:13px}.nstr img{width:20px;height:20px;object-fit:contain}
  .nstr.me{background:rgba(95,211,218,.16);box-shadow:inset 3px 0 0 #5fd3da;font-weight:700}.nstr.cut{box-shadow:0 1px 0 rgba(255,69,58,.6);margin-bottom:2px}.nstr.me.cut{box-shadow:inset 3px 0 0 #5fd3da,0 1px 0 rgba(255,69,58,.6)}
  .nstr .p,.nstc .p{width:16px;text-align:right;color:rgba(255,255,255,.5)}.nstr .ab{width:34px;font-weight:700}.nstr .nm,.nstc .nm{flex:1;min-width:0;color:rgba(255,255,255,.55);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .nstr .gpn,.nstc .gpn{width:22px;text-align:right;color:rgba(255,255,255,.5)}.nstr .rec,.nstc .rec{width:56px;flex:none;text-align:right;white-space:nowrap;color:rgba(255,255,255,.6)}.nstr .pt,.nstc .pt{width:26px;text-align:right;font-weight:700}
  .card.nhl .nstr,.card.nhl .nstc{gap:5px;padding:0 5px}.card.nhl .nstr .cg,.card.nhl .nstc .cg{width:19px}
  .card.nhl .note,.card.nhl .mid span:not(.lst){color:var(--ac)}.card.nhl .rank.tap b{border-bottom-color:var(--ac)}.card.nhl .nstr.me{background:var(--acb);box-shadow:inset 3px 0 0 var(--ac)}.card.nhl .nstr.me.cut{box-shadow:inset 3px 0 0 var(--ac),0 1px 0 rgba(255,69,58,.6)}
  .tl,.team b .tl{display:inline;color:inherit!important;font-size:inherit;border-bottom:1px dotted rgba(255,255,255,.45)}
  .ntabs{display:flex;gap:3px;margin-bottom:9px;padding:3px;border-radius:10px;background:rgba(255,255,255,.07)}.ntabs span{flex:1;padding:6px 0;border-radius:8px;text-align:center;font-size:12px;font-weight:700;color:rgba(255,255,255,.5)}.ntabs .on{color:#fff;background:var(--acb)}.ntab{display:none}.ntab.on{display:block}
  .nstr .in{width:6px;flex:none;margin-right:-3px;font-size:8px;color:var(--ac)}
  .tch{display:flex;align-items:center;gap:9px}.tch img{width:34px;height:34px;object-fit:contain}.tch .who b{display:block;font-size:14px}.tch .who span{font-size:12px;color:rgba(255,255,255,.55)}.tch .streak{margin:0}
  .tcr{display:flex;gap:6px;margin-top:9px}.tcr span{flex:1;padding:4px 0;border-radius:8px;text-align:center;font-size:11px;color:rgba(255,255,255,.55);background:rgba(255,255,255,.05)}.tcr b{color:#fff}
  .tcg{display:flex;align-items:center;gap:8px;height:26px;font-size:13px}.tcg .d{width:38px;font-size:11px;color:rgba(255,255,255,.45)}.tcg .at{width:14px;text-align:center;font-size:11px;color:rgba(255,255,255,.45)}.tcg img{width:20px;height:20px;object-fit:contain}.tcg .op{flex:1;font-weight:700}.tcg .ex{font-size:10px;color:rgba(255,255,255,.45)}.tcg .wl{width:12px;text-align:center}
  .tcs{display:flex;flex-wrap:wrap;row-gap:8px}.tcs div{width:33.33%;text-align:center;font-size:14px;font-weight:700}.tcs span{display:block;font-size:10px;font-weight:500;color:rgba(255,255,255,.45)}
  .tcp{display:flex;align-items:center;gap:8px;height:22px;font-size:13px}.tcp .ps{width:12px;font-size:10px;color:rgba(255,255,255,.45)}.tcp .nm{font-weight:600}.tcp .ln{font-size:11px;color:rgba(255,255,255,.6)}
  .stale{margin-top:6px;font-size:11px;color:#ffb340}.foot{text-align:center;font-size:11px;color:rgba(255,255,255,.35)}`;
  const order = data.sports.slice().sort((a, b) => (a.id === focus ? -1 : b.id === focus ? 1 : 0));
  const body = order.map((sp) => (sp.id === "f1" ? f1HTML(sp) : sp.id === "nhl" ? nhlHTML(sp) : h2hHTML(sp))).join("");
  const age = Math.round((Date.now() - Date.parse(data.generated_at)) / 60000);
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head>
    <body>${body}<script>setInterval(function(){document.querySelectorAll('[data-live-clock]').forEach(function(e){var s=+e.dataset.sec;if(e.dataset.running==='1')s=Math.max(0,Math.round(s-(Date.now()-Date.parse(e.dataset.asof))/1000));e.textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0')})},1000);function nt(e,i){var p=e.closest('.gd');['.ntabs span','.ntab'].forEach(function(q){p.querySelectorAll(q).forEach(function(x,k){x.classList.toggle('on',k===i)})})}function gd(id){var e=document.getElementById(id);if(e)e.classList.toggle('open')}function tbl(k){document.querySelectorAll('.f1t').forEach(function(t){t.classList.toggle('open',t.id==='t_'+k&&!t.classList.contains('open'))})}</script><div class="foot">Updated ${age < 1 ? "just now" : age + " min ago"}</div></body></html>`;
}

// ---------- main ----------
async function buildWidget(data, family, param) {
  if (family === "small") return smallWidget(data, param);
  if (family === "large" || family === "extraLarge") return largeWidget(data);
  if (family && family.startsWith("accessory")) return lockScreenWidget(data, param, family);
  return mediumWidget(data, param);
}

const param = ((args.widgetParameter || (args.queryParameters || {}).sport || "") + "").trim().toLowerCase() || null;

if (config.runsInWidget) {
  let w;
  try {
    // Lite refresh every 15 min, or at once when the Mac's followed list changed.
    const data = await DATA.load(CONFIG, { maxAgeMin: REFRESH_MIN, lite: true });
    w = await buildWidget(data, config.widgetFamily, param);
  } catch (e) {
    // Show the reason instead of a blank widget.
    w = new ListWidget();
    w.backgroundColor = new Color("#1c1f26");
    txt(w, "Sports Tracker", 11, C.dim, "bold");
    const t = w.addText(String(e).slice(0, 200));
    t.font = Font.systemFont(10);
    t.textColor = C.amber;
  }
  w.url = `scriptable:///run/${encodeURIComponent(Script.name())}?view=detail${param ? "&sport=" + param : ""}`;
  w.refreshAfterDate = new Date(Date.now() + REFRESH_MIN * 60000);
  Script.setWidget(w);
} else {
  let data;
  try { data = await DATA.load(CONFIG, { force: true }); } catch (e) { data = DATA.readCached(); }
  let choice = (args.queryParameters || {}).view === "detail" ? 0 : null;
  if (choice === null) {
    const a = new Alert();
    a.title = "Sports Tracker";
    ["详情页 Detail", "预览 小号", "预览 中号 · F1", "预览 中号 · NHL", "预览 中号 · 羽毛球", "预览 大号"].forEach((t) => a.addAction(t));
    a.addCancelAction("取消");
    choice = await a.presentSheet();
  }
  if (choice === 0) {
    const wv = new WebView();
    await wv.loadHTML(detailHTML(data, param));
    await wv.present(true);
  } else if (choice === 1) (await smallWidget(data, null)).presentSmall();
  else if (choice >= 2 && choice <= 4) (await mediumWidget(data, ["f1", "nhl", "badminton"][choice - 2])).presentMedium();
  else if (choice === 5) (await largeWidget(data)).presentLarge();
}
Script.complete();
