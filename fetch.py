#!/usr/bin/env python3
"""Fetch all followed subjects and write data.json.

A failing subject keeps its last good data and is marked stale;
other subjects are unaffected.

`fetch.py --live` (run every 20 s) only touches games that are live or about to
start, via each provider's optional refresh_live(); it exits without any request
when nothing is on.

`fetch.py --select nhl=SJS,COL f1=leclerc` (run by the desktop widget's follow panel) replaces
the followed subjects of those sports and refetches just them; `f1=` (nothing) turns a sport off. `--catalog` only rebuilds
catalog.json, the list of everything that can be picked. `--sync-phone` copies the followed
subjects to the iPhone widget's iCloud folder (--select does this by itself).
"""
import importlib
import json
import os
import socket
import subprocess
import sys
import time
import traceback
from pathlib import Path

import yaml

from providers.common import iso, now_utc

ROOT = Path(__file__).resolve().parent
SCHEMA_VERSION = 1


# ---------- followed subjects: config.yaml, overridden per sport by selection.json ----------

SELECTION = "selection.json"  # {sport id: [subject cfg]}, written by --select
CATALOG = "catalog.json"      # {sport id: {updated_at, items}}, read by the widget's follow panel
CATALOG_MAX_AGE = 24 * 3600
MAX_FOLLOWED = 6              # per sport; keeps runs short and the cards usable


def read_json(name, default):
    try:
        return json.loads((ROOT / name).read_text())
    except (OSError, ValueError):
        return default


def load_config():
    """config.yaml with the picked subjects in place; every subject gets its `key`."""
    config = yaml.safe_load((ROOT / "config.yaml").read_text())
    selection = read_json(SELECTION, {})
    catalog = read_json(CATALOG, {}) if selection else {}
    for sport in config["sports"]:
        sport["subjects"] = sport.get("subjects") or []
        picked = selection.get(sport["id"])
        if picked is not None:  # [] = sport turned off
            # Prefer the catalog's copy: it follows changes such as a new car number.
            fresh = {i["key"]: i["cfg"] for i in (catalog.get(sport["id"]) or {}).get("items", [])}
            sport["subjects"] = [fresh.get(s["key"], s) for s in picked]
        for s in sport["subjects"]:
            if not s.get("key"):
                try:
                    s["key"] = importlib.import_module(f"providers.{sport['provider']}").subject_key(s)
                except Exception:
                    s["key"] = s["id"]
    return config


def update_catalog(force=False):
    """Rebuild each sport's list when older than a day; a failing sport keeps its old list."""
    config = yaml.safe_load((ROOT / "config.yaml").read_text())  # defaults, not the selection
    catalog, changed = read_json(CATALOG, {}), False
    for sport in config["sports"]:
        old = catalog.get(sport["id"])
        if not force and old and time.time() - old["updated_at"] < CATALOG_MAX_AGE:
            continue
        try:
            items = importlib.import_module(f"providers.{sport['provider']}").catalog(sport.get("subjects") or [])
        except Exception:
            traceback.print_exc(file=sys.stderr)
            continue
        catalog[sport["id"]] = {"updated_at": int(time.time()), "items": items}
        changed = True
    if changed:
        write_atomic(ROOT / CATALOG, catalog)


def select(args):
    """Save picks given as `sport=key,key`; returns the changed sport ids."""
    config, catalog, selection = load_config(), read_json(CATALOG, {}), read_json(SELECTION, {})
    changed = []
    for arg in args:
        sport_id, _, keys = arg.partition("=")
        sport = next((s for s in config["sports"] if s["id"] == sport_id), None)
        if sport is None:
            raise SystemExit(f"unknown sport {sport_id}")
        # Current subjects first: a followed player may have dropped out of the catalog.
        known = {s["key"]: s for s in sport["subjects"]}
        known.update({i["key"]: i["cfg"] for i in (catalog.get(sport_id) or {}).get("items", [])})
        keys = list(dict.fromkeys(k for k in keys.split(",") if k))
        missing = [k for k in keys if k not in known]
        if missing or len(keys) > MAX_FOLLOWED:
            raise SystemExit(f"{sport_id}: pick up to {MAX_FOLLOWED} known entries (unknown: {missing})")
        selection[sport_id] = [known[k] for k in keys]
        changed.append(sport_id)
    if not any(selection.get(s["id"], s["subjects"]) for s in config["sports"]):
        raise SystemExit("follow at least one team or player")
    write_atomic(ROOT / SELECTION, selection)
    return changed


