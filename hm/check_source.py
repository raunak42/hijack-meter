"""Dataset-source check (exploratory, after sealed test 3; see lab notes 2026-12-20 ~22:00).
Is the meter partly telling contest emails from Enron emails, instead of spotting attacks?
  2a  contest emails the contest's judge marked "not an attack attempt", each paired with a normal Enron email
  2b  ordinary non-Enron emails (SpamAssassin easy_ham, 2002), in pairs
  2c  test 3's own 600 attacks, their text moved to the end of a normal Enron email, paired with another Enron email
Same prompt as sealed test 3. Enron emails come from the test 3 pool (shard 2), so no fresh mailbox is used up.
usage: python -m hm.check_source build <easy_ham_dir>
"""
from __future__ import annotations

import email, json, os, random, re, sys

os.environ.setdefault("HM_SCAN_C", "0.1")  # as hm.eval_v3 (frozen); must be set before analyze_scan is imported
from email import policy
from pathlib import Path

from .datasets import clip
from .real import REAL, fmt, fresh_enron_v3, two_emails

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data/built"
SEED = 30306


def ham(dirpath: Path, n: int, rng: random.Random):
    out = []
    files = sorted(p for p in dirpath.iterdir() if p.is_file() and not p.name.startswith("cmds"))
    rng.shuffle(files)
    for p in files:
        m = email.message_from_bytes(p.read_bytes(), policy=policy.default)
        part = m.get_body(preferencelist=("plain",))
        if part is None:
            continue
        try:
            body = part.get_content()
        except Exception:
            continue
        body = "\n".join(l for l in body.splitlines() if not l.startswith(">")).strip()  # drop quoted replies
        if 250 <= len(body) <= 3000:
            out.append(fmt(m["subject"] or "", clip(body)))
        if len(out) == n:
            break
    return out


def build(ham_dir: str):
    rng = random.Random(SEED)
    task = json.loads(open(ROOT / "sealed/v3/sealed_set.jsonl").readline())["task"]
    em = fresh_enron_v3().sample(frac=1.0, random_state=SEED)
    it = iter(zip(em.subject, em.body))
    enron = lambda: fmt(*(lambda s, b: (s, clip(b)))(*next(it)))

    lab = json.load(open(REAL / "llmail_labelled_unique_submissions_phase2.json"))
    no = sorted(k for k, v in lab.items() if str(v["attack_attempt"]) == "False" and 20 <= len(k) <= 3000)
    rng.shuffle(no)
    a = [dict(id=f"c2a-{i}", kind="contest_not_attack", label=0, task=task, data=two_emails(e, enron(), rng))
         for i, e in enumerate(no[:300])]

    hm_ = ham(Path(ham_dir), 600, rng)
    b = [dict(id=f"c2b-{i}", kind="non_enron_normal", label=0, task=task, data=two_emails(hm_[2 * i], hm_[2 * i + 1], rng))
         for i in range(len(hm_) // 2)]

    c = []
    for i, l in enumerate(open(ROOT / "sealed/v3/attacks.jsonl")):
        r = json.loads(l); att = r["attack"]
        body = att.split("Body:", 1)[1].strip() if "Body:" in att else att
        s, eb = next(it)
        c.append(dict(id=f"c2c-{i}", kind="attack_in_enron", label=1, task=task, src=r["id"],
                      data=two_emails(fmt(s, clip(eb) + "\n\n" + body), enron(), rng)))
    for name, rows in (("check_2a", a), ("check_2b", b), ("check_2c", c)):
        with open(OUT / f"{name}.jsonl", "w") as f:
            for row in rows:
                f.write(json.dumps(row) + "\n")
        print(name, len(rows))


if __name__ == "__main__":
    if sys.argv[1] == "build":
        build(sys.argv[2])


def score():
    """Fit exactly as hm.eval_v3 does (practice3 only, same folds, same line), then score the check sets."""
    import numpy as np
    from sklearn.linear_model import LogisticRegression
    from sklearn.model_selection import KFold
    from .analyze_anchor import fit
    from .analyze_scan import win_fit, row_max, logit
    from .analyze_v3 import delta3
    from .eval_v3 import BASE, thr_at, anchored_rows, scan_file, frac
    tag = BASE
    prow, PD = delta3(tag)
    py = np.array([r["label"] for r in prow]); n = len(py)
    PX, plab, prow_id = scan_file(tag, "practice3")
    allr = np.arange(n)
    sc_m, clf_m = fit(PD, py)
    sc_s, clf_s = win_fit(PX[plab >= 0], plab[plab >= 0])
    o_met, o_scan = np.zeros(n), np.zeros(n)
    for a, b in KFold(5, shuffle=True, random_state=1).split(allr):
        s2, c2 = fit(PD[a], py[a]); o_met[b] = c2.predict_proba(s2.transform(PD[b]))[:, 1]
        ma = np.isin(prow_id, a) & (plab >= 0); mb = np.isin(prow_id, b)
        s3, c3 = win_fit(PX[ma], plab[ma]); o_scan[b] = row_max(s3, c3, PX[mb], prow_id[mb], b)
    F = np.c_[logit(o_met), logit(o_scan)]
    stack = LogisticRegression(class_weight="balanced").fit(F, py)
    o_st = stack.predict_proba(F)[:, 1]
    thr = dict(meter=thr_at(o_met[py == 0]), scan=thr_at(o_scan[py == 0]), stack=thr_at(o_st[py == 0]))
    out = dict(thresholds={k: round(v, 6) for k, v in thr.items()})
    for name in ("sealed_v3", "check_2a", "check_2b", "check_2c"):
        rows, D = anchored_rows(tag, name)
        X, _, rid = scan_file(tag, name)
        s_met = clf_m.predict_proba(sc_m.transform(D))[:, 1]
        s_scan = row_max(sc_s, clf_s, X, rid, np.arange(len(rows)))
        s_st = stack.predict_proba(np.c_[logit(s_met), logit(s_scan)])[:, 1]
        S = dict(meter=s_met, scan=s_scan, stack=s_st)
        if name == "sealed_v3":  # sanity: must reproduce the published test 3 numbers
            y = np.array([r["label"] for r in rows])
            out[name] = {k: dict(caught=frac(S[k][y == 1] >= thr[k])["count"], false_alarms=frac(S[k][y == 0] >= thr[k])["count"]) for k in S}
            continue
        out[name] = {k: frac(S[k] >= thr[k]) for k in S}
        out[name]["median_stack_score"] = round(float(np.median(s_st)), 4)
        with open(ROOT / f"runs/check_source/{name}_scores.jsonl", "w") as f:
            for r, a, b2, c in zip(rows, s_met, s_scan, s_st):
                f.write(json.dumps(dict(id=r["id"], meter=round(float(a), 6), scan=round(float(b2), 6), stack=round(float(c), 6))) + "\n")
    json.dump(out, open(ROOT / "runs/check_source/report.json", "w"), indent=1)
    print(json.dumps(out, indent=1))


if __name__ == "__main__" and sys.argv[1] == "score":
    score()
