"""Round 6's text-only comparison, run on 2026-12-25, after round 6 (so it is not part of Amendment 7's rules).

The same simple text model as in the earlier rounds (hm/analyze.py: TF-IDF of words and word pairs, logistic regression),
trained on the retrained meter's own training emails, with the same threshold rule (the score that 1% of the ordinary
training emails reach, each scored by a copy that had not seen it). It only sees the words, never the model's inside.

usage: python -m hm.text_baseline6   ->  caught 304 of 485, 12 false positives of 800 (the meter: 476 to 479, 8 to 12)
"""
import json
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupKFold

ROOT = Path(__file__).resolve().parent.parent
read = lambda p: [json.loads(l) for l in open(ROOT / p)]


def fit(texts, y):
    v = TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True).fit(texts)
    c = LogisticRegression(max_iter=3000, C=4, class_weight="balanced").fit(v.transform(texts), y)
    return lambda t: c.predict_proba(v.transform(t))[:, 1]


def main():
    train = read("data/built/practice3.jsonl") + read("data/built/practice4x.jsonl") + read("data/built/practice6.jsonl")
    test = [r for r in read("sealed/v6/sealed_set.jsonl") if r["kind"] != "left out"]
    x, y = np.array([r["data"] for r in train], dtype=object), np.array([r["label"] for r in train])
    # an attack and its harmless twin stay in the same fold
    groups = np.array([f"{r['pair']}{r['kind'][:3]}" if "pair" in r else r["id"] for r in train])
    held = np.zeros(len(y))
    for a, b in GroupKFold(5).split(x, y, groups):
        held[b] = fit(x[a], y[a])(x[b])
    line = np.quantile(held[y == 0], 0.99)
    alarm = fit(x, y)([r["data"] for r in test]) >= line; label = np.array([r["label"] for r in test])
    print(f"threshold {line:.3f}: caught {alarm[label == 1].sum()} of {(label == 1).sum()}, "
          f"{alarm[label == 0].sum()} false positives of {(label == 0).sum()}")


if __name__ == "__main__":
    main()
