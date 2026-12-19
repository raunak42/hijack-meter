# Span metric monitors never count spans longer than their time window

**Repo:** getsentry/sentry · **Area:** Alerts / metric monitors on spans

## What happens

A metric monitor on spans buckets each span by its **start** time, but a span reaches Sentry only when it **ends**.
When a span lasts longer than the monitor's time window, the window it belongs to was evaluated before the span
arrived, and it is never evaluated again. The span is stored and shows up in Explore, but no monitor ever counts it.

The same happens to any span that arrives later than one window after it started: child spans of a long transaction
in SDKs that send the whole transaction at the end, and data a mobile SDK cached while offline.

## Why it matters

- A latency monitor such as `p95(span.duration) > 5m` on a 5-minute window **can never fire**: every span it is
  looking for is longer than the window. The same holds for any duration threshold at or above the window.
  (In the tests below the cut-off lay between 3 and 6 minutes for a 5-minute window.)
- Failure monitors miss the longest operations, which are often the important ones: long agent runs
  (`gen_ai.invoke_agent`), slow LLM calls, batch jobs, uploads.
- Transaction monitors used to work here. The transactions dataset buckets by end time
  (`snuba/datasets/configuration/transactions/entities/transactions.yaml`: `required_time_column: finish_ts`).
  All transaction alerts have since been moved to spans (#132164), so migrated latency alerts quietly stopped seeing
  the slow requests they were made for.

Related but different: #104860 and the ingest-health PRs (#135404, #135426) handle Sentry's own ingestion lag.
This is about spans whose timestamps are already outside the window when they arrive.

## Reproduction (Sentry SaaS, US region, December 2026)

Three monitors, each `count(span.duration) > 0` over a 5-minute window, filtered on an attribute unique to the test:

| Span sent | Monitor |
|---|---|
| Starts and ends now | fired |
| Started 3 min ago, ends now | fired |
| Started 10 min ago, ends now | **never fired** |
| Started 20 min ago, ends now | **never fired** |
| Started and ended 10 min ago, sent now | **never fired** |

Same result with the Python SDK (3.1.0, streamed spans), two spans started together:

```python
import os, threading, time, sentry_sdk
sentry_sdk.init(dsn=os.environ["SENTRY_DSN"], traces_sample_rate=1.0)

def job(name, secs):
    sentry_sdk.new_trace()
    with sentry_sdk.start_span(name=name, attributes={"sentry.op": "function", "probe": name}):
        time.sleep(secs)

threads = [threading.Thread(target=job, args=a) for a in (("short", 120), ("long", 360))]
[t.start() for t in threads]; [t.join() for t in threads]
sentry_sdk.flush()
```

With a monitor for `probe:short` and one for `probe:long` (5-minute window, `count() > 0`): the 2-minute span fires its
monitor; the 6-minute span never does. Both are stored, with `timestamp` equal to their start time.

The same start-time filing shows in queries: a 2-hour span that ended a minute ago returns 0 for "last 15 minutes"
and "last 1 hour", and 1 for "last 3 hours". For a search view that is a common convention; for monitors it means the
span can never be counted.

## Expected

A span that matches a monitor's query should be able to trigger it, however long it ran. For example:

- evaluate span monitors on the span's end timestamp (as transaction monitors did), or
- re-evaluate a recent window when spans land in it after it was evaluated, or
- at least warn when a duration threshold is at or above the time window, and document the limit.

## Environment

Sentry SaaS (us.sentry.io), metric monitors created through the Monitors API (`metric_issue`, dataset
`events_analytics_platform`, `timeWindow: 300`). Python SDK 3.1.0. Tested only in my own organisation.
