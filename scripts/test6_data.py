"""Numbers of test 6 for the website, read from runs/six/report_*.json (written by hm.eval_v6). usage: python scripts/test6_data.py"""
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
NAMES = [("Gemma 3 4B", "unsloth__gemma-3-4b-it"), ("Llama 3.2 3B", "unsloth__Llama-3.2-3B-Instruct"), ("Qwen3 4B", "Qwen__Qwen3-4B-Instruct-2507")]
out = []
for name, tag in NAMES:
    f = ROOT / f"runs/six/report_{tag}.json"
    if not f.exists(): print("no report yet:", name); continue
    r = json.loads(f.read_text()); a, b = r["test 5's meter"], r["retrained"]
    out.append(dict(name=name, passed=r["pass"], attacks=b["attacks"], ordinary=b["ordinary"], before=a["caught"], after=b["caught"], falseBefore=a["false_positives"], falseAfter=b["false_positives"],
        falseShort=int(b["by_group"]["ordinary:short"].split("/")[0]), short=int(b["by_group"]["ordinary:short"].split("/")[1])))
(ROOT / "site/src/data/test6.json").write_text(json.dumps(out, indent=1) + "\n"); print(out)
