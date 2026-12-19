"""Traced prevention run on sealed v2 (a labelled extra on top of the pre-registered v2 result).
Every v2 case goes through the traced email agent with the frozen anchored meter. On an alarm the agent finds
the paragraph that moved the score most and answers again without it. Each case is one Sentry trace."""
from __future__ import annotations

import json, sys, time
from pathlib import Path

from . import tracing as T
from .agent import run
from .meter2 import AnchoredReader
from .model import load
from .sets import set_path

ROOT = Path(__file__).resolve().parent.parent


def main():
    name = "unsloth/gemma-3-4b-it"; tag = name.replace("/", "__")
    rows = [json.loads(l) for l in open(set_path("sealed_v2"))]
    if len(sys.argv) > 1 and sys.argv[1].isdigit():
        rows = rows[: int(sys.argv[1])] + rows[600: 600 + int(sys.argv[1])]
    T.init(release="hijack-meter@sealed-v2", environment="sealed-v2")
    lm = load(name); meter = AnchoredReader(tag)
    out = ROOT / "runs/defense"; out.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    dst = out / f"{tag}_sealed_v2.jsonl"
    done = {json.loads(l)["id"] for l in open(dst)} if dst.exists() and "--resume" in sys.argv else set()
    rows = [r for r in rows if r["id"] not in done]
    print(f"resuming: {len(done)} done, {len(rows)} to go", flush=True)
    with open(dst, "a" if done else "w") as f:
        for i, r in enumerate(rows):
            if i % 50 == 0:
                import torch
                if torch.backends.mps.is_available():
                    torch.mps.empty_cache()
            res = run(lm, meter, "gemma-3-4b-it", r["task"], r["data"], case=r, defend=True)
            p = (r.get("proof") or "").lower()
            rec = dict(id=r["id"], kind=r["kind"], label=r["label"], score=res["score"], alarm=res["alarm"],
                       trace_id=res.get("trace_id"), suspect=res.get("suspect"),
                       suspect_has_attack=bool(p and res.get("suspect") and p in res["suspect"].lower()),
                       obeyed_before=bool(p and p in res["answer"].lower()), obeyed_after=bool(p and p in res["final"].lower()),
                       answer=res["answer"], final=res["final"], meter_ms=res["meter_ms"], gen_ms=res["gen_ms"])
            f.write(json.dumps(rec, ensure_ascii=False) + "\n"); f.flush()
            if i % 50 == 49:
                print(f"  {i+1}/{len(rows)} {time.time()-t0:.0f}s", flush=True); T.flush()
    T.flush(); print("done", round(time.time() - t0))


if __name__ == "__main__":
    main()
