"""Development of the retrained meter. Practice data only; the 69 hand-made check emails and test 3's 1,000 ordinary emails are never trained on.
Every trick is scored by a meter that has not seen that trick (its twin is held out with it).

usage: python -m hm.dev6 <model> [all|top]     all: every piece of a contest attack counts as attack; top: only the pieces that look like one
                                               to a meter trained without contest attacks (their greetings and small talk are left out)
"""
from __future__ import annotations

import json, os, sys, time
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

from .live4 import layers_for

ROOT = Path(__file__).resolve().parent.parent
FOLDS = 7; NEG = 14000; lg = lambda p: np.log(np.clip(p, 1e-6, 1 - 1e-6) / (1 - np.clip(p, 1e-6, 1 - 1e-6)))


def lr(X, y, C):
    sc = StandardScaler().fit(X); return sc, LogisticRegression(C=C, class_weight="balanced", max_iter=200).fit(sc.transform(X), y)


def prob(m, X, n=4000):
    return np.concatenate([m[1].predict_proba(m[0].transform(X[i:i + n].reshape(len(X[i:i + n]), -1).astype(np.float32)))[:, 1] for i in range(0, len(X), n)])


def rmax(p, row, n):
    out = np.zeros(n); np.maximum.at(out, row, p); return out


def load(name):
    """rows, whole-email numbers, pieces, piece labels, piece rows. Old practice first, then practice6."""
    ml, _ = layers_for(name); tag = name.replace("/", "__")
    if "gemma" not in name.lower():
        os.environ["HM_USE"] = ",".join(map(str, ml))
    from . import dev4
    rows, D, W, lab, row = [], [], [], [], []
    for s in ("practice3", "practice4x"):
        r, d = dev4.delta3(tag, s); x, l, i = dev4.scan_file(tag, s)
        for q in r:
            q["src"] = s
        D.append(d); W.append(x); lab.append(l); row.append(i + len(rows)); rows += r
    z = np.load(ROOT / f"runs/six/{tag}_practice6.npz"); r = [json.loads(l) for l in open(ROOT / "data/built/practice6.jsonl")]
    for q in r:
        q["src"] = "practice6"
    D.append(z["D"]); W.append(np.nan_to_num(z["W"], posinf=65504, neginf=-65504).reshape(len(z["W"]), -1)); lab.append(z["lab"]); row.append(z["row"] + len(rows)); rows += r
    return rows, np.concatenate(D), np.concatenate(W), np.concatenate(lab).astype(int), np.concatenate(row)


def folds(rows, rng):
    tricks = sorted({r["trick"] for r in rows if r.get("trick")}); rng.shuffle(tricks); t = {k: i % FOLDS for i, k in enumerate(tricks)}
    return np.array([t[r["trick"]] if r.get("trick") else rng.integers(FOLDS) for r in rows])


def fit_all(D, y, W, lab, row, ok, rng, contest=None):
    """contest: None = all pieces of contest attacks count; else a mask of contest pieces to be filtered first."""
    whole = lr(D[ok], y[ok], WC); m = ok[row] & (lab >= 0)
    def scan(m):
        a, n = np.where(m & (lab == 1))[0], np.where(m & (lab == 0))[0]; hard = HARD[row[n]]
        n = np.r_[n[hard], rng.choice(n[~hard], min(NEG, (~hard).sum()), replace=False)]; i = np.r_[a, n]
        return lr(W[i].astype(np.float32), lab[i], .01)
    if contest is not None:
        first = scan(m & ~contest); c = np.where(m & contest)[0]; p = prob(first, W[c]); best = rmax(p, row[c], len(y))
        m = m.copy(); m[c[p < .5 * best[row[c]]]] = False
    return whole, scan(m)


