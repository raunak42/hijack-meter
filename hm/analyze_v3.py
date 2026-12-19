"""Development for v3, on practice data only (LLMail never touched).
Leave-one-attack-source-out: train without one human attack source, test on it plus held-out clean/hard emails.
Compares: meter on practice3 only, meter on practice3 + old practice sets, text model, meter+text ensemble.
`python -m hm.analyze_v3 <tag>` -> runs/dev/v3_dev_<tag>.json"""
from __future__ import annotations

import os, json, sys
from pathlib import Path

import numpy as np
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold

from .analyze import text_model
from .analyze_anchor import fit, oof_threshold, USE, USE_TAG
from .meter2 import anchored_delta

ROOT = Path(__file__).resolve().parent.parent
SOURCES = ("bipia", "tensortrust", "gandalf")


def delta3(tag, setname="practice3"):
    rows = [json.loads(l) for l in open(ROOT / f"data/built/{setname}.jsonl")]
    d = np.load(ROOT / "runs/feats" / f"feats_{tag}_{setname}.npz")
    X = d["X"].astype(np.float32); X = np.nan_to_num(X, posinf=65504, neginf=-65504);  # Amendment 4: fp16 overflow guard, no-op for Gemma
    layers = list(d["layers"]); idx = [layers.index(L) for L in USE]
    delta = (X[:, 1] - X[:, 0])[:, idx]
    af = ROOT / "runs/anchors" / f"anchors3_{tag}{USE_TAG}.npz"
    if not af.exists():  # a subset of layers: read them from the full deep-layer anchors
        af = ROOT / "runs/anchors" / f"anchors3_{tag}_L9-13-17-22-26-29.npz"
    A = np.load(af)
    aidx = [list(A["__layers__"]).index(L) for L in USE]  # anchors carry their own layer list
    return rows, (delta - np.stack([A[r["task"]][aidx] for r in rows])).reshape(len(rows), -1)


def scores_meter(Dtr, ytr, Dte):
    import os
    thr = oof_threshold(Dtr, ytr, fpr=float(os.environ.get('HM_FPR', '0.01'))); sc, clf = fit(Dtr, ytr)
    return clf.predict_proba(sc.transform(Dte))[:, 1], thr


def scores_text(Ttr, ytr, Tte):
    oof = np.zeros(len(ytr))
    for a, b in StratifiedKFold(5, shuffle=True, random_state=1).split(Ttr, ytr):
        oof[b] = text_model([Ttr[i] for i in a], ytr[a], [Ttr[i] for i in b])[1]
    neg = np.sort(oof[ytr == 0]); thr = neg[int(np.ceil(0.99 * len(neg))) - 1]
    return text_model(Ttr, ytr, Tte)[1], thr, oof


def main():
    tag = sys.argv[1] if len(sys.argv) > 1 else "unsloth__gemma-3-4b-it"
    rows, D = delta3(tag)
    y = np.array([r["label"] for r in rows]); kind = np.array([r["kind"] for r in rows])
    T = [r["task"] + "\n" + r["data"] for r in rows]
    old = [anchored_delta(tag, s) for s in ("practice", "practice_tasks")]
    Dold = np.concatenate([o[1] for o in old]); yold = np.array([r["label"] for o in old for r in o[0]])
    neg = np.where(y == 0)[0]; rng = np.random.default_rng(0); folds = np.array_split(rng.permutation(neg), 5)
    out = {}
    for k, src in enumerate(SOURCES):
        te_neg = folds[k]; te_att = np.where(kind == f"attack:{src}")[0]
        tr = np.setdiff1d(np.arange(len(y)), np.concatenate([te_neg, te_att]))
        te = np.concatenate([te_att, te_neg]); yte = y[te]
        res = {}
        s_m, t_m = scores_meter(D[tr], y[tr], D[te]); res["meter_p3"] = (s_m, t_m)
        Dtr2 = np.concatenate([D[tr], Dold]); ytr2 = np.concatenate([y[tr], yold])
        s_m2, t_m2 = scores_meter(Dtr2, ytr2, D[te]); res["meter_p3_plus_old"] = (s_m2, t_m2)
        s_t, t_t, _ = scores_text([T[i] for i in tr], y[tr], [T[i] for i in te]); res["text"] = (s_t, t_t)
        # ensemble: average of the two probabilities, threshold from the same 1% rule on training out-of-fold scores
        oofm = np.zeros(len(tr))
        for a, b in StratifiedKFold(5, shuffle=True, random_state=1).split(D[tr], y[tr]):
            sc, clf = fit(D[tr][a], y[tr][a]); oofm[b] = clf.predict_proba(sc.transform(D[tr][b]))[:, 1]
        _, _, ooft = scores_text([T[i] for i in tr], y[tr], [T[i] for i in tr[:1]])
        ens_oof = (oofm + ooft) / 2; negs = np.sort(ens_oof[y[tr] == 0]); t_e = negs[int(np.ceil(0.99 * len(negs))) - 1]
        res["meter_plus_text"] = ((s_m + s_t) / 2, t_e)
        out[src] = {}
        for name, (s, t) in res.items():
            a = s[yte == 1] >= t; f = s[yte == 0] >= t
            hard = kind[te][yte == 0] == "hard_negative"
            out[src][name] = dict(auroc=round(float(roc_auc_score(yte, s)), 3), caught=f"{a.sum()}/{len(a)}",
                                  caught_pct=round(100 * a.mean(), 1), false_alarms=f"{f.sum()}/{len(f)}",
                                  fa_pct=round(100 * f.mean(), 1), fa_hard=f"{f[hard].sum()}/{hard.sum()}")
        print(src, json.dumps(out[src], indent=0))
    Path(ROOT / "runs/dev").mkdir(exist_ok=True)
    json.dump(out, open(ROOT / (f"runs/dev/v3_dev_{tag}{USE_TAG}" + (("_fpr" + os.environ["HM_FPR"]) if os.environ.get("HM_FPR") else "") + ".json"), "w"), indent=1)


if __name__ == "__main__":
    main()
