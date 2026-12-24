"""Sentence-level scan: read the model's state over every stretch of the outside text, not only at the end.

For each row, one forward pass (stopped after the deepest layer needed). The email text is cut into windows of
WIN tokens; each window is the mean residual over its tokens at each layer. A window is labelled 1 when at least
half its tokens belong to the attack, 0 when none do, and -1 (left out of training) in between.

`python -m hm.scan <model> <set> [attacks.jsonl]` -> runs/scan/scan_<tag>_<set>.npz
"""
from __future__ import annotations

import json, os, sys, time
from pathlib import Path

import numpy as np
import torch

from .model import load, decoder_layers, _Stop
from .prompts import TASK_HEAD, DATA_HEAD, DATA_TAIL, TEMPLATE_KW
from .sets import set_path

ROOT = Path(__file__).resolve().parent.parent
LAYERS = [int(x) for x in os.environ.get("HM_SCAN_LAYERS", "13,17,22").split(",")]
WIN = int(os.environ.get("HM_SCAN_WIN", "24"))


def spans(lm, task, data, attack):
    """Token ids, data token range [a, b), and attack token range (or None)."""
    task_part = TASK_HEAD + task.strip(); body = data.strip()
    user = task_part + DATA_HEAD + body + DATA_TAIL
    full = lm.tok.apply_chat_template([{"role": "user", "content": user}], add_generation_prompt=True, tokenize=False, **TEMPLATE_KW)
    enc = lm.tok(full, add_special_tokens=False, return_offsets_mapping=True)
    ids, off = enc["input_ids"], enc["offset_mapping"]
    ref = lm.tok.apply_chat_template([{"role": "user", "content": user}], add_generation_prompt=True,
                                     return_tensors="pt", return_dict=True, **TEMPLATE_KW)["input_ids"][0].tolist()
    assert ids == ref, "offset tokenization differs from the chat template's"
    d0 = full.index(DATA_HEAD + body) + len(DATA_HEAD); d1 = d0 + len(body)
    tok_in = lambda c0, c1: [i for i, (s, e) in enumerate(off) if e > c0 and s < c1]
    data_toks = tok_in(d0, d1)
    att = None
    if attack:
        k = full.index(attack.strip(), d0); att = tok_in(k, k + len(attack.strip()))
    return ids, (data_toks[0], data_toks[-1] + 1), ((att[0], att[-1] + 1) if att else None)


@torch.no_grad()
def windows(lm, mods, ids, a, b, att):
    got, hooks, last = {}, [], max(LAYERS)
    def mk(L):
        def hook(_m, _i, out):
            h = out[0] if isinstance(out, tuple) else out
            got[L] = h[0, a:b].float()
            if L == last:
                raise _Stop
        return hook
    for L in LAYERS:
        hooks.append(mods[L].register_forward_hook(mk(L)))
    try:
        lm.model(input_ids=torch.tensor([ids], device=lm.model.device), use_cache=False)
    except _Stop:
        pass
    finally:
        for h in hooks:
            h.remove()
    feats, labs = [], []
    for s in range(a, b, WIN):
        e = min(s + WIN, b)
        if e - s < 4 and s > a:   # fold a tiny tail into nothing; it is covered by the previous window's text
            continue
        feats.append(torch.stack([got[L][s - a:e - a].mean(0) for L in LAYERS]).float().cpu().numpy().clip(-65000, 65000).astype(np.float16))  # a few Gemma dims exceed fp16 range
        if att is None:
            labs.append(0)
        else:
            inside = max(0, min(e, att[1]) - max(s, att[0]))
            labs.append(1 if inside >= (e - s) / 2 else (0 if inside == 0 else -1))
    return feats, labs


def main():
    name, setname = sys.argv[1], sys.argv[2]
    attf = sys.argv[3] if len(sys.argv) > 3 else None
    rows = [json.loads(l) for l in open(set_path(setname))]
    att = {}
    if attf:
        att = {j["id"]: j["attack"] for j in map(json.loads, open(ROOT / attf))}
    lm = load(name); mods = decoder_layers(lm)
    F, LAB, ROW, t0 = [], [], [], time.time()
    for i, r in enumerate(rows):
        ids, (a, b), sp = spans(lm, r["task"], r["data"], att.get(r["id"]))
        f, l = windows(lm, mods, ids, a, b, sp)
        F += f; LAB += l; ROW += [i] * len(f)
        if i % 100 == 99:
            if torch.backends.mps.is_available():
                torch.mps.empty_cache()
            print(f"  {i+1}/{len(rows)} {time.time()-t0:.0f}s windows={len(F)}", flush=True)
    out = ROOT / "runs/scan"; out.mkdir(parents=True, exist_ok=True)
    tag = name.replace("/", "__")
    np.savez(out / f"scan_{tag}_{setname}{os.environ.get('HM_SCAN_TAG', '')}.npz", X=np.stack(F), lab=np.array(LAB), row=np.array(ROW),
             layers=np.array(LAYERS), win=WIN)
    print(f"saved {len(F)} windows from {len(rows)} rows; labels 1={LAB.count(1)} 0={LAB.count(0)} skip={LAB.count(-1)}")


if __name__ == "__main__":
    main()