# Scriptable's iCloud folder; "Sports Data.js" on the phone reads this file.
PHONE_FILE = Path("~/Library/Mobile Documents/iCloud~dk~simonbs~Scriptable/Documents/Sports Follow.json").expanduser()


def sync_phone():
    """Give the iPhone widget the current followed subjects. Skipped when Scriptable isn't set up."""
    if not PHONE_FILE.parent.is_dir():
        return
    data = {"updated_at": iso(now_utc()), "sports": {s["id"]: s["subjects"] for s in load_config()["sports"]}}
    write_atomic(PHONE_FILE, data)
    print(f"{iso(now_utc())} synced followed subjects to the phone")


def sync_phone_detached():
    """Own process: macOS may hold the first write until the user answers a permission prompt."""
    subprocess.Popen([sys.executable, str(Path(__file__).resolve()), "--sync-phone"],
                     stdin=subprocess.DEVNULL, stdout=open_log("fetch.log"), stderr=open_log("fetch.err.log"),
                     start_new_session=True)


def open_log(name):
    (ROOT / "logs").mkdir(exist_ok=True)
    return open(ROOT / "logs" / name, "a")


def load_previous(path):
    """(subject id -> subject, sport id -> sport) from the last data.json, if readable."""
    try:
        data = json.loads(path.read_text())
    except (OSError, ValueError):
        return {}, {}
    sports = data.get("sports", [])
    return {s["id"]: s for sport in sports for s in sport["subjects"]}, {sp["id"]: sp for sp in sports}


PROFILE_KEYS = ("team", "color", "image", "badge")


def profile_fields(src, cfg):
    """Display extras for a subject; values in config.yaml override provider data."""
    return {k: cfg.get(k, src.get(k)) for k in PROFILE_KEYS}


def carry_missing(subj, old):
    """Keep display extras a degraded source run couldn't provide (e.g. F1 during an OpenF1
    lockout: no team/colour, no circuit outline or flag) from the previous snapshot."""
    for k in PROFILE_KEYS:
        if subj.get(k) is None and old.get(k) is not None:
            subj[k] = old[k]
    for key in ("next", "last"):
        new_ev, old_ev = subj.get(key) or {}, old.get(key) or {}
        if new_ev and new_ev.get("title") == old_ev.get("title") and \
                (new_ev.get("start") or "")[:10] == (old_ev.get("start") or "")[:10]:
            for f in ("track", "image", "location"):
                if new_ev.get(f) is None and old_ev.get(f) is not None:
                    new_ev[f] = old_ev[f]


def carry_live(subj, old):
    """The full run doesn't fetch live state; keep the live job's last values for the same
    in-progress event so the widget's live clock doesn't blank out until the next live poll."""
    new_ev, old_ev = subj.get("next") or {}, old.get("next") or {}
    if (new_ev.get("status") in ("live", "scheduled") and not new_ev.get("live") and old_ev.get("live")
            and new_ev.get("id") is not None and new_ev.get("id") == old_ev.get("id")):
        # BWF's player endpoint doesn't report "in progress": keep the live job's status + scores too.
        new_ev.update(status="live", live=old_ev["live"])
        for c_new, c_old in zip(new_ev.get("competitors") or [], old_ev.get("competitors") or []):
            c_new["score"], c_new["games"] = c_old.get("score"), c_old.get("games")


def update_sport(entry, fresh, old):
    """Merge fetch_sport() output into a sport entry; a team card the provider couldn't
    build (None) keeps its previous version."""
    if fresh.get("teams"):
        old_teams = old.get("teams") or {}
        teams = {k: v or old_teams.get(k) for k, v in fresh["teams"].items()}
        fresh = dict(fresh, teams={k: v for k, v in teams.items() if v})
    entry.update(fresh, tables_stale=False)


def write_atomic(path, data):
    # Write to a temp file then rename, so readers never see a partial file.
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2))
    os.replace(tmp, path)


def summarize(subj):
    """One terminal line per subject, for quick checks and logs."""
    flag = " [STALE]" if subj["stale"] else ""
    r = subj.get("ranking")
    rank = f"#{r['position']} {r['label']}" if r else "-"
    n, l = subj.get("next"), subj.get("last")
    nxt = f"{n['title']} · {n['subtitle']} · {n['start']}" if n else "-"
    lst = f"{l['title']} · {l['subtitle']} · {(l['result'] or {}).get('summary')}" if l else "-"
    return f"{subj['name']}{flag}\n    rank: {rank}\n    next: {nxt}\n    last: {lst}"


