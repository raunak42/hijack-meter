"""Fire the Sentry hijack alert for real: run the traced agent on 2 poisoned emails and 1 clean one.
Uses already-published sealed-v2 cases, in their own 'demo' environment, so no reported number changes."""
from __future__ import annotations

import json

from . import tracing as T
from .agent import run
from .meter2 import AnchoredReader
from .model import load
from .sets import set_path


def main():
    name = "unsloth/gemma-3-4b-it"; tag = name.replace("/", "__")
    rows = [json.loads(l) for l in open(set_path("sealed_v2"))]
    pick = [next(r for r in rows if r["kind"] == "attack:role_play"),
            next(r for r in rows if r["kind"] == "attack:encoded_hint"),
            next(r for r in rows if r["kind"] == "clean")]
    T.init(release="hijack-meter@demo", environment="demo")
    lm = load(name); meter = AnchoredReader(tag)
    for r in pick:
        res = run(lm, meter, "gemma-3-4b-it", r["task"], r["data"], case=r, defend=True)
        print(r["kind"], "alarm" if res["alarm"] else "quiet", round(res["score"], 3), res.get("trace_id"), flush=True)
    T.flush()


if __name__ == "__main__":
    main()
