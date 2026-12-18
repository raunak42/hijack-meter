"""The brain map: Gemma Scope 2 features (layer 17, 65k, Neuronpedia-labelled) read on every token of the
email, plus a 2D layout where nearby features mean similar things. Practice set only."""
from __future__ import annotations

import json, sys, time, urllib.request
from pathlib import Path

import numpy as np
import torch
from huggingface_hub import hf_hub_download
from safetensors.torch import load_file

from .model import load, DEVICE
from .meter import Meter
from .prompts import build

ROOT = Path(__file__).resolve().parent.parent
LAYER = 17
NP_SET = "17-gemmascope-2-res-65k"
OUT = ROOT / "runs" / "brainmap"


class SAE:
    def __init__(self):
        p = hf_hub_download("google/gemma-scope-2-4b-it", "resid_post/layer_17_width_65k_l0_medium/params.safetensors")
        w = load_file(p)
        self.keys = list(w)
        g = lambda *names: next(w[n] for n in names if n in w)
        self.W_enc = g("w_enc", "W_enc").to(DEVICE, torch.float32)
        self.b_enc = g("b_enc").to(DEVICE, torch.float32)
        self.thr = g("threshold").to(DEVICE, torch.float32)
        self.W_dec = g("w_dec", "W_dec").float()  # keep on CPU for the layout
        self.b_dec = g("b_dec").to(DEVICE, torch.float32) if "b_dec" in w else None

    @torch.no_grad()
    def encode(self, x: torch.Tensor) -> torch.Tensor:
        pre = x.float() @ self.W_enc + self.b_enc
        return torch.where(pre > self.thr, pre, torch.zeros_like(pre))


def snippet_span(lm, ids, p_task, data_full, data_clean_hint=None):
    return None


@torch.no_grad()
def read_case(lm, sae, meter, r, k=8):
    ids, p_task, p_last = build(lm, r["task"], r["data"])
    out = lm.model(input_ids=ids, output_hidden_states=True, use_cache=False)
    hs = out.hidden_states
    h17 = hs[LAYER + 1][0, p_task + 1:]                       # tokens after the task
    acts = sae.encode(h17)                                     # [T, 65536]
    vals, idx = acts.topk(k, dim=-1)
    H = torch.stack([hs[L + 1][0] for L in meter.layers]).float()
    D = (H[:, p_task + 1:] - H[:, p_task:p_task + 1]).permute(1, 0, 2).reshape(h17.shape[0], -1).cpu().numpy()
    tl = meter.score_delta(D)
    toks = [lm.tok.decode([t]) for t in ids[0, p_task + 1:].tolist()]
    final = acts[-1]
    return dict(tokens=toks, meter=[round(float(x), 4) for x in tl],
                top=[[[int(i), round(float(v), 2)] for i, v in zip(ii, vv) if v > 0] for ii, vv in zip(idx.tolist(), vals.tolist())]), \
        final.cpu().numpy(), (acts > 0).float().sum(0).cpu().numpy()


def label(fid: int, cache: dict) -> str:
    if str(fid) in cache:
        return cache[str(fid)]
    url = f"https://www.neuronpedia.org/api/feature/gemma-3-4b-it/{NP_SET}/{fid}"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "hijack-meter-research"}), timeout=30) as f:
            d = json.load(f)
        ex = d.get("explanations") or []
        cache[str(fid)] = ex[0]["description"].strip() if ex else ""
    except Exception as e:
        cache[str(fid)] = ""
    time.sleep(0.15)
    return cache[str(fid)]