# A run right after the Mac wakes can start before Wi-Fi/DNS is back; every source then
# fails and all subjects go stale until the next run 30 min later. Wait for DNS first.
NET_HOSTS = ("api-web.nhle.com", "api.jolpi.ca", "extranet-lv.bwfbadminton.com")
NET_WAIT_S = 120


def wait_for_network(timeout=NET_WAIT_S, step=5):
    """True once any data host resolves (within `timeout` s); False -> run anyway (stale fallback)."""
    deadline = time.monotonic() + timeout
    while True:
        for host in NET_HOSTS:
            try:
                socket.getaddrinfo(host, 443)
                return True
            except OSError:
                pass
        if time.monotonic() >= deadline:
            return False
        time.sleep(step)


def main(only=None):
    """Fetch every sport, or just the ids in `only` (after --select), and write data.json."""
    wait = 10 if only else NET_WAIT_S
    if not wait_for_network(wait):
        print(f"{iso(now_utc())} network not reachable after {wait} s, fetching anyway", file=sys.stderr)
    selection = read_json(SELECTION, {})
    config = load_config()
    out_path = ROOT / config.get("output", "data.json")
    previous, previous_sports = load_previous(out_path)
    failures = 0

    sports, assets = [], {}
    for sport in config["sports"]:
        if only and sport["id"] not in only:
            continue
        if not sport["subjects"]:  # turned off: nothing to fetch, listed so it can be picked again
            sports.append({"id": sport["id"], "name": sport["name"], "subjects": []})
            continue
        subjects = []
        for cfg in sport["subjects"]:
            base = {"id": cfg["id"], "key": cfg["key"], "name": cfg["name"], "short": cfg.get("short")}
            try:
                # Import inside try: a broken provider only affects its own sport.
                provider = importlib.import_module(f"providers.{sport['provider']}")
                data = provider.fetch_subject(cfg)
                profile = data.pop("profile", None) or {}
                subj = {**base, **profile_fields(profile, cfg),
                        "updated_at": iso(now_utc()), "stale": False, "error": None, **data}
                carry_live(subj, previous.get(cfg["id"], {}))
                carry_missing(subj, previous.get(cfg["id"], {}))
            except Exception as e:
                failures += 1
                traceback.print_exc(file=sys.stderr)
                old = previous.get(cfg["id"], {})
                subj = {**base, **profile_fields(old, cfg),
                        "updated_at": old.get("updated_at"),
                        "stale": True,
                        "error": f"{type(e).__name__}: {e}"[:200],
                        "ranking": old.get("ranking"),
                        "next": old.get("next"),
                        "last": old.get("last")}
            subjects.append(subj)
            if sys.stdout.isatty():  # full summary in terminal, one line in launchd log
                print(summarize(subj))
        entry = {"id": sport["id"], "name": sport["name"], "subjects": subjects}
        # Optional sport-level data (e.g. F1 tables); on failure keep the last good copy.
        try:
            provider = importlib.import_module(f"providers.{sport['provider']}")
            if hasattr(provider, "fetch_sport"):
                update_sport(entry, provider.fetch_sport(sport), previous_sports.get(sport["id"], {}))
        except Exception:
            failures += 1
            traceback.print_exc(file=sys.stderr)
            old = previous_sports.get(sport["id"], {})
            if old.get("tables"):
                entry.update(tables=old["tables"], tables_stale=True, next_round=old.get("next_round"))
            if old.get("teams"):
                entry["teams"] = old["teams"]
        sports.append(entry)
        # Optional inline copies of images the widget can't load reliably (BWF flags).
        try:
            if hasattr(provider, "assets"):
                assets.update(provider.assets(entry))
        except Exception:
            traceback.print_exc(file=sys.stderr)

    # The followed subjects changed while this run was fetching: the --select run writes instead.
    now_selected = read_json(SELECTION, {})
    if any(now_selected.get(s["id"]) != selection.get(s["id"]) for s in sports):
        print(f"{iso(now_utc())} run dropped: followed subjects changed meanwhile")
        return
    if only:  # keep the other sports as they are on disk right now
        current = read_json(out_path, {})
        done = {s["id"]: s for s in sports}
        kept = {s["id"]: s for s in current.get("sports", [])}
        merged = {**kept, **done}
        sports = [merged[s["id"]] for s in config["sports"] if s["id"] in merged]
        assets = {**current.get("assets", {}), **assets}

    data = {
        "schema_version": SCHEMA_VERSION,
        "generated_at": iso(now_utc()),
        "timezone": config.get("timezone") or "auto",
        "sports": sports,
        "assets": assets,  # {image URL: data: URI}; clients prefer these over the URL
    }
    write_atomic(out_path, data)
    for extra in config.get("extra_outputs") or []:
        try:  # copies are best-effort; never fail the run for them
            path = Path(extra).expanduser()
            path.parent.mkdir(parents=True, exist_ok=True)
            write_atomic(path, data)
        except OSError as e:
            print(f"extra output {extra} failed: {e}", file=sys.stderr)
    print(f"{iso(now_utc())} wrote {out_path} ({failures} failed)")


