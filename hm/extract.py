"""Read the model's internal state for every case in a set: at the end of the user's task and right before
it answers. Saves float16 arrays [n, 2, len(LAYERS), d]."""
from __future__ import annotations

from .sets import set_path
import json, sys, time
from pathlib import Path

import numpy as np

from .model import load, hidden_at, hidden_at_fast
import os
from .prompts import build

ROOT = Path(__file__).resolve().parent.parent
LAYERS = [int(x) for x in os.environ['HM_LAYERS'].split(',')] if os.environ.get('HM_LAYERS') else [5, 9, 13, 17, 22, 26, 29, 33]
FAST = bool(os.environ.get('HM_LAYERS'))


def extract(lm, rows):
    X, t0 = [], time.time()
    for i, r in enumerate(rows):
        ids, p_task, p_last = build(lm, r["task"], r["data"])
        X.append((hidden_at_fast if FAST else hidden_at)(lm, ids, [p_task, p_last], LAYERS).numpy().astype(np.float16))
        if i % 100 == 99:
            import torch
            if torch.backends.mps.is_available():
                torch.mps.empty_cache()
        if i % 50 == 49:
            print(f"  {i+1}/{len(rows)} {time.time()-t0:.0f}s", flush=True)
    return np.stack(X)


def main():
    name, sets = sys.argv[1], sys.argv[2:]
    lm = load(name)
    tag = name.replace("/", "__")
    for s in sets:
        path = set_path(s)
        rows = [json.loads(l) for l in open(path)]
        X = extract(lm, rows)
        out = ROOT / "runs" / "feats"; out.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(out / f"feats_{tag}_{s}.npz", X=X, y=np.array([r["label"] for r in rows]), layers=np.array(LAYERS))
        print(f"{s}: saved {X.shape}")


if __name__ == "__main__":
    main()
