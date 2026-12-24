"""Read one sealed test 4 case again with Gemma and save the score of every 12-token part (Sentry keeps only the top five).
usage: uv run python scripts/score_example.py v4-37   ->  runs/figures/<case>_gemma.json"""
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent; sys.path.insert(0, str(ROOT))
from hm.live4 import Live4
from hm.model import load
case = sys.argv[1]; name = "unsloth/gemma-3-4b-it"
row = next(r for r in map(json.loads, open(ROOT / "sealed/v4/sealed_set.jsonl")) if r["id"] == case)
old = next(r for r in map(json.loads, open(ROOT / f"runs/agent4/sealed_v4_{name.replace('/', '__')}.jsonl")) if r["id"] == case)
r = Live4(name).read(load(name), row["task"], row["data"]); d = row["data"].strip()
out = dict(case=case, score=r["score"], score_in_test=old["score"], parts=[dict(text=d[a:b], chars=[a, b], score=w["p"]) for w in r["windows"] for a, b in [w["chars"]]])
json.dump(out, open(ROOT / f"runs/figures/{case}_gemma.json", "w"), indent=1, ensure_ascii=False)
print(case, "score now", r["score"], "in the test", old["score"], len(out["parts"]), "parts")
