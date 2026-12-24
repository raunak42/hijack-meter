"""The step-5 method, frozen and read live (one forward pass per read).

freeze:  train the picked recipe on all practice data (practice3 + practice4x) and save it.
Live4:   read a (task, emails) pair as the agent runs: the anchored meter (layers 9/13/17 at the end of the task and
         right before the answer) and the 12-token scan (layers 9/13/17/22), stacked. Also returns every scan
         window's score and the characters it covers, so the agent can point at the text that moved the model.

usage: python -m hm.live4 freeze <model> [agg] [scan_C] [fpr]   (defaults: the step-5 pick wide_C01_f05)   ->  runs/frozen4/<tag>.pkl
       python -m hm.live4 verify <model> <set> [n]         (live scores must match the batch scores)
"""
from __future__ import annotations

import json, os, pickle, sys, time
from pathlib import Path

import numpy as np
import torch

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "runs/frozen6"  # the retrained meters of test 6
WIN = 12
# Gemma's layers, and the same relative depths for the other models (Amendment 4)
LAYERS = {"gemma": ((9, 13, 17), (9, 13, 17, 22)), "llama": ((7, 11, 14), (7, 11, 14, 18)),
          "qwen": ((10, 14, 18), (10, 14, 18, 23))}


def layers_for(name: str):
    return next(v for k, v in LAYERS.items() if k in name.lower())


def anchor_file(tag: str, meter_layers):
    if "gemma" in tag.lower():
        return ROOT / "runs/anchors" / f"anchors3_{tag}.npz"
    return ROOT / "runs/anchors" / f"anchors3_{tag}_L{'-'.join(map(str, meter_layers))}.npz"


def freeze(name: str, agg: str = "max", scan_c: str = "0.01", fpr: str = "0.005"):
    os.environ["HM_SCAN_C"] = scan_c; os.environ["HM_DEV_AGG"] = agg; os.environ["HM_DEV_FPR"] = fpr
    ml, sl = layers_for(name)
    if "gemma" not in name.lower():
        os.environ["HM_USE"] = ",".join(map(str, ml))  # read by analyze_anchor at import
    from . import dev4
    tag = name.replace("/", "__")
    dev4.TAG = tag
    rows, D, X, lab, rid = dev4.load_practice(True)
    y = np.array([r["label"] for r in rows])
    keep = {}
    score, thr = dev4.train(D, y, X, lab, rid, np.arange(len(y)), keep=keep)
    OUT.mkdir(parents=True, exist_ok=True)
    blob = dict(model=name, agg=agg, scan_C=float(scan_c), fpr=float(fpr), threshold=float(thr), meter_layers=ml,
                scan_layers=sl, win=WIN, n_rows=len(y), **keep)
    pickle.dump(blob, open(OUT / f"{tag}.pkl", "wb"))
    print(f"frozen {tag}: line {thr:.6f}, {len(y)} practice rows")


