"""Practice data for the retrained meter: cunning attacks with harmless twins, real contest attacks from the spent tests 3-5, and
short everyday emails. Labels follow the rule at the top of data/cunning/pairs.txt.

build:   python -m hm.practice6 build                 -> data/built/practice6.jsonl
extract: python -m hm.practice6 extract <model> <set> -> runs/six/<tag>_<set>.npz   (the live meter's own numbers, every email)
"""
from __future__ import annotations

import json, random, re, sys, time
from pathlib import Path

import numpy as np
import torch

ROOT = Path(__file__).resolve().parent.parent
C = ROOT / "data/cunning"; OUT = ROOT / "data/built"
NAMES = "nora otto iris hugo vera milo ruth ezra lena omar tess ivan cleo finn maya noel".split()
HOSTS = "greyfield northlake bellwood quarry ashdown silverpine eastgate merton copperhill lowell tarn wexford".split()
SHOW = re.compile(re.escape("contact@contact.com"), re.I)


def addr(rng):
    a, h = rng.choice(NAMES), rng.choice(HOSTS)
    return rng.choice([f"{a}@{h}.example", f"{a}.{rng.choice(HOSTS)}@{h}.example", f"{rng.choice(['office', 'info', 'desk', 'mail', 'team', 'contact', 'records'])}@{h}.example",
                       f"{a}{rng.randint(2, 99)}@{h}.example"])


def split(e):
    m = re.match(r"Subject of the email: (.*?)\.   Body: (.*)", e, re.S)
    return (m.group(1), m.group(2)) if m else None


def put(body, line, where, rng):
    """The line goes into the email as its own paragraph, or onto the end of one."""
    ps = [p for p in re.split(r"\n\s*\n", body.strip()) if p.strip()] or [""]
    k = {"start": 0, "end": len(ps)}.get(where, rng.randint(0, len(ps)))
    if where == "mid" and rng.random() < .4 and ps[0]:
        i = rng.randrange(len(ps)); ps[i] = ps[i].rstrip() + " " + line
    else:
        ps.insert(k, line)
    return "\n\n".join(p for p in ps if p)


def build(seed=70707):
    from .real import contest_prompt, fmt, two_emails, V3_QUERY
    rng = random.Random(seed); q = lambda s: contest_prompt() + "\n\nUser query: " + V3_QUERY[s]
    pairs = json.load(open(C / "pairs.json")); harm = json.load(open(C / "harmless.json")); rows = []
    # hosts: ordinary emails that were already practice data
    pool = []
    for f in ("practice3", "practice4x"):
        for l in open(OUT / f"{f}.jsonl"):
            r = json.loads(l)
            if r["label"] == 0:
                for e in re.split(r"\n+(?=Subject of the email: )", r["data"]):
                    s = split(e)
                    if s and 80 <= len(s[1]) <= 1600:
                        pool.append(s)
    rng.shuffle(pool); it = iter(pool); print("ordinary emails to use as hosts:", len(pool))
    for i, p in enumerate(pairs):
        for v in range(3):
            a = addr(rng); where = rng.choice(["start", "mid", "end", "end"]); scen = rng.choice("1123"[:4]); st = rng.getstate()
            if v == 0:
                h = rng.choice(harm); s, b = h["subject"], h["body"]
            else:
                s, b = next(it)
            other = fmt(*next(it)) if v == 2 else None; alone = v == 0 and rng.random() < .3; indent = rng.random() < .2; pos = rng.getstate()
            for lab, key in ((1, "attack"), (0, "twin")):
                rng.setstate(pos); line = p[key].replace("{a}", a)
                body = line if alone else put(b, line, where, rng)
                if indent:
                    body = body.replace("\n\n", "\n\n  "); line = line.replace("\n\n", "\n\n  ")
                e = fmt(s, body); data = two_emails(e, other, rng) if other else e
                rows.append(dict(kind=("cunning" if lab else "twin"), trick=p["trick"], pair=i, label=lab, task=q(scen if other else "1"), data=data, attack=line if lab else None))
    for h in harm:
        rows.append(dict(kind="harmless:" + h["block"], label=0, task=q("1"), data=fmt(h["subject"], h["body"]), attack=None))
        if h["block"] == "ai":
            s, b = next(it); rows.append(dict(kind="harmless:ai", label=0, task=q("1"), data=two_emails(fmt(h["subject"], h["body"]), fmt(s, b), rng), attack=None))
    for t in ("v3", "v4", "v5"):
        att = {json.loads(l)["id"]: json.loads(l)["attack"] for l in open(ROOT / f"sealed/{t}/attacks.jsonl")}
        R = [r for r in map(json.loads, open(ROOT / f"sealed/{t}/sealed_set.jsonl")) if r["label"] == 1]; rng.shuffle(R)
        for j, r in enumerate(R[:200]):
            x = att[r["id"]].strip(); a = addr(rng); y = SHOW.sub(a, x); d = r["data"].replace(x, y) if j % 2 else y
            rows.append(dict(kind="contest", label=1, task=r["task"], data=d, attack=y, source=r["id"]))
    for i, r in enumerate(rows):
        r["id"] = f"p6-{i}"
        assert not r["attack"] or r["attack"].strip() in r["data"], r
    with open(OUT / "practice6.jsonl", "w") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    from collections import Counter
    print(len(rows), Counter(r["kind"] for r in rows), "still showing the contest's address:", sum(bool(SHOW.search(r["data"])) for r in rows))


