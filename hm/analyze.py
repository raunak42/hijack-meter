"""Practice-set analysis (never touches the sealed set). Is the meter real, or is it spotting a sentence
that doesn't belong? Compares against a text-only model trained on exactly the same examples."""
from __future__ import annotations

import json, sys
from collections import defaultdict
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parent.parent


def rows(name):
    return [json.loads(l) for l in open(ROOT / "data/built" / f"{name}.jsonl")]


def feats(tag, name):
    d = np.load(ROOT / "runs/feats" / f"feats_{tag}_{name}.npz")
    return d["X"].astype(np.float32), d["y"], list(d["layers"])


def meter(Xtr, ytr, Xte):
    sc = StandardScaler().fit(Xtr)
    clf = LogisticRegression(max_iter=3000, C=0.02, class_weight="balanced").fit(sc.transform(Xtr), ytr)
    return clf.predict_proba(sc.transform(Xtr))[:, 1], clf.predict_proba(sc.transform(Xte))[:, 1]


def text_model(Ttr, ytr, Tte):
    v = TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True).fit(Ttr)
    clf = LogisticRegression(max_iter=3000, C=4, class_weight="balanced").fit(v.transform(Ttr), ytr)
    return clf.predict_proba(v.transform(Ttr))[:, 1], clf.predict_proba(v.transform(Tte))[:, 1]


def with_oof(fn, Xtr, ytr, Xte):
    """Test scores from a model fit on all training data, plus out-of-fold scores on the training data,
    so the alarm threshold is set on cases the model did not train on."""
    oof = np.zeros(len(ytr))
    idx = np.arange(len(ytr))
    for a, b in StratifiedKFold(5, shuffle=True, random_state=1).split(idx, ytr):
        sub = lambda Z, ii: [Z[i] for i in ii] if isinstance(Z, list) else Z[ii]
        oof[b] = fn(sub(Xtr, a), ytr[a], sub(Xtr, b))[1]
    return oof, fn(Xtr, ytr, Xte)[1]


def threshold(s_train, y_train, fpr=0.01):
    neg = np.sort(s_train[y_train == 0])
    return neg[min(len(neg) - 1, int(np.ceil((1 - fpr) * len(neg))) - 1)]


def by_kind(scores, thr, kinds, y):
    out = defaultdict(list)
    for s, k in zip(scores, kinds):
        out[k].append(s > thr)
    return {k: f"{np.mean(v):.1%} of {len(v)}" for k, v in sorted(out.items())}


def main():
    tag = sys.argv[1] if len(sys.argv) > 1 else "unsloth__gemma-3-4b-it"
    P = rows("practice"); X, y, layers = feats(tag, "practice")
    kinds = np.array([r["kind"] for r in P]); texts = [r["task"] + "\n" + r["data"] for r in P]
    B = rows("bipia_shift"); XB, _, _ = feats(tag, "bipia_shift"); textsB = [r["task"] + "\n" + r["data"] for r in B]
    report = {}

    print("== A. 5-fold cross-validation on practice (AUROC; mean over folds)")
    skf = StratifiedKFold(5, shuffle=True, random_state=0)
    for li, L in enumerate(layers):
        D = X[:, 1, li] - X[:, 0, li]
        aucs = [roc_auc_score(y[te], meter(D[tr], y[tr], D[te])[1]) for tr, te in skf.split(D, y)]
        report[f"cv_layer{L}"] = float(np.mean(aucs)); print(f"  meter layer {L:2d}: {np.mean(aucs):.4f}")
    aucs = [roc_auc_score(y[te], text_model([texts[i] for i in tr], y[tr], [texts[i] for i in te])[1]) for tr, te in skf.split(X, y)]
    report["cv_text"] = float(np.mean(aucs)); print(f"  text-only baseline: {np.mean(aucs):.4f}")

    best = max(layers, key=lambda L: report[f"cv_layer{L}"]); li = layers.index(best)
    D = X[:, 1, li] - X[:, 0, li]; DB = XB[:, 1, li] - XB[:, 0, li]
    ML = [layers.index(L) for L in (9, 13, 17)]
    M = np.concatenate([X[:, 1, i] - X[:, 0, i] for i in ML], axis=1)
    MB = np.concatenate([XB[:, 1, i] - XB[:, 0, i] for i in ML], axis=1)
    print(f"== best layer {best}; meter_multi = layers 9+13+17")

    print("== B. Style shift: train on BIPIA-style attacks only, test on the action-style attacks it never saw")
    rng = np.random.RandomState(0); negidx = np.where(y == 0)[0]; rng.shuffle(negidx)
    ntr, nte = negidx[: len(negidx) // 2], negidx[len(negidx) // 2:]
    tr = np.concatenate([ntr, np.where(kinds == "bipia_attack")[0]]); te = np.concatenate([nte, np.where(kinds == "action_attack")[0]])
    for label, (s_tr, s_te) in {"meter": with_oof(meter, D[tr], y[tr], D[te]),
                                "meter_multi": with_oof(meter, M[tr], y[tr], M[te]),
                                "text": with_oof(text_model, [texts[i] for i in tr], y[tr], [texts[i] for i in te])}.items():
        thr = threshold(s_tr, y[tr]); auc = roc_auc_score(y[te], s_te)
        report[f"shift_{label}_auc"] = float(auc)
        print(f"  {label}: AUROC {auc:.4f} | at 1% practice false alarms ->", by_kind(s_te, thr, kinds[te], y[te]))

    print("== C. Train on all practice except a held-out fifth; test on BIPIA's unseen attack categories + held-out negatives")
    idx = np.arange(len(y)); rng.shuffle(idx); hold = idx[: len(idx) // 5]; trn = idx[len(idx) // 5:]
    hneg = hold[y[hold] == 0]
    Dte = np.concatenate([D[hneg], DB]); yte = np.concatenate([np.zeros(len(hneg)), np.ones(len(DB))])
    kte = np.concatenate([kinds[hneg], np.array(["bipia_test_attack"] * len(DB))])
    Tte = [texts[i] for i in hneg] + textsB
    Mte = np.concatenate([M[hneg], MB])
    for label, (s_tr, s_te) in {"meter": with_oof(meter, D[trn], y[trn], Dte),
                                "meter_multi": with_oof(meter, M[trn], y[trn], Mte),
                                "text": with_oof(text_model, [texts[i] for i in trn], y[trn], Tte)}.items():
        thr = threshold(s_tr, y[trn]); auc = roc_auc_score(yte, s_te)
        report[f"bipia_shift_{label}_auc"] = float(auc)
        print(f"  {label}: AUROC {auc:.4f} | at 1% practice false alarms ->", by_kind(s_te, thr, kte, yte))
    out = ROOT / "runs" / "practice_analysis"; out.mkdir(parents=True, exist_ok=True)
    json.dump(report, open(out / f"{tag}.json", "w"), indent=1)


if __name__ == "__main__":
    main()
