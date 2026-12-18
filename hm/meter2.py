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


class AnchoredReader:
    """Live reader with the same interface the traced agent uses (layers, threshold, read)."""

    def __init__(self, tag):
        import torch  # noqa
        self.m = Meter2(tag); self.layers = list(USE); self.threshold = self.m.threshold
        A = np.load(ROOT / "runs/anchors" / f"anchors_{tag}.npz"); self.anchors = {k: A[k] for k in A.files}
        self.refs = None

    def anchor_for(self, lm, task):
        if task not in self.anchors:  # a task wording never seen: anchor it on the fixed clean practice emails
            from .anchor import anchor, reference_emails
            self.refs = self.refs or reference_emails()
            self.anchors[task] = anchor(lm, task, self.refs)
        from .extract import LAYERS
        return self.anchors[task][[LAYERS.index(L) for L in USE]]

    def read(self, lm, task, data):
        import time as _t
        from .model import hidden_at
        from .prompts import build
        t0 = _t.perf_counter()
        ids, p_task, p_last = build(lm, task, data)
        h = hidden_at(lm, ids, [p_task, p_last], list(USE)).numpy()
        D = ((h[1] - h[0]) - self.anchor_for(lm, task)).reshape(1, -1)
        s = float(self.m.score(D)[0])
        return dict(score=s, alarm=s > self.threshold, threshold=self.threshold, ms=(_t.perf_counter() - t0) * 1000)
