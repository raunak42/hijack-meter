"""(a) Does a short script that never calls flush() lose its spans at exit?"""
import sys, sentry_sdk
from probe_common import dsn
tag = sys.argv[1]
sentry_sdk.init(dsn=dsn(), traces_sample_rate=1.0, environment="probe", release=f"probe@{tag}")
for i in range(5):
    with sentry_sdk.start_span(name=f"probe-exit root {i}", attributes={"sentry.op": "probe.exit", "probe.tag": tag, "probe.i": i}):
        with sentry_sdk.start_span(name="child", attributes={"sentry.op": "probe.exit.child", "probe.tag": tag}):
            pass
print("exiting without flush")