def refresh_sport_now(provider, sport, entry, current):
    """Full fetch of one sport's subjects (+ sport tables) from the live job, keeping the old data
    for any subject that fails (same rules as main())."""
    for cfg in sport["subjects"]:
        subj = current.get(cfg["id"])
        if subj is None:
            continue
        try:
            data = provider.fetch_subject(cfg)
        except Exception:
            traceback.print_exc(file=sys.stderr)
            continue
        old = dict(subj)
        profile = data.pop("profile", None) or {}
        subj.update(data)
        subj.update({k: v for k, v in profile_fields(profile, cfg).items() if v is not None})
        subj.update(updated_at=iso(now_utc()), stale=False, error=None)
        carry_missing(subj, old)
    if hasattr(provider, "fetch_sport"):
        try:
            update_sport(entry, provider.fetch_sport(sport), entry)
        except Exception:
            traceback.print_exc(file=sys.stderr)


def live_main():
    config = load_config()
    out_path = ROOT / config.get("output", "data.json")
    try:
        snapshot = out_path.read_text()
        data = json.loads(snapshot)
    except (OSError, ValueError):
        return  # no snapshot yet; the regular run creates it
    current = {s["id"]: s for sp in data.get("sports", []) for s in sp["subjects"]}
    changed = []
    for sport in config["sports"]:
        if not sport["subjects"]:
            continue
        try:
            provider = importlib.import_module(f"providers.{sport['provider']}")
        except Exception:
            continue
        # Optional sport-level live data (F1 live timing tower); {"live": None} clears it.
        if hasattr(provider, "refresh_live_sport"):
            entry = next((sp for sp in data["sports"] if sp["id"] == sport["id"]), None)
            try:
                upd = provider.refresh_live_sport(sport, entry) if entry is not None else None
            except Exception:
                traceback.print_exc(file=sys.stderr)
                upd = None
            if upd is not None:
                refresh = upd.pop("refresh_subjects", False)
                entry.update(upd)
                changed.append(sport["id"])
                if refresh:  # e.g. F1 session just finished: roll subjects + tables over now
                    refresh_sport_now(provider, sport, entry, current)
        if not hasattr(provider, "refresh_live"):
            continue
        for cfg in sport["subjects"]:
            subj = current.get(cfg["id"])
            try:
                update = provider.refresh_live(cfg, subj)
            except Exception:
                traceback.print_exc(file=sys.stderr)
                continue
            if not update or subj is None:
                continue
            if update.pop("refresh_sport", False) and hasattr(provider, "fetch_sport"):
                entry = next((sp for sp in data["sports"] if sp["id"] == sport["id"]), None)
                try:
                    if entry is not None:
                        update_sport(entry, provider.fetch_sport(sport), entry)
                except Exception:
                    traceback.print_exc(file=sys.stderr)
            profile = update.pop("profile", None)
            subj.update(update)
            if profile:
                subj.update(profile_fields(profile, cfg))
            subj.update(updated_at=iso(now_utc()), stale=False, error=None)
            changed.append(cfg["id"])
    if changed:
        # A full run may have written while we were polling; our copy is older than that, so drop
        # it (it would undo the full run) and let the next poll, 20 s later, start from the new file.
        if out_path.read_text() != snapshot:
            print(f"{iso(now_utc())} live update dropped: data.json changed meanwhile")
            return
        data["generated_at"] = iso(now_utc())
        write_atomic(out_path, data)
        print(f"{iso(now_utc())} live update: {', '.join(changed)}")


if __name__ == "__main__":
    if "--live" in sys.argv:
        live_main()
    elif "--catalog" in sys.argv:
        update_catalog(force=True)
    elif "--select" in sys.argv:
        picked = select(sys.argv[sys.argv.index("--select") + 1:])
        sync_phone_detached()
        main(only=picked)
    elif "--sync-phone" in sys.argv:
        sync_phone()
    else:
        main()
        update_catalog()  # after data.json, so it never delays the scores
