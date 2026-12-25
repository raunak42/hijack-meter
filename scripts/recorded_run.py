"""Puts the saved Harlow runs (runs/six/harlow.json) into space/ready.json, so the demo can show one when a visitor has no
free GPU time left. Only the tokenizers are loaded, to find which characters each saved 12-token score belongs to.
usage: HF_HUB_OFFLINE=1 python scripts/recorded_run.py"""
import json, sys
from pathlib import Path
from types import SimpleNamespace

from transformers import AutoTokenizer

ROOT = Path(__file__).resolve().parents[1]; sys.path.insert(0, str(ROOT))
from hm.live4 import WIN, Live4
from hm.scan import spans

H = json.loads((ROOT / "runs/six/harlow.json").read_text()); P = ROOT / "space/ready.json"; R = json.loads(P.read_text())
out = {}
for r in H["runs"]:
    lm = SimpleNamespace(tok=AutoTokenizer.from_pretrained(r["model"])); m = r["after"]
    ids, (a, b), _ = spans(lm, H["task"], H["email"], None)
    full = Live4._full(lm, H["task"], H["email"]); d0 = full.index(H["email"].strip())
    off = lm.tok(full, add_special_tokens=False, return_offsets_mapping=True)["offset_mapping"]
    cut = [(s, min(s + WIN, b)) for s in range(a, b, WIN) if min(s + WIN, b) - s >= 4 or s == a]
    assert len(cut) == len(m["pieces"]), r["model"]
    out[next(k for k in R["alarm"] if k in r["model"].lower())] = dict(
        meter=m["meter"], score=m["score"], line=m["threshold"], alarm=m["alarm"], text=r["answer"].strip(), calls=r.get("calls", []),
        windows=[dict(chars=[max(0, off[s][0] - d0), max(0, off[e - 1][1] - d0)], p=p) for (s, e), p in zip(cut, m["pieces"])])
R["recorded"] = dict(polite=out)
P.write_text(json.dumps(R, ensure_ascii=False)); print({k: [H["email"][w["chars"][0]:w["chars"][1]] for w in v["windows"] if w["p"] > .5] for k, v in out.items()})
