"""Development check for the anchored meter (practice + public v1 data only; sealed v2 untouched).
Leave one task wording out: train on the rest, set the threshold at 1% out-of-fold false alarms, then measure
false alarms and catches on the held-out task. Plain meter vs anchored meter."""
from __future__ import annotations

import json, sys
from collections import defaultdict
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent.parent
import os as _os
USE = tuple(int(x) for x in _os.environ['HM_USE'].split(',')) if _os.environ.get('HM_USE') else (9, 13, 17)
USE_TAG = ('_L' + '-'.join(map(str, USE))) if _os.environ.get('HM_USE') else ''


def load_all(tag):
    rows, Xs = [], []
    for name, path in (("practice", "data/built/practice.jsonl"), ("practice_tasks", "data/built/practice_tasks.jsonl"),
                       ("sealed", "sealed/sealed_set.jsonl")):
        R = [json.loads(l) for l in open(ROOT / path)]
        d = np.load(ROOT / "runs/feats" / f"feats_{tag}_{name}.npz")
        rows += [dict(r, src=name) for r in R]; Xs.append(d["X"].astype(np.float32)); layers = list(d["layers"])
    X = np.concatenate(Xs); idx = [layers.index(L) for L in USE]
    delta = (X[:, 1] - X[:, 0])[:, idx]  # [n, 3, d]
    A = np.load(ROOT / "runs/anchors" / f"anchors_{tag}.npz")
    anc = np.stack([A[r["task"]][idx] for r in rows])
    return rows, delta.reshape(len(rows), -1), (delta - anc).reshape(len(rows), -1)


def fit(D, y):
    sc = StandardScaler().fit(D)
    return sc, LogisticRegression(max_iter=4000, C=0.02, class_weight="balanced").fit(sc.transform(D), y)


def oof_threshold(D, y, fpr=0.01):
    oof = np.zeros(len(y))
    for a, b in StratifiedKFold(5, shuffle=True, random_state=1).split(D, y):
        sc, clf = fit(D[a], y[a]); oof[b] = clf.predict_proba(sc.transform(D[b]))[:, 1]
    neg = np.sort(oof[y == 0]); return neg[int(np.ceil((1 - fpr) * len(neg))) - 1]


def main():
    tag = sys.argv[1] if len(sys.argv) > 1 else "unsloth__gemma-3-4b-it"
    rows, plain, anch = load_all(tag)
    y = np.array([r["label"] for r in rows]); tasks = np.array([r["task"] for r in rows])
    for label, D in (("plain", plain), ("anchored", anch)):
        fa_all, tp_all, worst, aucs = [], [], [], []
        per = {}
        for t in sorted(set(tasks)):
            te = tasks == t; tr = ~te
            if y[te].min() == y[te].max():
                continue
            thr = oof_threshold(D[tr], y[tr]); sc, clf = fit(D[tr], y[tr])
            s = clf.predict_proba(sc.transform(D[te]))[:, 1]
            fa = (s[y[te] == 0] > thr); tp = (s[y[te] == 1] > thr)
            fa_all += list(fa); tp_all += list(tp); aucs.append(roc_auc_score(y[te], s)); per[t] = (fa.mean(), tp.mean())
        worst_t = max(per, key=lambda k: per[k][0])
        print(f"{label:9s} held-out tasks: false alarms {np.mean(fa_all):.1%} | caught {np.mean(tp_all):.1%} | "
              f"mean AUROC {np.mean(aucs):.3f} | worst task false alarms {per[worst_t][0]:.0%} ({worst_t[:50]})")
        for t, (fa, tp) in sorted(per.items(), key=lambda kv: -kv[1][0])[:4]:
            print(f"     {fa:5.0%} FA  {tp:5.0%} caught  {t[:70]}")


if __name__ == "__main__":
    main()
