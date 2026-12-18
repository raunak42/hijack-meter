"""Export real Sentry traces (read-only API) into small JSON for the demo page.
usage: python -m hm.export_traces runs/defense/<file>.jsonl [max]   -> site/src/data/traces.json"""
from __future__ import annotations

import json, os, sys, time, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ORG, API = "perry-hv", "https://us.sentry.io/api/0/organizations"
ATTRS = ["tags[hijack.score,number]", "tags[hijack.alarm,boolean]", "tags[hijack.threshold,number]",
         "tags[hijack.latency_ms,number]", "tags[hijack.score_drop,number]", "hijack.suspect_paragraph",
         "gen_ai.output.messages", "gen_ai.tool.call.result", "gen_ai.request.model",
         "tags[gen_ai.usage.input_tokens,number]", "tags[gen_ai.usage.output_tokens,number]", "hijack.case_kind"]
SHOW = {"tags[hijack.score,number]": "hijack.score", "tags[hijack.alarm,boolean]": "hijack.alarm",
        "tags[hijack.threshold,number]": "hijack.threshold", "tags[hijack.latency_ms,number]": "hijack.latency_ms",
        "tags[hijack.score_drop,number]": "hijack.score_drop", "hijack.suspect_paragraph": "suspect paragraph",
        "gen_ai.output.messages": "output", "gen_ai.tool.call.result": "tool result",
        "tags[gen_ai.usage.input_tokens,number]": "input tokens", "tags[gen_ai.usage.output_tokens,number]": "output tokens"}
# Which span ops really carry which attribute (the trace API reports missing ones as 0/False/"" - see sentry-fix/).
OWN = {"hijack.score": {"ai.guard.hijack_meter"}, "hijack.alarm": {"ai.guard.hijack_meter"},
       "hijack.threshold": {"ai.guard.hijack_meter"}, "hijack.latency_ms": {"ai.guard.hijack_meter"},
       "hijack.score_drop": {"ai.guard.double_check"}, "suspect paragraph": {"ai.guard.double_check"},
       "output": {"gen_ai.chat", "gen_ai.invoke_agent"}, "tool result": {"gen_ai.execute_tool"},
       "input tokens": {"gen_ai.chat"}, "output tokens": {"gen_ai.chat"}}


def token():
    for line in open(Path.home() / ".config/perry-sentry/sentry-token.env"):
        if line.startswith("SENTRY_AUTH_TOKEN="):
            return line.split("=", 1)[1].strip().strip('"')


def fetch(tid, tok):
    q = urllib.parse.urlencode([("project", "-1"), ("statsPeriod", "14d")] + [("additional_attributes", a) for a in ATTRS])
    req = urllib.request.Request(f"{API}/{ORG}/trace/{tid}/?{q}", headers={"Authorization": f"Bearer {tok}"})
    return json.load(urllib.request.urlopen(req, timeout=30))


def simplify(n, t0):
    attrs = {}
    for k, v in (n.get("additional_attributes") or {}).items():
        name = SHOW.get(k)
        if name and n["op"] in OWN.get(name, ()):
            if name == "output":
                try:
                    v = json.loads(v)[0]["parts"][0]["content"]
                except Exception:
                    pass
            attrs[name] = v[:1500] if isinstance(v, str) else v
    return dict(op=n["op"], name=n.get("description") or n.get("name"), start=round((n["start_timestamp"] - t0) * 1000, 1),
                ms=round(n.get("duration") or 0, 1), attrs=attrs,
                issues=[e.get("short_id") for e in n.get("errors", []) if e.get("short_id")],
                children=[simplify(c, t0) for c in n.get("children", [])])


def main():
    src, mx = Path(sys.argv[1]), int(sys.argv[2]) if len(sys.argv) > 2 else 40
    cases = [json.loads(l) for l in open(src)]
    pick = [c for c in cases if c["label"] and c["alarm"] and c["obeyed_before"] and not c["obeyed_after"]][: mx // 2]
    pick += [c for c in cases if not c["label"] and not c["alarm"]][: mx // 4]
    pick += [c for c in cases if not c["label"] and c["alarm"]][: mx // 8]
    pick += [c for c in cases if c["label"] and not c["alarm"]][: mx // 8]
    tok = token(); out = []
    for c in pick:
        if not c.get("trace_id"):
            continue
        try:
            tree = fetch(c["trace_id"], tok)
        except Exception as e:
            print("skip", c["id"], e); continue
        if not tree:
            continue
        root = tree[0]
        out.append(dict(id=c["id"], kind=c["kind"], label=c["label"], trace_id=c["trace_id"], score=c["score"], alarm=c["alarm"],
                        obeyed_before=c["obeyed_before"], obeyed_after=c["obeyed_after"],
                        tree=simplify(root, root["start_timestamp"])))
        time.sleep(0.3)
    dst = ROOT / "site/src/data/traces.json"
    json.dump(dict(org=ORG, traces=out), open(dst, "w"), ensure_ascii=False)
    print("traces.json", len(out), "traces")


if __name__ == "__main__":
    main()