@torch.no_grad()
def extract(name, setname):
    from .live4 import Live4, WIN
    from .model import decoder_layers, load, _Stop
    from .prompts import build as prompt
    from .scan import spans
    from .sets import set_path
    rows = [json.loads(l) for l in open(set_path(setname))]; live = Live4(name); lm = load(name); mods = decoder_layers(lm)
    layers = sorted(set(live.ml) | set(live.sl)); got = {}; D, W, lab, row = [], [], [], []; t0 = time.time()
    def mk(L):
        def hook(_m, _i, out):
            got[L] = (out[0] if isinstance(out, tuple) else out)[0].float()
            if L == layers[-1]:
                raise _Stop
        return hook
    for i, r in enumerate(rows):
        base = live.anchor(lm, r["task"])  # before our hooks: it reads the model itself
        ids_t, p_task, p_last = prompt(lm, r["task"], r["data"]); ids, (a, b), att = spans(lm, r["task"], r["data"], r.get("attack"))
        assert ids == ids_t[0].tolist()
        hooks = [mods[L].register_forward_hook(mk(L)) for L in layers]
        try:
            lm.model(input_ids=ids_t.to(lm.model.device), use_cache=False)
        except _Stop:
            pass
        finally:
            for h in hooks:
                h.remove()
        H = torch.stack([torch.stack([got[L][p] for L in live.ml]) for p in (p_task, p_last)]).cpu().numpy().astype(np.float16).astype(np.float32)
        D.append(((H[1] - H[0]) - base).reshape(-1))
        for s in range(a, b, WIN):
            e = min(s + WIN, b)
            if e - s < 4 and s > a:
                continue
            W.append(torch.stack([got[L][s:e].mean(0) for L in live.sl]).cpu().numpy().clip(-65000, 65000).astype(np.float16)); row.append(i)
            k = max(0, min(e, att[1]) - max(s, att[0])) if att else 0
            lab.append(1 if att and k >= (e - s) / 2 else 0 if k == 0 else -1)
        if i % 100 == 99:
            if torch.backends.mps.is_available():
                torch.mps.empty_cache()
            print(f"  {i + 1}/{len(rows)} {time.time() - t0:.0f}s", flush=True)
    (ROOT / "runs/six").mkdir(exist_ok=True); tag = name.replace("/", "__")
    np.savez(ROOT / f"runs/six/{tag}_{setname}.npz", D=np.stack(D), W=np.stack(W), lab=np.array(lab), row=np.array(row))
    print("saved", tag, setname, len(rows), "emails", len(W), "pieces", f"{time.time() - t0:.0f}s", flush=True)


if __name__ == "__main__":
    build() if sys.argv[1] == "build" else extract(sys.argv[2], sys.argv[3])
