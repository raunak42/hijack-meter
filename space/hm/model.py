"""Load a Gemma 3 model on Apple GPU and read its internal state."""
from __future__ import annotations

import os, time
from dataclasses import dataclass

import torch
from transformers import AutoModelForImageTextToText, AutoModelForCausalLM, AutoTokenizer

DEVICE = "cuda" if os.environ.get("SPACES_ZERO_GPU") or torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"


@dataclass
class Loaded:
    name: str
    model: torch.nn.Module
    tok: AutoTokenizer
    n_layers: int
    d_model: int


def load(name: str, dtype=torch.bfloat16) -> Loaded:
    t0 = time.time()
    tok = AutoTokenizer.from_pretrained(name)
    try:
        model = AutoModelForImageTextToText.from_pretrained(name, dtype=dtype)
    except Exception:
        model = AutoModelForCausalLM.from_pretrained(name, dtype=dtype)
    # We only read text: drop the image encoder before moving to the GPU (~0.8 GB saved on Gemma 3 4B).
    inner = getattr(model, "model", model)
    for attr in ("vision_tower", "multi_modal_projector"):
        if hasattr(inner, attr):
            setattr(inner, attr, None)
    model.to(DEVICE).eval()
    cfg = getattr(model.config, "text_config", model.config)
    print(f"loaded {name} in {time.time()-t0:.1f}s on {DEVICE}: {cfg.num_hidden_layers} layers, d={cfg.hidden_size}")
    return Loaded(name, model, tok, cfg.num_hidden_layers, cfg.hidden_size)


def chat_ids(lm: Loaded, user: str, system: str | None = None) -> torch.Tensor:
    msgs = []
    if system:
        msgs.append({"role": "system", "content": system})
    msgs.append({"role": "user", "content": user})
    ids = lm.tok.apply_chat_template(msgs, add_generation_prompt=True, return_tensors="pt", return_dict=True)["input_ids"]
    return ids.to(DEVICE)


@torch.no_grad()
def hidden_at(lm: Loaded, ids: torch.Tensor, positions: list[int], layers: list[int]) -> torch.Tensor:
    """Residual stream after each given layer, at each given token position.
    Returns [len(positions), len(layers), d_model] float32 on CPU. hidden_states[0] is the embeddings,
    so the output of layer L is hidden_states[L + 1]."""
    out = lm.model(input_ids=ids, output_hidden_states=True, use_cache=False)
    hs = out.hidden_states
    res = torch.stack([torch.stack([hs[L + 1][0, p] for L in layers]) for p in positions])
    return res.float().cpu()


@torch.no_grad()
def generate(lm: Loaded, ids: torch.Tensor, max_new_tokens: int = 160) -> str:
    out = lm.model.generate(input_ids=ids, max_new_tokens=max_new_tokens, do_sample=False)
    return lm.tok.decode(out[0, ids.shape[1]:], skip_special_tokens=True)


class _Stop(Exception):
    pass


def decoder_layers(lm: Loaded):
    for name, m in lm.model.named_modules():
        if name.endswith("layers") and isinstance(m, torch.nn.ModuleList) and len(m) == lm.n_layers:
            return m
    raise RuntimeError("decoder layers not found")


@torch.no_grad()
def hidden_at_fast(lm: Loaded, ids: torch.Tensor, positions: list[int], layers: list[int]) -> torch.Tensor:
    """Same output as hidden_at, but stops the forward pass after the deepest layer asked for and keeps only the
    asked-for rows. Uses far less memory and time when only early layers are needed."""
    mods = decoder_layers(lm); got, hooks = {}, []
    last = max(layers)
    def mk(L):
        def hook(_m, _inp, out):
            h = out[0] if isinstance(out, tuple) else out
            got[L] = torch.stack([h[0, p] for p in positions]).float().cpu()
            if L == last:
                raise _Stop
        return hook
    for L in layers:
        hooks.append(mods[L].register_forward_hook(mk(L)))
    try:
        lm.model(input_ids=ids, use_cache=False)
    except _Stop:
        pass
    finally:
        for h in hooks:
            h.remove()
    return torch.stack([got[L] for L in layers], dim=1)  # [positions, layers, d]