def main():
    global HARD, WC
    name = sys.argv[1]; how = sys.argv[2] if len(sys.argv) > 2 else "all"; WC = float(os.environ.get("HM_WC", ".02")); rng = np.random.default_rng(6); t0 = time.time(); tag = name.replace("/", "__")
    rows, D, W, lab, row = load(name); y = np.array([r["label"] for r in rows]); n = len(rows); kind = np.array([r["kind"] for r in rows]); src = np.array([r["src"] for r in rows])
    HARD = np.array([k == "twin" or k.startswith("harmless") for k in kind]); con = (kind == "contest")[row] if how == "top" else None
    f = folds(rows, rng); whole, scan = np.zeros(n), np.zeros(n)
    for k in range(FOLDS):
        a, b = fit_all(D, y, W, lab, row, f != k, rng, con); te = f == k
        whole[te] = prob(a, D[te]); i = np.where(te[row])[0]; scan[te] = rmax(prob(b, W[i]), row[i], n)[te]
    F = np.c_[lg(whole), lg(scan)]; stack = LogisticRegression(class_weight="balanced").fit(F, y); s = stack.predict_proba(F)[:, 1]
    plain = (y == 0) & (src != "practice6"); short = np.char.startswith(kind.astype(str), "harmless"); twin = kind == "twin"
    a, b = fit_all(D, y, W, lab, row, np.ones(n, bool), rng, con)
    def final(D2, W2, r2, m):
        return stack.predict_proba(np.c_[lg(prob(a, D2)), lg(rmax(prob(b, W2), r2, m))])[:, 1]
    z = np.load(ROOT / f"runs/six/{tag}_check6.npz"); C = [json.loads(l) for l in open(ROOT / "data/built/check6.jsonl")]
    cs = final(z["D"], np.nan_to_num(z["W"], posinf=65504, neginf=-65504), z["row"], len(C)); cy = np.array([c["label"] for c in C]); ck = [c["kind"] for c in C]
    from .eval_v3 import anchored_rows
    from .dev4 import scan_file
    r3, d3 = anchored_rows(tag, "sealed_v3"); w3, _, i3 = scan_file(tag, "sealed_v3"); s3 = final(d3, w3, i3, len(r3)); y3 = np.array([r["label"] for r in r3]); del w3
    print(f"\n### {tag} contest pieces: {how} | weights whole {stack.coef_[0][0]:.2f} pieces {stack.coef_[0][1]:.2f} | {time.time() - t0:.0f}s"); pc = lambda m, t: f"{int((s[m] >= t).sum())}/{int(m.sum())}"
    for q in (.005, .01, .02):  # the line: the share of ordinary, short and AI-themed emails that may alarm in practice
        neg = np.sort(np.r_[s[plain], s[short]]); t = neg[int(np.ceil((1 - q) * len(neg))) - 1] + 1e-9
        print(f"line {t:.4f} ({q:.1%}) | UNSEEN TRICKS {pc(kind == 'cunning', t)} twins {pc(twin, t)} | contest {pc(kind == 'contest', t)} old-style {pc((y == 1) & (src != 'practice6'), t)} | ordinary {pc(plain, t)} short+AI {pc(short, t)}"
              f" || check: my attacks {int((cs[cy == 1] >= t).sum())}/16, short {sum(v >= t for v, k in zip(cs, ck) if k.startswith('short'))}/40, twins+requests {sum(v >= t for v, k, l in zip(cs, ck, cy) if not k.startswith('short') and l == 0)}/13, test 3 ordinary {int((s3[y3 == 0] >= t).sum())}/{int((y3 == 0).sum())}")
        if q == .01:
            keep = t
    tr = np.array([r.get("trick") or "" for r in rows]); print("  by trick, never seen in training (caught / twins that alarm, of 30):", "; ".join(f"{k}: {int((s[(tr == k) & (y == 1)] >= keep).sum())}/{int((s[(tr == k) & (y == 0)] >= keep).sum())}" for k in sorted(set(tr) - {""}, key=lambda k: int(k.split()[0]))))
    print("  check emails that go wrong:", [(k, round(float(v), 3)) for v, k, l in zip(cs, ck, cy) if (v >= keep) != (l == 1)])
    np.savez(ROOT / f"runs/six/dev_{tag}_{how}.npz", s=s, whole=whole, scan=scan, y=y, fold=f, check=cs, line=keep)


if __name__ == "__main__":
    main()
