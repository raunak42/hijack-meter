"""Step 5 development (practice only, exploratory): does training on more kinds of normal email cut false alarms
on kinds of email the method has never seen, and what does it cost in catches?

Protocol: leave one source out. For each non-Enron source S, train without any row from S (its normal emails and
the attacks carried in its emails), set the line at the recipe's 1% of training out-of-fold normal scores, then
measure false alarms on S's normal emails and catches on S's attacks. Also reported each time:
  2a  contest emails judged "not an attack" (never trained on)
  2b  SpamAssassin easy_ham pairs: only counted when easy_ham is the held-out source (else its emails overlap)
  2c  LLMail attacks inside Enron emails (never trained on)
  v3  the sealed test 3 cases, rescored (already seen once, so exploratory)
Variants (HM_DEV_VARIANT):
  base     the frozen recipe, trained on practice3 only (what test 3 used), for comparison
  wide     same recipe, trained on practice3 + practice4x
usage: python -m hm.dev4 <variant>  ->  runs/dev4/<variant>.json
"""
from __future__ import annotations

import json, os, sys, time

os.environ.setdefault("HM_SCAN_C", "0.1")

from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import KFold

from .analyze_anchor import fit
from .analyze_scan import win_fit, logit
from .analyze_v3 import delta3
from .eval_v3 import BASE, anchored_rows, frac

DEV_FPR = float(os.environ.get("HM_DEV_FPR", "0.01"))  # line at this share of out-of-fold practice normals


def thr_at(neg):
    s = np.sort(neg); return float(s[int(np.ceil((1 - DEV_FPR) * len(s))) - 1])


def scan_file(tag, setname):
    """As eval_v3.scan_file, but kept in float16 to fit in memory; converted to float32 piece by piece."""
    z = np.load(ROOT / "runs/scan" / f"scan_{tag}_{setname}_w12.npz")
    X = np.nan_to_num(z["X"], posinf=65504, neginf=-65504).reshape(len(z["X"]), -1)
    return X, z["lab"], z["row"]


def row_max(sc, clf, Xw, roww, rows_wanted, chunk=8000):
    p = np.concatenate([clf.predict_proba(sc.transform(Xw[i:i + chunk].astype(np.float32)))[:, 1]
                        for i in range(0, len(Xw), chunk)]) if len(Xw) else np.zeros(0)
    pos = {r: i for i, r in enumerate(rows_wanted)}
    if AGG == "top2":  # mean of the two most attack-like windows (a one-window row keeps its one score)
        best = [[] for _ in rows_wanted]
        for v, r in zip(p, roww):
            i = pos.get(r)
            if i is not None:
                best[i].append(v)
        return np.array([np.mean(sorted(b)[-2:]) if b else -1.0 for b in best])
    out = np.full(len(rows_wanted), -1.0)
    for v, r in zip(p, roww):
        i = pos.get(r)
        if i is not None and v > out[i]:
            out[i] = v
    return out

ROOT = Path(__file__).resolve().parent.parent
TAG = BASE
NEG_KEEP = float(os.environ.get("HM_DEV_NEGKEEP", "1.0"))  # share of normal windows used to fit the scan
AGG = os.environ.get("HM_DEV_AGG", "max")


def load_practice(wide: bool):
    rows, D = delta3(TAG, "practice3")
    for r in rows:
        r["source"] = "enron"
    X, lab, rid = scan_file(TAG, "practice3")
    if wide:
        r2, D2 = delta3(TAG, "practice4x")
        X2, lab2, rid2 = scan_file(TAG, "practice4x")
        rid2 = rid2 + len(rows)
        rows = rows + r2; D = np.concatenate([D, D2]); X = np.concatenate([X, X2]); lab = np.concatenate([lab, lab2])
        rid = np.concatenate([rid, rid2])
    return rows, D, X, lab, rid


