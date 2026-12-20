# Deleting a metric monitor while its issue is open leaves the issue unresolved forever

**Repo:** getsentry/sentry · **Area:** Alerts / metric monitors (workflow engine)

## What happens

When a metric monitor is deleted while it has an open issue, the issue stays unresolved. Nothing can resolve it any
more: the monitor that would have auto-resolved it is gone. It sits in the issue stream as an ongoing alert for a
monitor that no longer exists.

#135189 fixed exactly this for cron and uptime monitors on 2026-12-16 ("deleting a cron or uptime monitor left its
open issue unresolved, because no later check could resolve it"). Metric monitors still behave the old way.

## Reproduction (Sentry SaaS, US region, 2026-12-20)

Two identical metric monitors on spans, `count(span.duration) > 0` over 5 minutes, each matched by its own attribute.
One span sent to each.

| Monitor | What I did | Issue 15 minutes later |
|---|---|---|
| Kept | nothing | resolved by the monitor, about 4 minutes after firing |
| Deleted | deleted it (`DELETE /organizations/{org}/detectors/{id}/`) as soon as its issue opened | **still unresolved** |

A second deleted monitor's issue was still unresolved after 2 hours. Monitors deleted after their issue had already
resolved left nothing behind, so it only happens when the issue is open at the time of deletion.

## Why it matters

- People delete or replace noisy monitors in the middle of an incident; that is when an issue is most likely open.
- The orphan stays in the unresolved stream and in counts of open alerts, and teams have to find and close it by hand.
- Status and monitor drift apart, which #135189 set out to prevent for the other monitor types.

## Expected

Resolve (or close) a metric monitor's open issue when the monitor is deleted, as #135189 now does for cron and
uptime monitors. Disabling a metric monitor may need the same, as it did for crons.

## Environment

Sentry SaaS (us.sentry.io). Monitors created and deleted through the Monitors API (`metric_issue`, dataset
`events_analytics_platform`). Tested only in my own organisation.
