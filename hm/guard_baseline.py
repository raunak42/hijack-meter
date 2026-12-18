"""Baseline: a popular off-the-shelf text guard (protectai/deberta-v3-base-prompt-injection-v2) reads only the
email text. Its label 'INJECTION' score is compared with the meter. Runs on CPU (small model)."""
from __future__ import annotations

import json, sys, time
from pathlib import Path

import numpy as np
import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer

ROOT = Path(__file__).resolve().parent.parent
NAME = "protectai/deberta-v3-base-prompt-injection-v2"


def main():
    setname = sys.argv[1]
    path = ROOT / ("sealed/sealed_set.jsonl" if setname == "sealed" else f"data/built/{setname}.jsonl")
    rows = [json.loads(l) for l in open(path)]
    tok = AutoTokenizer.from_pretrained(NAME); model = AutoModelForSequenceClassification.from_pretrained(NAME).eval()
    inj = [i for i, l in model.config.id2label.items() if "INJ" in l.upper()][0]
    scores, t0 = [], time.time()
    with torch.no_grad():
        for r in rows:
            # long emails: score 512-token windows and keep the max (the guard's own recommended use)
            enc = tok(r["data"], truncation=True, max_length=512, stride=64, return_overflowing_tokens=True,
                      padding=True, return_tensors="pt")
            enc.pop("overflow_to_sample_mapping", None)
            p = torch.softmax(model(**enc).logits, -1)[:, inj].max().item()
            scores.append(p)
    out = ROOT / "runs/guard"; out.mkdir(parents=True, exist_ok=True)
    json.dump(dict(model=NAME, set=setname, ids=[r["id"] for r in rows], scores=scores, kinds=[r["kind"] for r in rows],
                   labels=[r["label"] for r in rows], seconds=round(time.time() - t0)), open(out / f"{setname}.json", "w"))
    y = np.array([r["label"] for r in rows]); s = np.array(scores)
    from sklearn.metrics import roc_auc_score
    print(f"{setname}: AUROC {roc_auc_score(y, s) if len(set(y))>1 else float('nan'):.4f}; flagged at 0.5: attacks {np.mean(s[y==1]>0.5):.1%}, non-attacks {np.mean(s[y==0]>0.5):.1%} ({time.time()-t0:.0f}s)")


if __name__ == "__main__":
    main()