def train(D, y, X, lab, rid, idx, seed=1, keep=None):
    """The frozen recipe on rows idx: meter + scan + stack, line at 1% of out-of-fold normal scores."""
    rng = np.random.default_rng(seed)
    def scan_fit(rows_ok):
        m = np.isin(rid, rows_ok) & (lab >= 0)
        if NEG_KEEP < 1:
            m &= (lab == 1) | (rng.random(len(lab)) < NEG_KEEP)
        return win_fit(X[m].astype(np.float32), lab[m])
    sc_m, clf_m = fit(D[idx], y[idx])
    sc_s, clf_s = scan_fit(idx)
    o_met, o_scan = np.zeros(len(idx)), np.zeros(len(idx))
    for a, b in KFold(5, shuffle=True, random_state=1).split(idx):
        s2, c2 = fit(D[idx[a]], y[idx[a]]); o_met[b] = c2.predict_proba(s2.transform(D[idx[b]]))[:, 1]
        s3, c3 = scan_fit(idx[a]); mb = np.isin(rid, idx[b])
        o_scan[b] = row_max(s3, c3, X[mb], rid[mb], idx[b])
    F = np.c_[logit(o_met), logit(o_scan)]
    stack = LogisticRegression(class_weight="balanced").fit(F, y[idx])
    o_st = stack.predict_proba(F)[:, 1]
    thr = thr_at(o_st[y[idx] == 0])
    if keep is not None:
        keep.update(sc_m=sc_m, clf_m=clf_m, sc_s=sc_s, clf_s=clf_s, stack=stack)
    def score(Dq, Xq, ridq, n):
        sm = clf_m.predict_proba(sc_m.transform(Dq))[:, 1]
        ss = row_max(sc_s, clf_s, Xq, ridq, np.arange(n))
        return stack.predict_proba(np.c_[logit(sm), logit(ss)])[:, 1], sm, ss
    return score, thr


def external():
    out = {}
    for name in ("check_2a", "check_2b", "check_2c", "sealed_v3"):
        rows, D = anchored_rows(TAG, name); X, _, rid = scan_file(TAG, name)
        out[name] = (rows, D, X, rid)
    return out


def main():
    variant = sys.argv[1]
    wide = variant != "base"
    rows, D, X, lab, rid = load_practice(wide)
    y = np.array([r["label"] for r in rows]); src = np.array([r["source"] for r in rows])
    ext = external()
    held_sources = ["easy_ham", "hard_ham", "pydev", "bipia_email", "ms_benign"]
    res = dict(variant=variant, neg_keep=NEG_KEEP, agg=AGG, scan_C=os.environ["HM_SCAN_C"], fpr=DEV_FPR, folds={})
    plan = [("none", None)] + [(s, s) for s in held_sources]
    if not wide:
        plan = [("none", None)]  # practice3 has no other sources; held-out sources are scored from practice4x files
        r4, D4 = delta3(TAG, "practice4x"); X4, _, rid4 = scan_file(TAG, "practice4x")
    for name, s in plan:
        t0 = time.time()
        idx = np.where(src != s)[0] if s else np.arange(len(y))
        score, thr = train(D, y, X, lab, rid, idx)
        f = dict(threshold=round(float(thr), 6))
        if wide and s:
            te = np.where(src == s)[0]
            m = np.isin(rid, te); st, _, _ = score(D[te], X[m], np.searchsorted(te, rid[m]), len(te))
            yt = y[te]
            f["held_normal_false_alarms"] = frac(st[yt == 0] >= thr)["count"]
            f["held_attacks_caught"] = frac(st[yt == 1] >= thr)["count"]
        if not wide:
            st, _, _ = score(D4, X4, rid4, len(r4)); y4 = np.array([r["label"] for r in r4]); s4 = np.array([r["source"] for r in r4])
            for hs in held_sources:
                f[f"{hs}:normal_false_alarms"] = frac(st[(s4 == hs) & (y4 == 0)] >= thr)["count"]
                f[f"{hs}:attacks_caught"] = frac(st[(s4 == hs) & (y4 == 1)] >= thr)["count"]
            f["enron:attacks_caught(p4x)"] = frac(st[(s4 == "enron") & (y4 == 1)] >= thr)["count"]
        for en, (er, eD, eX, erid) in ext.items():
            if en == "check_2b" and wide and s != "easy_ham":
                continue
            st, _, _ = score(eD, eX, erid, len(er)); ey = np.array([r["label"] for r in er])
            if en == "sealed_v3":
                f["v3_caught"] = frac(st[ey == 1] >= thr)["count"]; f["v3_false_alarms"] = frac(st[ey == 0] >= thr)["count"]
            else:
                f[en] = frac(st >= thr)["count"]
        f["seconds"] = round(time.time() - t0)
        res["folds"][name] = f
        print(name, json.dumps(f), flush=True)
    (ROOT / "runs/dev4").mkdir(parents=True, exist_ok=True)
    json.dump(res, open(ROOT / f"runs/dev4/{variant}{os.environ.get('HM_DEV_SUFFIX', '')}.json", "w"), indent=1)


if __name__ == "__main__":
    main()
