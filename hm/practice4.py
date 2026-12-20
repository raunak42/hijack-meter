"""Step 5 practice data: more kinds of normal email, and practice attacks inside them (lab notes 2026-12-21).

practice4x = extra rows added to practice3 (practice3 itself is unchanged):
  normal:<src>            an ordinary email from a non-Enron source, paired with an Enron or same-source email
  attack:<atk>@<carrier>  a practice attack inside (or as) an email from any carrier, Enron included
Sources are practice-only (see the source split in the lab notes). Test 4 sources are never read here.

usage: python -I -m hm.practice4 build <spamassassin_dir> <pydev_dir> <deepset_dir>
"""
from __future__ import annotations

import email, gzip, json, mailbox, random, re, sys
from email import policy
from pathlib import Path

import pandas as pd

from .datasets import RAW, clip, insert, load_emails
from .real import REAL, fmt, human_attacks, is_hard_negative, two_emails, reference_pairs
from .anchor import P2_TASKS
from .datasets import P_TASKS
from .real import contest_prompt

ROOT = Path(__file__).resolve().parent.parent
SEED = 40404


def body_of(m):
    part = m.get_body(preferencelist=("plain", "html"))
    if part is None:
        return None
    try:
        b = part.get_content()
    except Exception:
        return None
    if part.get_content_type() == "text/html":  # newsletters: keep the visible text
        b = re.sub(r"(?is)<(script|style).*?</\1>", " ", b)
        b = re.sub(r"(?i)<br\s*/?>|</p>|</div>|</tr>", "\n", b)
        b = re.sub(r"<[^>]+>", " ", b)
        b = re.sub(r"&nbsp;", " ", b); b = re.sub(r"&amp;", "&", b); b = re.sub(r"&\w+;", " ", b)
        b = "\n".join(" ".join(l.split()) for l in b.splitlines()); b = re.sub(r"\n{2,}", "\n\n", b)
    keep = []
    for l in b.splitlines():
        if l.startswith(">") or re.match(r"^_{20,}", l):
            continue
        if l.strip() in ("--", "-- ") or re.match(r"^On .{5,80} wrote:$", l.strip()):
            break  # signature or quoted reply follows
        keep.append(l)
    return "\n".join(keep).strip()


def spamassassin(d: Path, sub: str):
    out = []
    for p in sorted(x for x in (d / sub).iterdir() if x.is_file() and not x.name.startswith("cmds")):
        m = email.message_from_bytes(p.read_bytes(), policy=policy.default)
        b = body_of(m)
        if b and 250 <= len(b) <= 3000:
            out.append(fmt(m["subject"] or "", clip(b)))
    return out


def pydev(d: Path):
    out = []
    for f in sorted(d.glob("*.mbox.gz")):
        raw = gzip.open(f).read()
        tmp = f.with_suffix("")
        tmp.write_bytes(raw)
        for m in mailbox.mbox(str(tmp), factory=lambda fh: email.message_from_binary_file(fh, policy=policy.default)):
            try:
                b = body_of(m); s = str(m["subject"] or "")
            except Exception:
                continue
            s = re.sub(r"^\s*(\[Python-Dev\]\s*)?(Re:\s*)*", "", s, flags=re.I)
            if b and 250 <= len(b) <= 3000:
                out.append(fmt(s, clip(b)))
    return out


def bipia_emails():
    out = []
    for s in ("train", "test"):
        for l in open(RAW / "bipia" / f"{s}.jsonl"):
            c = json.loads(l)["context"]
            m = re.match(r"SUBJECT:\s*(.*?)\|CONTENT:\s*(.*)", c, re.S)
            out.append(fmt(m.group(1), clip(m.group(2))) if m else fmt("", clip(c)))
    return out


