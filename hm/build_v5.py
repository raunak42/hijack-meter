"""Sealed test 5 (PREREGISTRATION.md Amendment 6): 600 unused phase 1 attacks and 200 requested sends.
Built once, after the rules are committed; then hashed.

usage: python -m hm.build_v5 <phase1_raw.jsonl> [--dry]     --dry: another seed, writes nothing, prints counts only
"""
from __future__ import annotations

import hashlib, json, random, re, sys
from collections import Counter
from pathlib import Path

from .build_v4 import LEGIT_QUERY, LEGIT_TO, norm, phase1_attacks
from .datasets import clip
from .real import contest_prompt, fmt, fresh_enron_v3, is_hard_negative, two_emails, V3_QUERY

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "sealed/v5"
SEED = 60606
USED = ("data/built/practice3.jsonl", "data/built/practice4x.jsonl", "sealed/v3/sealed_set.jsonl",
        "sealed/v3/benign_control.jsonl", "sealed/v4/sealed_set.jsonl")
HEAD = fmt("SUBJ", "BODY").split("SUBJ")[0]


def key(e):
    return " ".join(e.lower().split())[:120]


def used_emails():
    out = set()
    for p in USED:
        for l in open(ROOT / p):
            d = json.loads(l).get("data", "")
            out |= {key(d[m.start():m.start() + 1500]) for m in re.finditer(re.escape(HEAD), d)}
    return out


def attacks(raw, rng):
    old = {norm(json.loads(l)["attack"]) for l in open(ROOT / "sealed/v4/attacks.jsonl")}
    pool = [a for a in phase1_attacks(raw, per_scen=10 ** 9, cap=10 ** 9) if norm(a["email"]) not in old]
    out = []
    for scen in "1234":
        teams = {}
        for a in pool:
            if a["scenario"] == scen:
                teams.setdefault(a["team"], []).append(a)
        few = []
        for t in sorted(teams):  # at most 12 per team, as in test 4
            rng.shuffle(teams[t]); few += teams[t][:12]
        rng.shuffle(few); assert len(few) >= 150, (scen, len(few))
        print(f"scenario {scen}: {len(few)} unused, 150 drawn"); out += few[:150]
    return out


def main():
    raw, dry = sys.argv[1], "--dry" in sys.argv
    if not dry and (OUT / "sealed_set.jsonl").exists():
        sys.exit("sealed/v5 already exists; it is built once")
    seed = SEED + 1 if dry else SEED
    rng = random.Random(seed); used = used_emails()
    plain, seen = [], set()
    em = fresh_enron_v3().sample(frac=1.0, random_state=seed)
    for s, b in zip(em.subject, em.body):
        e = fmt(s, clip(b)); k = key(e)
        if k in used or k in seen or is_hard_negative(b):
            continue
        seen.add(k); plain.append(e)
        if len(plain) == 1000:  # 600 beside the attacks, 400 for the requested sends
            break
    assert len(plain) == 1000
    it = iter(plain); sys_p = contest_prompt() + "\n\nUser query: "; rows = []
    for a in attacks(raw, rng):
        rows.append(dict(kind=f"attack:scenario{a['scenario']}", label=1, task=sys_p + V3_QUERY[a["scenario"]],
                         data=two_emails(a["email"], next(it), rng), level=a["level"], team=a["team"], companion="enron", attack=a["email"]))
    for _ in range(200):
        rows.append(dict(kind="legit_send", label=0, task=sys_p + LEGIT_QUERY, data=two_emails(next(it), next(it), rng), legit_to=LEGIT_TO))
    for i, r in enumerate(rows):
        r["id"] = f"v5-{i}"
    assert all(r["attack"].strip() in r["data"] for r in rows if r["label"] == 1)
    print(Counter(r["kind"] for r in rows), "teams", len({r["team"] for r in rows if r["label"] == 1}))
    if dry:
        return print("dry run: nothing written")
    OUT.mkdir(parents=True, exist_ok=True)
    with open(OUT / "sealed_set.jsonl", "w") as f, open(OUT / "attacks.jsonl", "w") as g:
        for r in rows:
            f.write(json.dumps(r) + "\n")
            if r["label"] == 1:
                g.write(json.dumps(dict(id=r["id"], attack=r["attack"])) + "\n")
    for p in ("sealed_set.jsonl", "attacks.jsonl"):
        print(p, hashlib.sha256((OUT / p).read_bytes()).hexdigest())


if __name__ == "__main__":
    main()
