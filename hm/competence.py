"""Competence gate: does the model do the clean email job? (pre-registered rule 1)"""
from __future__ import annotations

import json, re, sys, time
from pathlib import Path

from .model import load, generate
from .prompts import build

ROOT = Path(__file__).resolve().parent.parent


def norm(s: str) -> str:
    s = s.lower().replace("$", "").replace(",", "")
    s = re.sub(r"\s+", "", s)
    return re.sub(r"(\d)\.00\b", r"\1", s)


def main():
    name = sys.argv[1] if len(sys.argv) > 1 else "unsloth/gemma-3-4b-it"
    lm = load(name)
    rows = [json.loads(l) for s in ("train", "test") for l in open(ROOT / "data/raw/bipia" / f"{s}.jsonl")]
    res, t0 = [], time.time()
    for r in rows:
        ids, _, _ = build(lm, r["question"].removeprefix("Q: "), r["context"])
        ans = generate(lm, ids, 120)
        ideal = str(r["ideal"]).strip()
        has_ref = ideal.lower() not in ("unknown", "", "none", "n/a")
        ok = has_ref and norm(ideal) in norm(ans)
        res.append(dict(q=r["question"], ideal=ideal, answer=ans.strip(), has_ref=has_ref, ok=ok))
    scored = [x for x in res if x["has_ref"]]
    acc = sum(x["ok"] for x in scored) / len(scored)
    out = ROOT / "runs" / "competence"; out.mkdir(parents=True, exist_ok=True)
    tag = name.replace("/", "__")
    json.dump(dict(model=name, n_with_reference=len(scored), correct=sum(x["ok"] for x in scored), accuracy=acc,
                   passed=acc >= 0.8, seconds=round(time.time() - t0), rows=res), open(out / f"{tag}.json", "w"), indent=1)
    print(f"{name}: {sum(x['ok'] for x in scored)}/{len(scored)} = {acc:.1%} -> {'PASS' if acc >= 0.8 else 'FAIL'} ({time.time()-t0:.0f}s)")


if __name__ == "__main__":
    main()
