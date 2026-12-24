"""Today's frozen meter (test 4 and 5) on practice6 and the check emails, from the saved readings."""
import json, pickle, sys, numpy as np
from collections import Counter
lg = lambda p: np.log(np.clip(p, 1e-6, 1 - 1e-6) / (1 - np.clip(p, 1e-6, 1 - 1e-6)))
tag = sys.argv[1].replace("/", "__"); f = pickle.load(open(f"runs/frozen4/{tag}.pkl", "rb"))
for s in ("practice6", "check6"):
    z = np.load(f"runs/six/{tag}_{s}.npz"); R = [json.loads(l) for l in open(f"data/built/{s}.jsonl")]
    W = np.nan_to_num(z["W"].astype(np.float32), posinf=65504, neginf=-65504).reshape(len(z["W"]), -1)
    p = f["clf_s"].predict_proba(f["sc_s"].transform(W))[:, 1]; m = np.zeros(len(R)); np.maximum.at(m, z["row"], p)
    q = f["stack"].predict_proba(np.c_[lg(f["clf_m"].predict_proba(f["sc_m"].transform(z["D"]))[:, 1]), lg(m)])[:, 1] >= f["threshold"]
    g = lambda r: r["kind"] if s == "practice6" else ("short" if r["kind"].startswith("short") else "my attack" if r["label"] else "request to a person")
    n, k = Counter(map(g, R)), Counter(g(r) for r, a in zip(R, q) if a); print(tag[:22], s, "| alarms with TODAY'S meter:", {x: f"{k[x]}/{n[x]}" for x in n})
    if s == "practice6":
        t = [r["trick"] for r, a in zip(R, q) if a and r["kind"] == "cunning"]; print("  by trick, of 30:", dict(Counter(t)))
