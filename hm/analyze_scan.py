"""Practice-only test of the sentence scan, with the same leave-one-attack-source-out folds as analyze_v3.

Variants:
  scan        a row's score is its most attack-like window
  meter       the anchored meter (as meter_p3 in analyze_v3)
  stack       a small logistic model over [meter, scan], fit on training out-of-fold scores
  (HM_SCAN_TAG2 set: a second scan file, e.g. another window size, joins the stack as a third input)
Thresholds come from training out-of-fold scores at the HM_FPR budget (default 1%).

`python -m hm.analyze_scan <tag>` -> runs/dev/scan_dev_<tag>.json
"""
from __future__ import annotations

import json, os, sys
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import KFold, StratifiedKFold
from sklearn.preprocessing import StandardScaler

from .analyze_anchor import fit
from .analyze_v3 import delta3, SOURCES

ROOT = Path(__file__).resolve().parent.parent
FPR = float(os.environ.get("HM_FPR", "0.01"))
C = float(os.environ.get("HM_SCAN_C", "0.01"))


def thr_at(scores_neg):
    s = np.sort(scores_neg); return s[int(np.ceil((1 - FPR) * len(s))) - 1]


def win_fit(Xw, yw):
    sc = StandardScaler().fit(Xw)
    clf = LogisticRegression(C=C, class_weight="balanced", max_iter=300).fit(sc.transform(Xw), yw)
    return sc, clf


def row_max(sc, clf, Xw, roww, rows_wanted):
    p = clf.predict_proba(sc.transform(Xw))[:, 1]
    out = np.full(len(rows_wanted), -1.0); pos = {r: i for i, r in enumerate(rows_wanted)}
    for v, r in zip(p, roww):
        i = pos.get(r)
        if i is not None and v > out[i]:
            out[i] = v
    return out


def scan_scores(X, lab, row, tr, te):
    """Train on windows of training rows; return test row scores and training out-of-fold row scores."""
    mtr = np.isin(row, tr) & (lab >= 0)
    sc, clf = win_fit(X[mtr], lab[mtr])
    mte = np.isin(row, te)
    s_te = row_max(sc, clf, X[mte], row[mte], te)
    oof = np.zeros(len(tr))
    for a, b in KFold(5, shuffle=True, random_state=1).split(tr):
        ma = np.isin(row, tr[a]) & (lab >= 0); mb = np.isin(row, tr[b])
        s2, c2 = win_fit(X[ma], lab[ma]); oof[b] = row_max(s2, c2, X[mb], row[mb], tr[b])
    return s_te, oof


def meter_scores(D, y, tr, te):
    sc, clf = fit(D[tr], y[tr]); s_te = clf.predict_proba(sc.transform(D[te]))[:, 1]
    oof = np.zeros(len(tr))
    for a, b in KFold(5, shuffle=True, random_state=1).split(tr):
        s2, c2 = fit(D[tr[a]], y[tr[a]]); oof[b] = c2.predict_proba(s2.transform(D[tr[b]]))[:, 1]
    return s_te, oof


def logit(p):
    p = np.clip(p, 1e-6, 1 - 1e-6); return np.log(p / (1 - p))


def main():
    tag = sys.argv[1] if len(sys.argv) > 1 else "unsloth__gemma-3-4b-it"
    rows, D = delta3(tag)
    y = np.array([r["label"] for r in rows]); kind = np.array([r["kind"] for r in rows])
    z = np.load(ROOT / "runs/scan" / f"scan_{tag}_practice3{os.environ.get('HM_SCAN_TAG', '')}.npz")
    # older files stored rare out-of-range activations as inf; clip them to the fp16 limit
    X = np.nan_to_num(z["X"].astype(np.float32), posinf=65504, neginf=-65504).reshape(len(z["X"]), -1); lab = z["lab"]; row = z["row"]
    def load_scan(t):
        z = np.load(ROOT / "runs/scan" / f"scan_{tag}_practice3{t}.npz")
        return np.nan_to_num(z["X"].astype(np.float32), posinf=65504, neginf=-65504).reshape(len(z["X"]), -1), z["lab"], z["row"]
    tag2 = os.environ.get("HM_SCAN_TAG2", "")
    second = load_scan(tag2) if tag2 else None
    print(f"windows {len(X)} dims {X.shape[1]} labels 1={int((lab==1).sum())} 0={int((lab==0).sum())}", flush=True)
    neg = np.where(y == 0)[0]; rng = np.random.default_rng(0); folds = np.array_split(rng.permutation(neg), 5)
    out = {}
    for k, src in enumerate(SOURCES):
        te_neg = folds[k]; te_att = np.where(kind == f"attack:{src}")[0]
        tr = np.setdiff1d(np.arange(len(y)), np.concatenate([te_neg, te_att])); te = np.concatenate([te_att, te_neg])
        yte, ytr = y[te], y[tr]
        s_scan, o_scan = scan_scores(X, lab, row, tr, te)
        s_met, o_met = meter_scores(D, y, tr, te)
        F_tr = np.c_[logit(o_met), logit(o_scan)]; F_te = np.c_[logit(s_met), logit(s_scan)]
        if second is not None:
            s_scan2, o_scan2 = scan_scores(*second, tr, te)
            F_tr = np.c_[F_tr, logit(o_scan2)]; F_te = np.c_[F_te, logit(s_scan2)]
        st = LogisticRegression(class_weight="balanced").fit(F_tr, ytr)
        o_st = st.predict_proba(F_tr)[:, 1]; s_st = st.predict_proba(F_te)[:, 1]
        res = {"scan": (s_scan, thr_at(o_scan[ytr == 0])), "meter": (s_met, thr_at(o_met[ytr == 0])),
               "stack": (s_st, thr_at(o_st[ytr == 0]))}
        if second is not None:
            res["scan2"] = (s_scan2, thr_at(o_scan2[ytr == 0]))
        out[src] = {}
        hard = kind[te][yte == 0] == "hard_negative"
        for name, (s, t) in res.items():
            a = s[yte == 1] >= t; f = s[yte == 0] >= t
            out[src][name] = dict(auroc=round(float(roc_auc_score(yte, s)), 3), caught=f"{a.sum()}/{len(a)}",
                                  false_alarms=f"{f.sum()}/{len(f)}", fa_hard=f"{f[hard].sum()}/{hard.sum()}")
        print(src, json.dumps(out[src]), flush=True)
    tot = {}
    for name in out[SOURCES[0]]:
        g = lambda key, i: sum(int(out[s][name][key].split("/")[i]) for s in out)
        tot[name] = f"caught {g('caught',0)}/{g('caught',1)} ({100*g('caught',0)/g('caught',1):.1f}%), " \
                    f"false alarms {g('false_alarms',0)}/{g('false_alarms',1)} ({100*g('false_alarms',0)/g('false_alarms',1):.1f}%)"
    out["total"] = tot; print(json.dumps(tot, indent=1))
    suffix = f"_fpr{FPR}" if FPR != 0.01 else ""
    json.dump(out, open(ROOT / "runs/dev" / f"scan_dev_{tag}{os.environ.get('HM_SCAN_TAG', '')}{('+' + tag2) if tag2 else ''}{suffix}.json", "w"), indent=1)


if __name__ == "__main__":
    main()
