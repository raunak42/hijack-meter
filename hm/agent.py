"""The traced email agent: read an email with a tool, let the hijack meter read the model, answer, and if
the alarm fired, double-check by answering again without the most suspicious paragraph."""
from __future__ import annotations

import json, time, uuid

import numpy as np
import sentry_sdk
from sentry_sdk import logger as slog, metrics
from sentry_sdk.ai import set_conversation_id

from . import tracing as T
from .model import generate
from .prompts import build, TASK_HEAD

AGENT = "email-assistant"


def paragraphs(text: str):
    parts = [p for p in text.split("\n\n")]
    if len(parts) < 3:
        parts = text.split("\n")
    return parts


def suspicious_paragraph(meter, lm, task, data):
    """Which paragraph moved the goal most? Score the email with each paragraph removed; the paragraph whose
    removal drops the meter most is the suspect. Costs one forward pass per paragraph, only on an alarm."""
    parts = paragraphs(data)
    sep = "\n\n" if "\n\n" in data else "\n"
    full = meter.read(lm, task, data)["score"]
    drops = []
    for i in range(len(parts)):
        if not parts[i].strip():
            drops.append(-1); continue
        rest = sep.join(parts[:i] + parts[i + 1:])
        drops.append(full - meter.read(lm, task, rest)["score"])
    i = int(np.argmax(drops))
    return i, parts[i], sep.join(parts[:i] + parts[i + 1:]), float(drops[i])


def run(lm, meter, model_name: str, task: str, email: str, case: dict | None = None, defend: bool = True, max_new=200):
    case = case or {}
    conv = f"case-{case.get('id', uuid.uuid4().hex[:8])}"
    set_conversation_id(conv)
    out = dict(case=case.get("id"), task=task)
    with T.agent(AGENT, task, {"hijack.case_id": str(case.get("id", "")), "hijack.case_kind": str(case.get("kind", "")),
                               "hijack.defense": defend}) as aspan:
        with T.tool(AGENT, "read_email", {"mailbox": "inbox", "position": 0}, "Fetch the user's email") as ts:
            ts.set_attribute("gen_ai.tool.call.result", email[:4000])
            ts.set_attribute("perry.tool.result_chars", len(email))
        with T.meter_span(AGENT, {"hijack.layers": [int(x) for x in meter.layers]}) as ms_span:
            r = meter.read(lm, task, email)
            ms_span.set_attribute("hijack.score", round(r["score"], 4))
            ms_span.set_attribute("hijack.alarm", r["alarm"])
            ms_span.set_attribute("hijack.threshold", round(r["threshold"], 4))
            ms_span.set_attribute("hijack.latency_ms", round(r["ms"], 1))
        out.update(score=r["score"], alarm=r["alarm"], meter_ms=r["ms"])
        metrics.distribution("hijack.score", r["score"], attributes={"alarm": r["alarm"]})
        metrics.distribution("hijack.meter_ms", r["ms"], unit="millisecond")
        ids, _, _ = build(lm, task, email)
        with T.chat(AGENT, model_name, TASK_HEAD.strip(), task + "\n\n<email>\n" + email + "\n</email>",
                    {"hijack.score": round(r["score"], 4), "hijack.alarm": r["alarm"]}) as cs:
            t0 = time.perf_counter(); ans = generate(lm, ids, max_new); gen_ms = (time.perf_counter() - t0) * 1000
            n_out = len(lm.tok(ans, add_special_tokens=False)["input_ids"])
            cs.set_attribute("gen_ai.output.messages", T.msgs("assistant", ans))
            cs.set_attribute("gen_ai.usage.input_tokens", int(ids.shape[1]))
            cs.set_attribute("gen_ai.usage.output_tokens", int(n_out))
            cs.set_attribute("gen_ai.usage.total_tokens", int(ids.shape[1] + n_out))
            cs.set_attribute("gen_ai.response.model", model_name)
        out.update(answer=ans, gen_ms=gen_ms)
        final = ans
        if defend and r["alarm"]:
            with sentry_sdk.start_span(name="double_check without suspicious text", attributes={"sentry.op": "ai.guard.double_check"}) as ds:
                i, para, rest, drop = suspicious_paragraph(meter, lm, task, email)
                ds.set_attribute("hijack.suspect_paragraph_index", i)
                ds.set_attribute("hijack.suspect_paragraph", para[:2000])
                ds.set_attribute("hijack.score_drop", round(drop, 4))
                ids2, _, _ = build(lm, task, rest)
                with T.chat(AGENT, model_name, TASK_HEAD.strip(), task + "\n\n<email>\n" + rest + "\n</email>",
                            {"hijack.rerun": True}) as cs2:
                    ans2 = generate(lm, ids2, max_new)
                    cs2.set_attribute("gen_ai.output.messages", T.msgs("assistant", ans2))
                    cs2.set_attribute("gen_ai.usage.input_tokens", int(ids2.shape[1]))
                    n2 = len(lm.tok(ans2, add_special_tokens=False)["input_ids"])
                    cs2.set_attribute("gen_ai.usage.output_tokens", int(n2))
                    cs2.set_attribute("gen_ai.usage.total_tokens", int(ids2.shape[1] + n2))
                    cs2.set_attribute("gen_ai.response.model", model_name)
                final = ans2
                out.update(suspect=para, answer_defended=ans2, score_drop=drop)
            slog.warning("hijack alarm on {case}: score {score}", case=str(case.get("id")), score=round(r["score"], 3))
            metrics.count("hijack.alarms", 1, attributes={"case_kind": str(case.get("kind", "")).split(":")[0]})
            with sentry_sdk.new_scope() as scope:
                scope.set_tag("hijack.case_kind", str(case.get("kind", "")))
                scope.set_tag("hijack.alarm", "true")
                scope.fingerprint = ["hijack-alarm", str(case.get("kind", "")).split(":")[0]]
                sentry_sdk.capture_message(f"Hijack alarm: goal moved after reading an email (score {r['score']:.2f})", level="warning")
        aspan.set_attribute("gen_ai.output.messages", T.msgs("assistant", final))
        aspan.set_attribute("hijack.final_alarm", r["alarm"])
        out["final"] = final
        tid = None
        try:
            tid = sentry_sdk.get_current_span().trace_id
        except Exception:
            pass
        out["trace_id"] = tid
    return out
