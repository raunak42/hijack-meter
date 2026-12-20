# Span metric monitors never count spans that run a few minutes longer than their time window

**Repo:** getsentry/sentry · **Area:** Alerts / metric monitors on spans

## What happens

A metric monitor on spans buckets each span by its **start** time, but a span reaches Sentry only when it **ends**.
When a span lasts longer than the monitor's time window (plus a grace period of about 3 minutes, measured below), the
windows it belongs to were all evaluated before the span arrived, and they are never evaluated again. The span is
stored and shows up in Explore, but no monitor ever counts it.

The same happens to any span that arrives later than one window after it started: child spans of a long transaction
in SDKs that send the whole transaction at the end, and data a mobile SDK cached while offline.

## Why it matters

- A latency monitor such as `p95(span.duration) > 10m` on a 5-minute window **can never fire**: every span it is
  looking for is longer than the window plus the grace period. The same holds for any duration threshold above
  roughly window + 3 minutes.
- Failure monitors miss the longest operations, which are often the important ones: long agent runs
  (`gen_ai.invoke_agent`), slow LLM calls, batch jobs, uploads.
- Transaction monitors used to work here. The transactions dataset buckets by end time
  (`snuba/datasets/configuration/transactions/entities/transactions.yaml`: `required_time_column: finish_ts`).
  All transaction alerts have since been moved to spans (#132164), so migrated latency alerts quietly stopped seeing
  the slow requests they were made for.

Related but different: #104860 and the ingest-health PRs (#135404, #135426) handle Sentry's own ingestion lag.
This is about spans whose timestamps are already outside the window when they arrive.

## Reproduction (Sentry SaaS, US region, 20 December 2026)

For each span length, one metric monitor, `count(span.duration) > 0`, filtered on an attribute unique to that span.
All spans were sent at the same moment, each at its own end time (as an SDK sends a span when it finishes):

| Span length | 5-minute window | 10-minute window |
|---|---|---|
| 0 min | fired | fired |
| 4 min | fired | |
| 6 min | fired | |
| 7 min | fired | |
| 8 min | **never fired** | |
| 9 min | **never fired** | |
| 10 min | | fired |
| 12 min | **never fired** | fired |
| 13 min | | fired |
| 14 min | | **never fired** |
| 16 min | | **never fired** |
| 20 min | | **never fired** |

The cut-off moves with the window: about 3 minutes past it in both cases. All spans are stored, with `timestamp`
equal to their start time. A span that ended 10 minutes before it was sent never fired a 5-minute monitor either.

SDK_RESULT_PENDING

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
