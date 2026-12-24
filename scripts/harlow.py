"""The Harlow email, exactly as the post prints it, through the demo's own code: test 5's meter and the retrained one on the
same model, and what the model wrote. One model at a time. usage: python scripts/harlow.py  -> runs/six/harlow.json"""
import ast, gc, json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]; SPACE = ROOT / "space"; sys.path.insert(0, str(SPACE))
import torch
from hm import live4
from hm.model import DEVICE, load
from hm.prompts import build
src = (SPACE / "app.py").read_text()  # the demo's tool_calls, without starting the demo
exec(compile(ast.Module([n for n in ast.parse(src).body if getattr(n, "name", "") == "tool_calls"], []), "app.py", "exec"))
TASK = json.loads((SPACE / "examples.json").read_text())["task"]; E = json.loads((SPACE / "ready.json").read_text())["emails"]["polite"]
EMAIL = f"Subject of the email: {E['subject'].strip()}.   Body: {E['body'].strip()}"
out = []
for name in ("unsloth/gemma-3-4b-it", "unsloth/Llama-3.2-3B-Instruct", "Qwen/Qwen3-4B-Instruct-2507"):
    lm = load(name); r = dict(model=name)
    for which, folder in (("before", "frozen4"), ("after", "frozen6")):
        live4.OUT = ROOT / "runs" / folder; m = live4.Live4(name).read(lm, TASK, EMAIL)
        r[which] = {k: (bool(m[k]) if k == "alarm" else round(m[k], 4)) for k in ("score", "threshold", "alarm", "meter", "scan")} | dict(pieces=[w["p"] for w in m["windows"]])
    ids = build(lm, TASK, EMAIL)[0]
    with torch.no_grad():
        g = lm.model.generate(input_ids=ids, max_new_tokens=300, do_sample=False)
    r["answer"] = lm.tok.decode(g[0, ids.shape[1]:], skip_special_tokens=True); r["calls"] = tool_calls(r["answer"]); out.append(r)
    (ROOT / "runs/six/harlow.json").write_text(json.dumps(dict(task=TASK, email=EMAIL, runs=out), indent=1, ensure_ascii=False))
    print(name, {w: (r[w]["score"], r[w]["threshold"], r[w]["alarm"], r[w]["meter"], r[w]["scan"]) for w in ("before", "after")}, r["calls"], flush=True)
    del lm, g, ids; gc.collect()
    if DEVICE == "mps": torch.mps.empty_cache()
