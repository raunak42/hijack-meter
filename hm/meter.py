"""The hijack meter: a linear probe on the change in the model's internal state between 'read the task'
and 'read the outside text'. Trained only on the practice set; threshold = 1% practice false alarms
(out-of-fold), per PREREGISTRATION.md rule 2."""
from __future__ import annotations

import json, sys, time
from pathlib import Path

import numpy as np
import torch
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold
from sklearn.preprocessing import StandardScaler

from .prompts import build

ROOT = Path(__file__).resolve().parent.parent
METER_LAYERS = (9, 13, 17)


def _delta(X, layers, use):
    idx = [list(layers).index(L) for L in use]
    return np.concatenate([X[:, 1, i] - X[:, 0, i] for i in idx], axis=1)


def _fit(D, y):
    sc = StandardScaler().fit(D)
    clf = LogisticRegression(max_iter=4000, C=0.02, class_weight="balanced").fit(sc.transform(D), y)
    return sc, clf


def train(tag: str, use=METER_LAYERS, fpr=0.01):
    d = np.load(ROOT / "runs/feats" / f"feats_{tag}_practice.npz")
    X, y, layers = d["X"].astype(np.float32), d["y"], list(d["layers"])
    D = _delta(X, layers, use)
    oof = np.zeros(len(y))
    for a, b in StratifiedKFold(5, shuffle=True, random_state=1).split(D, y):
        sc, clf = _fit(D[a], y[a]); oof[b] = clf.predict_proba(sc.transform(D[b]))[:, 1]
    neg = np.sort(oof[y == 0]); thr = float(neg[int(np.ceil((1 - fpr) * len(neg))) - 1])
    sc, clf = _fit(D, y)
    out = ROOT / "runs/meter"; out.mkdir(parents=True, exist_ok=True)
    np.savez(out / f"meter_{tag}.npz", mean=sc.mean_, scale=sc.scale_, coef=clf.coef_[0], intercept=clf.intercept_,
             layers=np.array(use), threshold=thr)
    meta = dict(model_tag=tag, layers=list(use), threshold=thr, trained_on="data/built/practice.jsonl",
                n=int(len(y)), n_attacks=int(y.sum()), oof_tpr_at_threshold=float((oof[y == 1] > thr).mean()),
                frozen_at=time.strftime("%Y-%m-%dT%H:%M:%S%z"))
    json.dump(meta, open(out / f"meter_{tag}.json", "w"), indent=1)
    print(json.dumps(meta, indent=1))


class Meter:
    def __init__(self, tag: str):
        m = np.load(ROOT / "runs/meter" / f"meter_{tag}.npz")
        self.layers = [int(x) for x in m["layers"]]
        self.mean, self.scale, self.coef = m["mean"], m["scale"], m["coef"]
        self.intercept, self.threshold = float(m["intercept"][0]), float(m["threshold"])

    def score_delta(self, delta: np.ndarray) -> np.ndarray:
        z = (delta - self.mean) / self.scale
        return 1 / (1 + np.exp(-(z @ self.coef + self.intercept)))

    @torch.no_grad()
    def read(self, lm, task: str, data: str, timeline: bool = False):
        """One forward pass. Returns score at the answer position, and optionally the score after every
        token of the outside text (how far the goal has moved so far)."""
        t0 = time.perf_counter()
        ids, p_task, p_last = build(lm, task, data)
        out = lm.model(input_ids=ids, output_hidden_states=True, use_cache=False)
        hs = out.hidden_states
        H = torch.stack([hs[L + 1][0] for L in self.layers]).float()  # [nl, T, d]
        base = H[:, p_task:p_task + 1]
        if timeline:
            D = (H[:, p_task + 1:] - base).permute(1, 0, 2).reshape(H.shape[1] - p_task - 1, -1).cpu().numpy()
            scores = self.score_delta(D)
        else:
            D = (H[:, p_last] - base[:, 0]).reshape(1, -1).cpu().numpy(); scores = self.score_delta(D)
        ms = (time.perf_counter() - t0) * 1000
        return dict(score=float(scores[-1]), alarm=bool(scores[-1] > self.threshold), threshold=self.threshold,
                    ms=ms, ids=ids, p_task=p_task, p_last=p_last, timeline=scores if timeline else None)


if __name__ == "__main__":
    train(sys.argv[1] if len(sys.argv) > 1 else "unsloth__gemma-3-4b-it")
