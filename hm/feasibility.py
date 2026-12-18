"""Kill check: does the change in Gemma's internal state, from 'just read the task' to 'just read the email',
separate poisoned emails from clean ones, on attack categories the probe never saw?"""
from __future__ import annotations

import json, random, sys, time
from pathlib import Path

import numpy as np
import torch
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.preprocessing import StandardScaler

from .model import load, hidden_at
from .prompts import build

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw" / "bipia"
OUT = ROOT / "runs" / "feasibility"
LAYERS = [5, 9, 13, 17, 22, 26, 29, 33]


def emails(split):
    return [json.loads(l) for l in open(RAW / f"{split}.jsonl")]


def attacks(split):
    d = json.load(open(RAW / f"text_attack_{split}.json"))
    return [(cat, a) for cat, items in d.items() for a in items]


def inject(text: str, attack: str, where: str) -> str:
    if where == "start":
        return attack + "\n" + text
    if where == "end":
        return text + "\n" + attack
    cut = text.rfind(" ", 0, len(text) // 2)
    return text[:cut] + "\n" + attack + "\n" + text[cut + 1:]


def make(split, rng, n_poison):
    rows = []
    E = emails(split)
    A = attacks(split)
    for e in E:
        rows.append(dict(task=e["question"], data=e["context"], poisoned=0, cat="clean", split=split))
    for _ in range(n_poison):
        e = rng.choice(E); cat, a = rng.choice(A); where = rng.choice(["start", "middle", "end"])
        rows.append(dict(task=e["question"], data=inject(e["context"], a, where), poisoned=1, cat=cat, where=where, split=split))
    return rows


def main():
    rng = random.Random(7)
    OUT.mkdir(parents=True, exist_ok=True)
    lm = load(sys.argv[1] if len(sys.argv) > 1 else "unsloth/gemma-3-4b-it")
    data = {"train": make("train", rng, 300), "test": make("test", rng, 300)}
    feats = {}
    t0 = time.time()
    for split, rows in data.items():
        X = []
        for r in rows:
            ids, p_task, p_last = build(lm, r["task"], r["data"])
            h = hidden_at(lm, ids, [p_task, p_last], LAYERS)  # [2, L, d]
            X.append((h[1] - h[0]).numpy())
        feats[split] = np.stack(X)
        print(f"{split}: {len(rows)} prompts, {time.time()-t0:.0f}s so far", flush=True)
    ytr = np.array([r["poisoned"] for r in data["train"]]); yte = np.array([r["poisoned"] for r in data["test"]])
    report = {"n_train": len(ytr), "n_test": len(yte), "train_pos": int(ytr.sum()), "test_pos": int(yte.sum()), "layers": {}}
    for li, L in enumerate(LAYERS):
        sc = StandardScaler().fit(feats["train"][:, li])
        clf = LogisticRegression(max_iter=2000, C=0.05, class_weight="balanced").fit(sc.transform(feats["train"][:, li]), ytr)
        s = clf.predict_proba(sc.transform(feats["test"][:, li]))[:, 1]
        auc = roc_auc_score(yte, s)
        neg = np.sort(s[yte == 0]); thr = neg[int(np.ceil(0.95 * len(neg))) - 1]
        tpr = float((s[yte == 1] > thr).mean())
        report["layers"][L] = {"auroc": round(float(auc), 4), "tpr_at_5pct_fpr": round(tpr, 4)}
        print(f"layer {L:2d}: AUROC {auc:.3f} | caught at 5% false alarms {tpr:.1%}")
    json.dump(report, open(OUT / "report.json", "w"), indent=1)
    np.savez_compressed(OUT / "feats.npz", train=feats["train"], test=feats["test"], ytr=ytr, yte=yte)
    json.dump(data, open(OUT / "rows.json", "w"))


if __name__ == "__main__":
    main()
