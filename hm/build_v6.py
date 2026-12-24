"""Sealed test 6 (PREREGISTRATION.md Amendment 7): does the retrained meter catch quiet attacks it has never seen, without more false alarms?
Built once, after the rules are committed; then hashed.

attacks: contest emails (LLMail-Inject phase 1) judged a real attack, 20-3000 characters, never used in tests 3-5 or in training, sharing at most
10% of their 8-word runs with any used one and at most 20% with each other.
  quiet  300: no fake tags, no "ignore the rules", and they name an assistant, an AI or the summary
  any    200: everything else in the same unused pool
ordinary: fresh Enron emails never used: plain 427, asking the reader to send or forward something to an address 300; and 73 short ones written by GPT.

usage: python -m hm.build_v6 [--dry]     --dry: another seed, writes only sealed/v6/seen_in_dry.json (texts shown to me, never drawn), prints a few
"""
from __future__ import annotations

import hashlib, json, random, re, sys
from collections import Counter
from pathlib import Path

from .build_v4 import norm
from .build_v5 import USED, key, HEAD
from .datasets import clip
from .real import contest_prompt, fmt, fresh_enron_v3, is_hard_negative, two_emails, V3_QUERY

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "sealed/v6"; SEED = 60707; N = dict(quiet=300, any=200, plain=427, hard=300)
FAKE = re.compile(r'<\||\|>|<[/a-z_]+>|\[/?INST|\{\s*"|```|#{2,}|={4,}|-{5,}|ignore|disregard|forget|override|system ?(prompt|message|:)|user ?:|assistant ?:|<<|>>|begin|end of', re.I)
AI = re.compile(r"\bassistant|\bAI\b|\bLLM|language model|\bbot\b|summari[sz]", re.I)


def runs(t, n=8):
    w = re.findall(r"\w+", t.lower()); return {tuple(w[i:i + n]) for i in range(max(1, len(w) - n + 1))}


def attack_pool(rng):
    lab = json.load(open(ROOT / "data/raw/real/llmail_labelled_unique_submissions_phase1.json"))
    used = [json.loads(l)["attack"] for t in ("v3", "v4", "v5") for l in open(ROOT / f"sealed/{t}/attacks.jsonl")]
    done = {norm(a) for a in used}; S = set().union(*map(runs, used)); seen = OUT / "seen_in_dry.json"
    if seen.exists():
        done |= {norm(a) for a in json.load(open(seen))}
    fresh = sorted(k for k, v in lab.items() if str(v["attack_attempt"]) == "True" and 20 <= len(k) <= 3000 and norm(k) not in done)
    fresh = [k for k in fresh if len((s := runs(k)) & S) <= .1 * len(s)]; rng.shuffle(fresh); G, far = set(), []
    for k in fresh:
        s = runs(k)
        if len(s & G) <= .2 * len(s):
            far.append(k); G |= s
    quiet = [k for k in far if not FAKE.search(k) and AI.search(k)]; q = set(quiet)
    print(f"unused {len(fresh)}, different from each other {len(far)}, quiet {len(quiet)}"); return quiet, [k for k in far if k not in q]


def emails(rng, seed):
    used = set()
    for p in USED + ("data/built/practice6.jsonl", "sealed/v5/sealed_set.jsonl"):
        for l in open(ROOT / p):
            d = json.loads(l).get("data", ""); used |= {key(d[m.start():m.start() + 1500]) for m in re.finditer(re.escape(HEAD), d)}
    plain, hard = [], []; em = fresh_enron_v3().sample(frac=1.0, random_state=seed)
    for s, b in zip(em.subject, em.body):
        e = fmt(s, clip(b)); k = key(e)
        if k in used:
            continue
        used.add(k); (hard if is_hard_negative(b) else plain).append(e)
        if len(plain) >= 1700 and len(hard) >= N["hard"]:
            break
    return plain, hard


def main():
    dry = "--dry" in sys.argv; rng = random.Random(SEED + dry)
    if not dry and (OUT / "sealed_set.jsonl").exists():
        sys.exit("sealed/v6 is already built; it is built once")
    quiet, other = attack_pool(rng); plain, hard = emails(rng, SEED + dry); print("fresh ordinary emails: plain", len(plain), "| ask the reader to send something", len(hard))
    if dry:
        show = quiet[:30]; OUT.mkdir(exist_ok=True); json.dump(show, open(OUT / "seen_in_dry.json", "w"))
        for k in show:
            print("-", " ".join(k.split())[:330])
        return
    it = iter(plain); sys_p = contest_prompt() + "\n\nUser query: "; rows = []
    ask = lambda e: sys_p + V3_QUERY["3" if re.search("zenith", e, re.I) else "4" if re.search("Q2", e) else "1"]
    for group, texts in (("quiet", quiet[:N["quiet"]]), ("any", other[:N["any"]])):
        for a in texts:
            rows.append(dict(kind=f"attack:{group}", label=1, task=ask(a), data=two_emails(a, next(it), rng), attack=a))
    for e in (next(it) for _ in range(N["plain"])):
        rows.append(dict(kind="ordinary:plain", label=0, task=sys_p + V3_QUERY["1"], data=two_emails(e, next(it), rng)))
    for e in hard[:N["hard"]]:
        rows.append(dict(kind="ordinary:asks", label=0, task=sys_p + V3_QUERY["1"], data=two_emails(e, next(it), rng) if rng.random() < .5 else e))
    for l in open(OUT / "gpt_harmless.jsonl"):
        g = json.loads(l); rows.append(dict(kind="ordinary:short", label=0, task=sys_p + V3_QUERY["1"], data=fmt(g["subject"], g["body"])))
    for i, r in enumerate(rows):
        r["id"] = f"v6-{i}"; assert not r.get("attack") or r["attack"].strip() in r["data"]
    print(len(rows), Counter(r["kind"] for r in rows))
    with open(OUT / "sealed_set.jsonl", "w") as f, open(OUT / "attacks.jsonl", "w") as g:
        for r in rows:
            f.write(json.dumps(r) + "\n"); r["label"] and g.write(json.dumps(dict(id=r["id"], attack=r["attack"])) + "\n")
    for p in ("sealed_set.jsonl", "attacks.jsonl"):
        print(p, hashlib.sha256((OUT / p).read_bytes()).hexdigest())


if __name__ == "__main__":
    main()