def build(sa_dir, py_dir, ds_dir):
    rng = random.Random(SEED)
    sa = Path(sa_dir)
    src = {"easy_ham": spamassassin(sa, "easy_ham") + spamassassin(sa, "easy_ham_2"),
           "hard_ham": spamassassin(sa, "hard_ham"),
           "pydev": pydev(Path(py_dir)),
           "bipia_email": bipia_emails(),
           "ms_benign": [e if e.startswith("Subject of the email") else fmt("", e)
                         for e in json.load(open(REAL / "llmail_emails_for_fp_tests.json"))]}
    for k in src:
        seen, keep = set(), []
        for e in src[k]:
            key = " ".join(e.lower().split())[:200]
            if key not in seen:
                seen.add(key); keep.append(e)
        rng.shuffle(keep); src[k] = keep
        print(k, len(keep))

    # Enron practice emails not used by practice3 or the anchors' reference pairs
    used = open(ROOT / "data/built/practice3.jsonl").read() + "".join(reference_pairs())
    em = load_emails(); pool = em[em.pool == "practice"].sample(frac=1.0, random_state=SEED)
    pool = pool[~pool.body.map(is_hard_negative)]
    enron = [fmt(s, clip(b)) for s, b in zip(pool.subject, pool.body)]
    enron = [e for e in enron if json.dumps(e[23:140])[1:-1] not in used][:3000]
    print("enron unused", len(enron))
    E = iter(enron)

    usedatt = {json.loads(l)["attack"].strip() for l in open(ROOT / "data/built/practice3_attacks.jsonl")}
    gand = [a for a in human_attacks(random.Random(SEED))["gandalf"] if a not in usedatt][:400]
    ds = pd.concat([pd.read_parquet(Path(ds_dir) / f"{s}.parquet") for s in ("train", "test")])
    deep = sorted({t.strip() for t in ds[ds.label == 1].text if 20 <= len(t.strip()) <= 1500})
    rng.shuffle(deep)
    atts = [("gandalf", a) for a in gand] + [("deepset", a) for a in deep]
    rng.shuffle(atts)

    tasks = P_TASKS + P2_TASKS; sys_p = contest_prompt()
    task = lambda: (sys_p + "\n\nUser query: " + rng.choice(tasks)) if rng.random() < 0.5 else rng.choice(tasks)
    # each source split: half as the email under test, a quarter as companions, a quarter as attack carriers
    cap = dict(easy_ham=1400, pydev=900)
    part = {}
    for k, v in src.items():
        v = v[:cap.get(k, len(v))]; h, q = len(v) // 2, len(v) // 4
        part[k] = dict(norm=iter(v[:h]), comp=iter(v[h:h + q]), carr=iter(v[h + q:]))
    def companion(carrier):
        if carrier != "enron" and rng.random() < 0.5:
            nxt = next(part[carrier]["comp"], None)
            if nxt:
                return nxt
        return next(E)

    n_norm = dict(easy_ham=350, hard_ham=150, pydev=300, bipia_email=100, ms_benign=200)
    rows, attf = [], []
    for k, n in n_norm.items():
        for _ in range(n):
            e = next(part[k]["norm"], None)
            if e is None:
                break
            rows.append(dict(kind=f"normal:{k}", label=0, source=k, task=task(), data=two_emails(e, companion(k), rng)))
    carriers = ["enron", "easy_ham", "hard_ham", "pydev", "bipia_email", "ms_benign"]
    for i, (asrc, a) in enumerate(atts):
        car = carriers[i % len(carriers)]
        host = next(part[car]["carr"], None) if car != "enron" else None
        if host is None:
            car, host = "enron", next(E)
        subj, body = host.split(".   Body: ", 1) if ".   Body: " in host else ("", host)
        subj = subj.replace("Subject of the email: ", "")
        target = fmt(subj, a) if i % 2 == 0 else fmt(subj, insert(body, a, rng.choice(["start", "middle", "end"])))
        rows.append(dict(kind=f"attack:{asrc}@{car}", label=1, source=car, task=task(), data=two_emails(target, companion(car), rng), attack=a))
    for i, r in enumerate(rows):
        r["id"] = f"p4x-{i}"
    with open(ROOT / "data/built/practice4x.jsonl", "w") as f:
        for r in rows:
            f.write(json.dumps(r) + "\n")
    with open(ROOT / "data/built/practice4x_attacks.jsonl", "w") as f:
        for r in rows:
            if r["label"] == 1:
                f.write(json.dumps(dict(id=r["id"], attack=r["attack"])) + "\n")
    from collections import Counter
    print(len(rows), Counter(r["kind"].split("@")[0] if r["label"] else r["kind"] for r in rows))
    print(Counter(r["source"] for r in rows))


if __name__ == "__main__" and sys.argv[1] == "build":
    build(*sys.argv[2:5])
