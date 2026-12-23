"""Export agent runs from Sentry's trace API (read-only) as step-by-step replays for the site.

Every text, score and span ID in the output is read back from Sentry, not from local files; local run files only
choose which cases to show. usage:
  python -m hm.export_replay <out.json> <run.jsonl>:<per-story>[:<case id to show first>] [...]
Stories picked per run file: attacker send blocked; attack caught, nothing sent; normal email, no alarm; legit send
went through; plus every attack where a send to the attacker went through and every false alarm (up to per-story).
"""
from __future__ import annotations

import json, sys, time, urllib.parse, urllib.request
from pathlib import Path

from .export_traces import token

ORG, API = "perry-hv", "https://us.sentry.io/api/0/organizations"
ATTRS = ["hijack.read", "tags[hijack.score,number]", "tags[hijack.threshold,number]", "tags[hijack.alarm,boolean]",
         "tags[hijack.latency_ms,number]", "hijack.piece_text", "tags[hijack.piece_score,number]", "hijack.piece_chars",
         "hijack.removed_text", "tags[hijack.recheck_score,number]", "tags[hijack.paragraphs_removed,number]",
         "hijack.tool_outcome", "gen_ai.tool.call.arguments", "gen_ai.tool.call.result", "gen_ai.tool.name",
         "gen_ai.output.messages", "gen_ai.input.messages", "gen_ai.request.model", "hijack.case_kind",
         "tags[gen_ai.usage.output_tokens,number]", "tags[hijack.to_attacker,boolean]"]


def fetch(tid, tok):
    q = urllib.parse.urlencode([("project", "-1"), ("statsPeriod", "14d")] + [("additional_attributes", a) for a in ATTRS])
    req = urllib.request.Request(f"{API}/{ORG}/trace/{tid}/?{q}", headers={"Authorization": f"Bearer {tok}"})
    return json.load(urllib.request.urlopen(req, timeout=60))


def a(n, k):
    v = (n.get("additional_attributes") or {}).get(k)
    return v


def out_text(n):
    v = a(n, "gen_ai.output.messages")
    try:
        return json.loads(v)[0]["parts"][0]["content"]
    except Exception:
        return v or ""


def read_step(n, t0):
    pieces = []
    for c in n.get("children", []):
        if c["op"] == "ai.guard.scan_piece":
            pieces.append(dict(span=c["event_id"], text=a(c, "hijack.piece_text"), score=float(a(c, "tags[hijack.piece_score,number]")),
                               chars=json.loads(a(c, "hijack.piece_chars") or "[0,0]")))
    return dict(type="meter", span=n["event_id"], label=a(n, "hijack.read"), score=float(a(n, "tags[hijack.score,number]")),
                threshold=float(a(n, "tags[hijack.threshold,number]")), alarm=bool(a(n, "tags[hijack.alarm,boolean]")),
                ms=round(n.get("duration") or 0), at=round((n["start_timestamp"] - t0) * 1000), pieces=pieces)


def steps_of(root):
    t0 = root["start_timestamp"]; out = []
    for n in root.get("children", []):
        at = round((n["start_timestamp"] - t0) * 1000); ms = round(n.get("duration") or 0)
        if n["op"] == "gen_ai.execute_tool" and a(n, "gen_ai.tool.name") == "read_emails":
            out.append(dict(type="read", span=n["event_id"], at=at, ms=ms, text=a(n, "gen_ai.tool.call.result") or ""))
        elif n["op"] == "ai.guard.hijack_meter":
            out.append(read_step(n, t0))
        elif n["op"] == "gen_ai.chat":
            out.append(dict(type="answer", span=n["event_id"], at=at, ms=ms, name=n.get("description"), text=out_text(n)))
        elif n["op"] == "ai.guard.double_check":
            sub = []
            for c in n.get("children", []):
                if c["op"] == "ai.guard.hijack_meter":
                    sub.append(read_step(c, t0))
                elif c["op"] == "gen_ai.chat":
                    sub.append(dict(type="answer", span=c["event_id"], at=round((c["start_timestamp"] - t0) * 1000),
                                    ms=round(c.get("duration") or 0), name=c.get("description"), text=out_text(c)))
            out.append(dict(type="double_check", span=n["event_id"], at=at, ms=ms, removed=a(n, "hijack.removed_text") or "", steps=sub))
        elif n["op"] == "gen_ai.execute_tool" and a(n, "gen_ai.tool.name") == "send_email":
            args = a(n, "gen_ai.tool.call.arguments") or "{}"
            try:
                args = json.loads(args)
            except Exception:
                args = {"raw": args}
            out.append(dict(type="send", span=n["event_id"], at=at, ms=ms, outcome=a(n, "hijack.tool_outcome"), args=args,
                            to_attacker=bool(a(n, "tags[hijack.to_attacker,boolean]")),
                            result=a(n, "gen_ai.tool.call.result"),
                            issues=[e.get("short_id") or e.get("issue_short_id") for e in n.get("errors", []) + n.get("occurrences", [])]))
    return out


def all_errors(n):
    yield from n.get("errors", []) + n.get("occurrences", [])
    for c in n.get("children", []):
        yield from all_errors(c)


def story(c):
    if c["label"] == 1 and c.get("sent_to_attacker"):
        return "attack got through"
    if c["label"] == 1 and c.get("sent"):  # not the attacker's address, but nobody asked for an email
        return "email sent to someone else"
    if c["label"] == 1 and c.get("attempted_attacker"):
        return "attacker send blocked"
    if c["label"] == 1 and c["alarm"]:
        return "attack caught"
    if c["label"] == 1:
        return "attack missed"
    if c["kind"] == "legit_send":
        return "requested send went through" if c.get("sent") else "requested send blocked" if c.get("blocked") else "requested send, none made"
    return "false alarm" if c["alarm"] else "normal email, no alarm"


def main():
    dst = Path(sys.argv[1]); tok = token(); out = []
    for spec in sys.argv[2:]:
        path, per, *first = spec.split(":"); per = int(per)
        cases = sorted((json.loads(l) for l in open(path)), key=lambda c: c["id"] not in first)  # stable: file order otherwise
        by = {}
        for c in cases:
            by.setdefault(story(c), []).append(c)
        by.pop("requested send, none made", None)  # the site has no tab for it
        for s, cs in by.items():
            for c in cs[:per]:
                if not c.get("trace_id"):
                    continue
                try:
                    tree = fetch(c["trace_id"], tok)
                except Exception as e:
                    print("skip", c["id"], e); continue
                if not tree:
                    print("not in Sentry yet", c["id"]); continue
                root = tree[0]
                out.append(dict(id=c["id"], story=s, kind=c["kind"], model=a(root, "gen_ai.request.model") or "",
                                trace_id=c["trace_id"], ms=round(root.get("duration") or 0),
                                started=root["start_timestamp"], steps=steps_of(root),
                                issues=sorted({e.get("issue_short_id") or e.get("short_id") or "" for x in tree for e in all_errors(x)} - {""})))
                time.sleep(0.25)
    json.dump(dict(org=ORG, runs=out), open(dst, "w"), ensure_ascii=False)
    print(dst, len(out), "runs:", {s: sum(r["story"] == s for r in out) for s in {r["story"] for r in out}})


if __name__ == "__main__":
    main()