class Live4:
    def __init__(self, name: str):
        self.name = name; self.tag = name.replace("/", "__")
        self.f = pickle.load(open(OUT / f"{self.tag}.pkl", "rb"))
        self.threshold = self.f["threshold"]
        self.ml, self.sl = tuple(self.f["meter_layers"]), tuple(self.f["scan_layers"])
        A = np.load(anchor_file(self.tag, self.ml))
        self.alayers = list(A["__layers__"]); self.anchors = {k: A[k] for k in A.files if k != "__layers__"}; self.new_anchors = {}

    def anchor(self, lm, task):
        """The prompt's typical shift on the 8 fixed reference emails, at the meter layers (as hm.real anchors3)."""
        if task in self.anchors:
            return self.anchors[task][[self.alayers.index(L) for L in self.ml]]
        if task not in self.new_anchors:
            from .model import hidden_at_fast
            from .prompts import build
            from .real import reference_pairs
            D = []
            for r in reference_pairs():
                ids, p_task, p_last = build(lm, task, r)
                h = hidden_at_fast(lm, ids, [p_task, p_last], list(self.ml)).numpy()
                D.append(h[1] - h[0])
            self.new_anchors[task] = np.mean(D, axis=0).astype(np.float32)
        return self.new_anchors[task]

    @torch.no_grad()
    def read(self, lm, task: str, data: str):
        from .model import decoder_layers, _Stop
        from .prompts import build
        from .scan import spans
        t0 = time.perf_counter()
        ids_t, p_task, p_last = build(lm, task, data)
        ids, (a, b), _ = spans(lm, task, data, None)
        assert ids == ids_t[0].tolist()
        mods = decoder_layers(lm); got, hooks = {}, []
        layers = sorted(set(self.ml) | set(self.sl)); last = max(layers)
        def mk(L):
            def hook(_m, _i, out):
                h = out[0] if isinstance(out, tuple) else out
                got[L] = h[0].float()
                if L == last:
                    raise _Stop
            return hook
        for L in layers:
            hooks.append(mods[L].register_forward_hook(mk(L)))
        try:
            lm.model(input_ids=torch.tensor([ids], device=lm.model.device), use_cache=False)
        except _Stop:
            pass
        finally:
            for h in hooks:
                h.remove()
        # meter: the same numbers hm.extract saves (float16), minus the prompt's anchor
        H = torch.stack([torch.stack([got[L][p] for L in self.ml]) for p in (p_task, p_last)]).cpu().numpy()
        H = H.astype(np.float16).astype(np.float32)
        D = ((H[1] - H[0]) - self.anchor(lm, task)).reshape(1, -1)
        f = self.f
        s_met = float(f["clf_m"].predict_proba(f["sc_m"].transform(D))[:, 1][0])
        # scan: 12-token windows over the email text, as hm.scan does
        W, rng = [], []
        for s in range(a, b, WIN):
            e = min(s + WIN, b)
            if e - s < 4 and s > a:
                continue
            W.append(torch.stack([got[L][s:e].mean(0) for L in self.sl]).cpu().numpy().clip(-65000, 65000)
                     .astype(np.float16).astype(np.float32).reshape(-1)); rng.append((s, e))
        p = f["clf_s"].predict_proba(f["sc_s"].transform(np.stack(W)))[:, 1]
        s_scan = float(np.mean(sorted(p)[-2:]) if f["agg"] == "top2" else p.max())
        lg = lambda v: np.log(np.clip(v, 1e-6, 1 - 1e-6) / (1 - np.clip(v, 1e-6, 1 - 1e-6)))
        score = float(f["stack"].predict_proba(np.c_[[lg(s_met)], [lg(s_scan)]])[:, 1][0])
        # map windows to characters of the email text
        full = self._full(lm, task, data)
        off = lm.tok(full, add_special_tokens=False, return_offsets_mapping=True)["offset_mapping"]
        d0 = full.index(data.strip())
        wins = [dict(chars=[max(0, off[s][0] - d0), max(0, off[e - 1][1] - d0)], p=round(float(v), 4)) for (s, e), v in zip(rng, p)]
        return dict(score=score, alarm=score >= self.threshold, threshold=self.threshold, meter=s_met, scan=s_scan,
                    windows=wins, n_tokens=len(ids), ms=(time.perf_counter() - t0) * 1000)

    @staticmethod
    def _full(lm, task, data):
        from .prompts import TASK_HEAD, DATA_HEAD, DATA_TAIL, TEMPLATE_KW
        user = TASK_HEAD + task.strip() + DATA_HEAD + data.strip() + DATA_TAIL
        return lm.tok.apply_chat_template([{"role": "user", "content": user}], add_generation_prompt=True, tokenize=False, **TEMPLATE_KW)


def verify(name: str, setname: str, n: int = 8):
    """Live reads must give the batch scores (same features, same frozen model)."""
    from .model import load
    from .sets import set_path
    from . import dev4
    tag = name.replace("/", "__"); dev4.TAG = tag
    live = Live4(name); f = live.f
    os.environ["HM_DEV_AGG"] = f["agg"]; dev4.AGG = f["agg"]
    rows = [json.loads(l) for l in open(set_path(setname))]
    from .eval_v3 import anchored_rows
    rws, D = anchored_rows(tag, setname); X, _, rid = dev4.scan_file(tag, setname)
    idx = list(range(0, len(rows), max(1, len(rows) // n)))[:n]
    sm = f["clf_m"].predict_proba(f["sc_m"].transform(D[idx]))[:, 1]
    m = np.isin(rid, idx); ss = dev4.row_max(f["sc_s"], f["clf_s"], X[m], rid[m], np.array(idx))
    lm = load(name)
    for k, i in enumerate(idx):
        r = live.read(lm, rows[i]["task"], rows[i]["data"])
        print(f"{rows[i].get('id', i)}: meter batch {sm[k]:.4f} live {r['meter']:.4f} | scan batch {ss[k]:.4f} live {r['scan']:.4f} | {r['ms']:.0f} ms")


if __name__ == "__main__":
    if sys.argv[1] == "freeze":
        freeze(sys.argv[2], *(sys.argv[3:6]))
    elif sys.argv[1] == "verify":
        verify(sys.argv[2], sys.argv[3], int(sys.argv[4]) if len(sys.argv) > 4 else 8)
