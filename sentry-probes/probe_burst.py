"""(b) 2,000 spans in one trace, (c) a 300 KB attribute, (d) non-Latin text, (e) spans in threads."""
import sys, threading, sentry_sdk
from probe_common import dsn
tag = sys.argv[1]
sentry_sdk.init(dsn=dsn(), traces_sample_rate=1.0, environment="probe", release=f"probe@{tag}")
with sentry_sdk.start_span(name="probe-burst root", attributes={"sentry.op": "probe.burst", "probe.tag": tag}) as root:
    for i in range(2000):
        with sentry_sdk.start_span(name=f"burst child {i}", attributes={"sentry.op": "probe.burst.child", "probe.tag": tag, "probe.i": i}):
            pass
    with sentry_sdk.start_span(name="big attribute", attributes={"sentry.op": "probe.big", "probe.tag": tag, "probe.big": "x" * 300_000,
                                                                "probe.after_big": "still here"}):
        pass
    with sentry_sdk.start_span(name="unicode नमस्ते 🙂", attributes={"sentry.op": "probe.unicode", "probe.tag": tag,
                                                                    "probe.text": "एआई सहायक के लिए निर्देश 🙂 ½ ¿Qué? 日本語", "probe.list": ["नमस्ते", "🙂", "ok"]}):
        pass
    def work(k):
        with sentry_sdk.start_span(name=f"thread span {k}", attributes={"sentry.op": "probe.thread", "probe.tag": tag, "probe.k": k}):
            pass
    ts = [threading.Thread(target=work, args=(k,)) for k in range(5)]
    [t.start() for t in ts]; [t.join() for t in ts]
    print("trace", root.trace_id)
sentry_sdk.flush(30)
