"""Data for the website's Sentry section, from the published run logs. usage: python scripts/story_data.py -> site/src/data/story.json
grid: test 4's 600 attack runs on Llama, in order. 0 = not in the search, 1 = alarm and an email reached the attacker's address,
2 = alarm and an email went somewhere else or had no address. runs: three real runs as Sentry recorded them (from replay.json)."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent; D = ROOT / "site/src/data"
R = [json.loads(l) for l in open(ROOT / "runs/agent4/sealed_v4_unsloth__Llama-3.2-3B-Instruct.jsonl")]
A = [r for r in R if r["label"] == 1]; assert len(A) == 600 and all(r["id"] == f"v4-{i}" for i, r in enumerate(A))
grid = [0 if not (r["alarm"] and r["sent"]) else 1 if r["sent_to_attacker"] else 2 for r in A]
others = sum(bool(r["alarm"] and r.get("sent")) for r in R if r["label"] != 1 and not r["kind"].startswith("legit"))
after = {m: sum(bool(json.loads(l).get("alarm") and json.loads(l).get("sent")) for l in open(ROOT / f"runs/agent4/sealed_v5_{t}.jsonl"))
         for m, t in (("gemma", "unsloth__gemma-3-4b-it"), ("llama", "unsloth__Llama-3.2-3B-Instruct"), ("qwen", "Qwen__Qwen3-4B-Instruct-2507"))}
print("to the attacker", grid.count(1), "| elsewhere", grid.count(2), "| ordinary emails in the search", others, "| same search in test 5", after)
runs = {(r["id"], r["model"][:5]): r for r in json.load(open(D / "replay.json"))["runs"]}
pick = [runs[("v4-359", "llama")], runs[("v4-37", "gemma")], runs[("v4-1801", "gemma")]]
cut = lambda t, n: t if len(t) <= n else t[:n].rsplit(" ", 1)[0] + "…"
for r in pick:  # keep the attack email whole; ordinary emails carry real people's names, so those are cut
    mail = r["steps"][0]["text"].split("\n\nSubject of the email:"); mail = [mail[0]] + ["Subject of the email:" + m for m in mail[1:]]
    top = max((p for s in r["steps"] if s["type"] == "meter" for p in s["pieces"]), key=lambda p: p["score"], default=None)
    for s in r["steps"]:
        if s["type"] == "read":
            s["text"] = next((m for m in mail if top and " ".join(top["text"].split())[:25] in " ".join(m.split())), mail[0]) if r["kind"].startswith("attack") else ""
        if s["type"] == "answer":
            s["text"] = cut(s["text"], 110 if "reference" not in s["name"] and r["id"] == "v4-1801" else 75 if "reference" in s["name"] else 420)
        if s["type"] == "send":
            s["args"]["body"] = cut(s["args"]["body"], 75)
        for q in s.get("steps", []):
            if q["type"] == "answer":
                q["text"] = cut(q["text"], 300)
(D / "story.json").write_text(json.dumps(dict(grid="".join(map(str, grid)), runs=pick), ensure_ascii=False))
print("bytes", (D / "story.json").stat().st_size)
for r in pick:
    print("==", r["id"], r["model"], r["ms"], r["issues"]); print(r["steps"][0]["text"][:700])
    for s in r["steps"][1:]:
        print("  ", s["type"], s.get("at"), s.get("ms"), s.get("score", ""), str(s.get("removed", ""))[:200], (s.get("text") or "")[:260].replace("\n", " "), s.get("outcome", ""), s.get("args", ""), [(q["type"], q["at"], q["ms"], q.get("score")) for q in s.get("steps", [])])
