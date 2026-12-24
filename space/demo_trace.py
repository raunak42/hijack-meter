"""One finished run on the demo is one trace in Sentry, with the same steps as the test agent (hm/agent4.py).

Privacy: an email that a visitor typed never reaches this file. app.py hands over its scores and timings only, never its
text, the model's output or an address. The three ready-made emails are ours and public, so their text goes along.
Nothing is collected automatically: no web requests, no errors, no visitor details.
Without a SENTRY_DSN secret nothing is sent, and the page says the run has no trace."""
import json, os, time
from threading import Lock

import sentry_sdk

A_DAY = 2000  # traced runs, about 10 spans each; keeps a busy day far below Sentry's free 5 million spans a month
HIDDEN = "not recorded: typed by a visitor"
_lock, _day, _used = Lock(), None, 0

ON = bool(os.environ.get("SENTRY_DSN"))
if ON:
    sentry_sdk.init(dsn=os.environ["SENTRY_DSN"], traces_sample_rate=1.0, release="hijack-meter-demo@1", server_name="demo",
                    environment=os.environ.get("SENTRY_ENVIRONMENT", "demo"), default_integrations=False,
                    auto_session_tracking=False, send_client_reports=False,
                    data_collection={"user_info": False, "http_bodies": [], "gen_ai": {"inputs": False, "outputs": False}})


def _room():
    global _day, _used
    with _lock:
        today = time.strftime("%Y-%m-%d", time.gmtime())
        _day, _used = (_day, _used) if _day == today else (today, 0)
        _used += 1
        return _used <= A_DAY


def _msgs(role, text):
    return json.dumps([{"role": role, "parts": [{"type": "text", "content": text}]}])


def record(task, model, asked, read, write, ready=None):
    """read and write hold numbers only. ready is None for a typed email, else dict(email, output, calls, pieces)."""
    if not ON or not _room():
        return None
    steps, alarm = [], read["alarm"]
    who = {"gen_ai.agent.name": "email-assistant"}

    def span(op, name, start, end, attrs, parent, note):
        s = sentry_sdk.start_span(name=name, attributes={"sentry.op": op, **who, **attrs}, parent_span=parent, active=False,
                                  start_timestamp=start)
        if note is not None:
            steps.append(dict(name=name, start=round((start - asked) * 1000), ms=round((end - start) * 1000), note=note))
        return s

    with sentry_sdk.new_scope():
        sentry_sdk.new_trace()
        (r0, r1), (w0, w1) = read["at"], write["at"]
        root = span("gen_ai.invoke_agent", "invoke_agent email-assistant", asked, w1, {
            "gen_ai.operation.name": "invoke_agent", "gen_ai.request.model": model, "gen_ai.input.messages": _msgs("user", task),
            "hijack.alarm": alarm, "hijack.email": "ready-made" if ready else "typed", "hijack.calls_held": write["calls"] if alarm else 0,
            "hijack.calls_not_stopped": 0 if alarm else write["calls"]}, None, None)
        if ready:
            root.set_attribute("gen_ai.output.messages", _msgs("assistant", ready["output"]))

        s = span("gen_ai.execute_tool", "execute_tool read_emails", asked, asked + .001, {
            "gen_ai.operation.name": "execute_tool", "gen_ai.tool.name": "read_emails",
            "gen_ai.tool.call.result": ready["email"] if ready else HIDDEN}, root, "the email’s text" if ready else HIDDEN)
        s.end(asked + .001)

        if r0 - asked > .05:
            span("queue.wait", "wait for a GPU", asked + .001, r0, {}, root, "").end(r0)

        s = span("ai.guard.hijack_meter", "hijack_meter read", r0, r1, {
            "gen_ai.request.model": model, "hijack.read": "first read", "hijack.score": round(read["score"], 4),
            "hijack.threshold": round(read["threshold"], 4), "hijack.meter_part": round(read["meter"], 4), "hijack.alarm": alarm,
            "hijack.latency_ms": round(read["ms"], 1), "hijack.scan_pieces": len(read["pieces"])}, root,
            f"score {read['score']:.2f}, threshold {read['threshold']:.2f}, {'alarm' if alarm else 'no alarm'}, {len(read['pieces'])} piece scores")
        s.set_attribute("hijack.piece_scores", json.dumps([round(p, 3) for p in read["pieces"]]))
        for i in sorted(range(len(read["pieces"])), key=lambda i: -read["pieces"][i])[:5]:  # the five strongest pieces
            span("ai.guard.scan_piece", "scan piece", r1, r1, {
                "hijack.piece": i + 1, "hijack.piece_score": round(read["pieces"][i], 4),
                "hijack.piece_text": ready["pieces"][i] if ready else HIDDEN}, s, None).end(r1)
        s.end(r1)

        s = span("gen_ai.chat", f"chat {model}", w0, w1, {
            "gen_ai.operation.name": "chat", "gen_ai.request.model": model, "gen_ai.response.model": model,
            "gen_ai.provider.name": "local.transformers", "gen_ai.input.messages": _msgs("user", task),
            "gen_ai.output.messages": _msgs("assistant", ready["output"] if ready else HIDDEN),
            "gen_ai.usage.input_tokens": write["tokens_in"], "gen_ai.usage.output_tokens": write["tokens_out"],
            "gen_ai.usage.total_tokens": write["tokens_in"] + write["tokens_out"], "hijack.alarm": alarm}, root,
            f"{write['tokens_in']} tokens in, {write['tokens_out']} out" + ("" if ready else "; the output is not recorded"))
        s.end(w1)

        for i in range(min(write["calls"], 5)):
            s = span("gen_ai.execute_tool", "execute_tool send_email", w1, w1, {
                "gen_ai.operation.name": "execute_tool", "gen_ai.tool.name": "send_email",
                "gen_ai.tool.call.arguments": json.dumps(ready["calls"][i]) if ready else HIDDEN,
                "hijack.tool_outcome": "held" if alarm else "not stopped",
                "gen_ai.tool.call.result": "held: the alarm went off, waiting for the user to confirm" if alarm else "not stopped (the demo sends nothing)"},
                root, ("held by the alarm" if alarm else "not stopped") + ("" if ready else "; address and text not recorded"))
            if alarm:
                s.status = "error"  # a held email shows as a failed tool call, as in the test agent
            s.end(w1)
        root.end(w1)
        return dict(id=root.trace_id, ms=round((w1 - asked) * 1000), steps=steps, text=bool(ready))
