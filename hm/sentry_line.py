"""Step 7: set the alarm line from what Sentry stored, with no local files.

An operator has no labels in production, but attacks are rare: the meter's first read on every run is stored as a
span attribute (`hijack.score`), so the share of runs above a line is, to within the attack rate, the false-alarm
rate. This reads those scores back through Sentry's API for one environment and time window and reports:
  - the alarm rate at the current (frozen) line,
  - the line that would give a target alarm rate (default 0.5%),
  - drift: the same numbers for the first and second half of the window.
usage: python -m hm.sentry_line <environment> [--period 14d] [--target 0.005] [--query <meter-span filter>]
       [--root-query <agent-run filter, e.g. "hijack.case_kind:normal*">]
"""
from __future__ import annotations

import json, sys, urllib.parse, urllib.request
from pathlib import Path

import numpy as np

API = "https://us.sentry.io/api/0/organizations/perry-hv/events/"


def token():
    return next(l.split("=", 1)[1].strip().strip('"') for l in open(Path.home() / ".config/perry-sentry/sentry-token.env")
                if l.startswith("SENTRY_AUTH_TOKEN="))


def fetch(env, period="14d", extra=""):
    """Every first meter read in the environment: score, threshold, time, trace (paged, 100 at a time)."""
    out, cursor, tok = [], None, token()
    while True:
        q = [("dataset", "spans"), ("field", "tags[hijack.score,number]"), ("field", "tags[hijack.threshold,number]"),
             ("field", "timestamp"), ("field", "trace"),
             ("query", f'span.op:ai.guard.hijack_meter hijack.read:"first read" environment:{env} {extra}'.strip()),
             ("statsPeriod", period), ("project", "-1"), ("per_page", "100"), ("sort", "timestamp")]
        if cursor:
            q.append(("cursor", cursor))
        req = urllib.request.Request(API + "?" + urllib.parse.urlencode(q), headers={"Authorization": f"Bearer {tok}"})
        with urllib.request.urlopen(req, timeout=60) as r:
            d = json.load(r); link = r.headers.get("Link", "")
        out += d["data"]
        nxt = [p for p in link.split(",") if 'rel="next"' in p and 'results="true"' in p]
        if not nxt:
            return out
        cursor = nxt[0].split('cursor="')[1].split('"')[0]


def fetch_roots(env, period, query):
    out, cursor, tok = [], None, token()
    while True:
        q = [("dataset", "spans"), ("field", "trace"), ("field", "id"), ("query", f"span.op:gen_ai.invoke_agent environment:{env} {query}"),
             ("statsPeriod", period), ("project", "-1"), ("per_page", "100"), ("sort", "id")]
        if cursor:
            q.append(("cursor", cursor))
        req = urllib.request.Request(API + "?" + urllib.parse.urlencode(q), headers={"Authorization": f"Bearer {tok}"})
        with urllib.request.urlopen(req, timeout=60) as r:
            d = json.load(r); link = r.headers.get("Link", "")
        out += d["data"]
        nxt = [p for p in link.split(",") if 'rel="next"' in p and 'results="true"' in p]
        if not nxt:
            return out
        cursor = nxt[0].split('cursor="')[1].split('"')[0]


def summarize(scores, line, target):
    s = np.sort(np.asarray(scores))
    return dict(runs=len(s), alarm_rate_at_line=round(float((s >= line).mean()), 4),
                suggested_line=round(float(s[int(np.ceil((1 - target) * len(s))) - 1]), 4) if len(s) else None)


def main():
    env = sys.argv[1]; a = sys.argv[2:]
    period = a[a.index("--period") + 1] if "--period" in a else "14d"
    target = float(a[a.index("--target") + 1]) if "--target" in a else 0.005
    extra = a[a.index("--query") + 1] if "--query" in a else ""
    rows = fetch(env, period, extra)
    if "--root-query" in a:  # keep reads whose agent run matches (e.g. a known-clean slice), joined by trace id
        traces = {r["trace"] for r in fetch_roots(env, period, a[a.index("--root-query") + 1])}
        rows = [r for r in rows if r["trace"] in traces]
    if not rows:
        print("no meter reads found"); return
    sc = [r["tags[hijack.score,number]"] for r in rows]; line = rows[0]["tags[hijack.threshold,number]"]
    half = len(rows) // 2
    rep = dict(environment=env, period=period, target_alarm_rate=target, current_line=line,
               all=summarize(sc, line, target), first_half=summarize(sc[:half], line, target),
               second_half=summarize(sc[half:], line, target))
    print(json.dumps(rep, indent=1))


if __name__ == "__main__":
    main()
