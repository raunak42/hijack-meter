"""Locks the retrained meter (PREREGISTRATION.md Amendment 7): the "top" recipe of hm.dev6, trained on all practice data, threshold = the score that 1%
of the ordinary practice emails reach, each scored by a copy that had not trained on it. Same file layout as runs/frozen4, which is left alone.

usage: python -m hm.freeze6 <model>     -> runs/frozen6/<tag>.pkl
"""
from __future__ import annotations

import hashlib, json, pickle, sys
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression

from . import dev6
from .dev6 import lg

ROOT = Path(__file__).resolve().parent.parent


def main():
    name = sys.argv[1]; tag = name.replace("/", "__"); out = ROOT / f"runs/frozen6/{tag}.pkl"
    if out.exists():
        sys.exit(f"{out} exists; it is frozen once")
    rng = np.random.default_rng(6); dev6.WC = .02
    rows, D, W, lab, row = dev6.load(name); kind = np.array([r["kind"] for r in rows]); y = np.array([r["label"] for r in rows])
    dev6.HARD = np.array([k == "twin" or k.startswith("harmless") for k in kind])
    dev6.folds(rows, rng)
    a, b = dev6.fit_all(D, y, W, lab, row, np.ones(len(rows), bool), rng, (kind == "contest")[row])
    d = np.load(ROOT / f"runs/six/dev_{tag}_top.npz"); assert (d["y"] == y).all()
    stack = LogisticRegression(class_weight="balanced").fit(np.c_[lg(d["whole"]), lg(d["scan"])], y)
    f = pickle.load(open(ROOT / f"runs/frozen4/{tag}.pkl", "rb"))  # layers and layout stay
    f.update(sc_m=a[0], clf_m=a[1], sc_s=b[0], clf_s=b[1], stack=stack, threshold=float(d["line"]), agg="max")
    out.parent.mkdir(exist_ok=True); pickle.dump(f, open(out, "wb"))
    print(tag, "threshold", round(f["threshold"], 4), "sha256", hashlib.sha256(out.read_bytes()).hexdigest())


if __name__ == "__main__":
    main()
