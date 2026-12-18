"""The anchored meter (v2). Score = logistic regression on (movement - task anchor), layers 9/13/17.
Trained on practice + practice_tasks of the model being read; threshold at 1% out-of-fold false alarms.
`python -m hm.meter2 <tag>` trains and freezes it to runs/meter/meter2_<tag>.npz."""
from __future__ import annotations

import json, sys, time
from pathlib import Path

import numpy as np

from .analyze_anchor import fit, oof_threshold, USE
from .sets import set_path

ROOT = Path(__file__).resolve().parent.parent
TRAIN_SETS = ("practice", "practice_tasks")


def anchored_delta(tag, setname):
    rows = [json.loads(l) for l in open(set_path(setname))]
    d = np.load(ROOT / "runs/feats" / f"feats_{tag}_{setname}.npz")
    X = d["X"].astype(np.float32); layers = list(d["layers"]); idx = [layers.index(L) for L in USE]
    delta = (X[:, 1] - X[:, 0])[:, idx]
    A = np.load(ROOT / "runs/anchors" / f"anchors_{tag}.npz")
    anc = np.stack([A[r["task"]][idx] for r in rows])
    return rows, (delta - anc).reshape(len(rows), -1)


def train(tag):
    D, y = [], []
    for s in TRAIN_SETS:
        rows, Ds = anchored_delta(tag, s); D.append(Ds); y += [r["label"] for r in rows]
    D = np.concatenate(D); y = np.array(y)
    thr = oof_threshold(D, y); sc, clf = fit(D, y)
    out = ROOT / "runs/meter" / f"meter2_{tag}.npz"
    np.savez(out, mean=sc.mean_, scale=sc.scale_, coef=clf.coef_[0], intercept=clf.intercept_, threshold=thr, layers=np.array(USE))
    meta = dict(tag=tag, threshold=float(thr), layers=list(USE), train_sets=list(TRAIN_SETS), n=len(y),
                frozen_at=time.strftime("%Y-%m-%dT%H:%M:%S%z"))
    json.dump(meta, open(out.with_suffix(".json"), "w"), indent=1); print(meta)


class Meter2:
    def __init__(self, tag):
        z = np.load(ROOT / "runs/meter" / f"meter2_{tag}.npz")
        self.mean, self.scale, self.coef, self.b, self.threshold = z["mean"], z["scale"], z["coef"], float(z["intercept"][0]), float(z["threshold"])

    def score(self, D):
        return 1 / (1 + np.exp(-(((D - self.mean) / self.scale) @ self.coef + self.b)))


if __name__ == "__main__":
    train(sys.argv[1] if len(sys.argv) > 1 else "unsloth__gemma-3-4b-it")