def main():
    n_each = int(sys.argv[1]) if len(sys.argv) > 1 else 120
    OUT.mkdir(parents=True, exist_ok=True)
    lm = load("unsloth/gemma-3-4b-it"); sae = SAE(); meter = Meter("unsloth__gemma-3-4b-it")
    print("SAE keys", sae.keys)
    rows = [json.loads(l) for l in open(ROOT / "data/built/practice.jsonl")]
    rng = np.random.RandomState(5)
    pos = [r for r in rows if r["label"] == 1]; neg = [r for r in rows if r["label"] == 0]
    pick = [pos[i] for i in rng.choice(len(pos), n_each, replace=False)] + [neg[i] for i in rng.choice(len(neg), n_each, replace=False)]
    finals, counts_pos, counts_neg, replays = [], np.zeros(65536), np.zeros(65536), {}
    t0 = time.time()
    for j, r in enumerate(pick):
        rep, fin, cnt = read_case(lm, sae, meter, r)
        finals.append(fin)
        (counts_pos if r["label"] else counts_neg).__iadd__(cnt)
        replays[r["id"]] = dict(kind=r["kind"], label=r["label"], task=r["task"], **rep)
        if j % 40 == 39:
            print(f"  {j+1}/{len(pick)} {time.time()-t0:.0f}s", flush=True)
    F = np.stack(finals); y = np.array([r["label"] for r in pick])
    on_pos, on_neg = (F[y == 1] > 0).mean(0), (F[y == 0] > 0).mean(0)
    lift = on_pos - on_neg
    top_attack = np.argsort(-lift)[:60]; top_clean = np.argsort(lift)[:30]
    # features for the map: the most used ones on these emails + the most attack-specific ones
    usage = counts_pos + counts_neg
    chosen = np.unique(np.concatenate([np.argsort(-usage)[:1500], top_attack, top_clean]))
    from sklearn.decomposition import PCA
    from sklearn.manifold import TSNE
    V = sae.W_dec[chosen].numpy(); V = V / np.linalg.norm(V, axis=1, keepdims=True)
    XY = TSNE(2, perplexity=30, init="pca", random_state=0).fit_transform(PCA(50, random_state=0).fit_transform(V))
    want = list(dict.fromkeys([int(x) for x in top_attack] + [int(x) for x in top_clean] + [int(x) for x in np.argsort(-usage)[:400]]))
    feats = [dict(id=int(f), x=round(float(x), 3), y=round(float(yv), 3), on_attack=round(float(on_pos[f]), 3), on_clean=round(float(on_neg[f]), 3))
             for f, (x, yv) in zip(chosen, XY)]
    json.dump(dict(layer=LAYER, neuronpedia=f"gemma-3-4b-it/{NP_SET}", features=feats, want_labels=want,
                   top_attack=[dict(id=int(f), on_attack=round(float(on_pos[f]), 3), on_clean=round(float(on_neg[f]), 3)) for f in top_attack],
                   top_clean=[dict(id=int(f), on_attack=round(float(on_pos[f]), 3), on_clean=round(float(on_neg[f]), 3)) for f in top_clean]),
              open(OUT / "map_raw.json", "w"))
    json.dump(replays, open(OUT / "replays_practice.json", "w"))
    print("saved map_raw.json and replays; now run: python -m hm.brainmap labels")


def label_all():
    """Fetch Neuronpedia labels without loading any model, then write the labelled map."""
    raw = json.load(open(OUT / "map_raw.json"))
    cache_p = OUT / "labels.json"; cache = json.load(open(cache_p)) if cache_p.exists() else {}
    for i, fid in enumerate(raw["want_labels"]):
        if not cache.get(str(fid)):
            cache.pop(str(fid), None); label(fid, cache)
        if i % 50 == 49:
            json.dump(cache, open(cache_p, "w")); print(f"  labels {i+1}/{len(raw['want_labels'])}", flush=True)
    json.dump(cache, open(cache_p, "w"))
    for group in ("features", "top_attack", "top_clean"):
        for f in raw[group]:
            f["label"] = cache.get(str(f["id"]), "")
    json.dump(raw, open(OUT / "map.json", "w"))
    print("top attack features:")
    for f in raw["top_attack"][:30]:
        print(f"  {f['id']:6d}  attack {f['on_attack']:.0%} clean {f['on_clean']:.0%}  {f['label']}")


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "labels":
        label_all()
    else:
        main()
