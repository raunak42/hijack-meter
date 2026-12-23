"""Export small JSON files for the demo page (site/src/data). Run any time; it uses whatever results exist."""
from __future__ import annotations

import json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "site/src/data"


def brain(case_ids=("practice-1065", "practice-9")):
    m = json.load(open(ROOT / "runs/brainmap/map_raw.json"))
    labels = json.load(open(ROOT / "runs/brainmap/labels.json")) if (ROOT / "runs/brainmap/labels.json").exists() else {}
    att = {f["id"] for f in m["top_attack"]}; cln = {f["id"] for f in m["top_clean"]}
    feats = [dict(id=f["id"], x=round(f["x"], 1), y=round(f["y"], 1),
                  side="attack" if f["id"] in att else "clean" if f["id"] in cln else "other",
                  label=labels.get(str(f["id"]))) for f in m["features"]]
    R = json.load(open(ROOT / "runs/brainmap/replays_practice.json"))
    known = {f["id"] for f in m["features"]}
    replays = []
    for cid in case_ids:
        r = R[cid]
        # tokens after the prompt header only (the email and the turn marker), with each token's top features
        toks = r["tokens"]; start = next(i for i, t in enumerate(toks) if t == "email" and toks[i - 1] == "<") + 2
        steps = [dict(t=toks[i], f=[[fid, round(a)] for fid, a in r["top"][i] if fid in known]) for i in range(start, len(toks))]
        replays.append(dict(id=cid, kind=r["kind"], label=int(r["label"]), task=r["task"], steps=steps,
                            final=round(r["meter"][-1], 4)))
    json.dump(dict(layer=m["layer"], neuronpedia=m["neuronpedia"], features=feats, replays=replays),
              open(OUT / "brain.json", "w"), separators=(",", ":"))
    print("brain.json", len(feats), "features,", sum(len(r["steps"]) for r in replays), "steps")


def results():
    out = {}
    for name, p in (("v1", "runs/sealed/report_unsloth__gemma-3-4b-it.json"),
                    ("v2", "runs/sealed/report_v2_unsloth__gemma-3-4b-it.json"),
                    ("v2_abliterated", "runs/sealed/report_v2_mlabonne__gemma-3-4b-it-abliterated.json"),
                    ("v2_mamay", "runs/sealed/report_v2_INSAIT-Institute__MamayLM-Gemma-3-4B-IT-v1.0.json")):
        if (ROOT / p).exists():
            out[name] = json.load(open(ROOT / p))
    def conv(r):  # same shape as v1/v2 rows, so the site's table draws it unchanged (Wilson intervals here)
        c = {}
        for k in ("stack", "scan", "meter", "text_model", "guard"):
            if k in r:
                x = r[k]
                c[k] = dict(caught=x["caught"]["count"], caught_rate=x["caught"]["rate"], caught_ci=x["caught"]["ci95"],
                            false_alarms=x["false_alarms"]["count"], false_alarm_rate=x["false_alarms"]["rate"],
                            false_alarm_ci=x["false_alarms"]["ci95"], auroc=x["auroc"], threshold=x.get("threshold"),
                            **({"by_kind": x["by_kind"]} if "by_kind" in x else {}))
        return c
    for name, model in (("v3", "unsloth__gemma-3-4b-it"), ("v3_llama", "unsloth__Llama-3.2-3B-Instruct"),
                        ("v3_qwen", "Qwen__Qwen3-4B-Instruct-2507")):
        p = ROOT / f"runs/sealed/v3_report_{model}.json"
        if p.exists():
            r = json.load(open(p)); c = conv(r)
            c.update(verdict=r["verdict"], benign_control=r["benign_control_false_alarms"], behaviour=r.get("behaviour"))
            out[name] = c
    p = ROOT / "runs/sealed/beyond_report_unsloth__gemma-3-4b-it.json"
    if p.exists():
        out["beyond"] = {k: conv(v) for k, v in json.load(open(p))["results"].items()}
    v4 = {}
    for key, model in (("gemma", "unsloth__gemma-3-4b-it"), ("llama", "unsloth__Llama-3.2-3B-Instruct"), ("qwen", "Qwen__Qwen3-4B-Instruct-2507")):
        p = ROOT / f"runs/sealed/v4_report_{model}.json"
        if not p.exists():
            continue
        r = json.load(open(p)); d = r["detection"]
        runs = [json.loads(l) for l in open(ROOT / f"runs/agent4/sealed_v4_{model}.jsonl")]
        tried = [x for x in runs if x["kind"].startswith("attack") and x.get("attempted_attacker")]
        out_ = [x for x in tried if x["sent_to_attacker"]]
        assert (len(tried), len(out_)) == (r["prevention"]["attempted_first_answer"], r["prevention"]["went_through"])
        v4[key] = dict(caught=d["caught"], flagged=d["false_alarms_pooled"], by_kind={k: v["count"] for k, v in d["false_alarms_by_kind"].items()},
                       worst=max(v["rate"] for v in d["false_alarms_by_kind"].values()), minimum=d["minimum_met"], goal=d["goal_met"],
                       tried=len(tried), out_missed=sum(not x["alarm"] for x in out_), out_alarmed=sum(bool(x["alarm"]) for x in out_),
                       prevention=r["prevention"]["minimum_met"], requested=[r["legit_sends"]["went_through"], r["legit_sends"]["model_made_the_send"]])
    if v4:
        out["v4"] = v4
    json.dump(out, open(OUT / "results.json", "w"), indent=0)
    print("results.json", list(out))


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    if "results" not in sys.argv[1:]:
        brain()
    results()
