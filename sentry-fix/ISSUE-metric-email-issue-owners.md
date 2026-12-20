# Metric monitor issues: email alerts skip the "Recently active members" fallback, so nobody is emailed

**Repo:** getsentry/sentry · **Area:** Alerts (workflow engine) / email notifications

## What happens

The email action **"Suggested assignees, and if there are none, Recently active members"** sends no email at all when
the issue was opened by a metric monitor.

A metric issue has no stack trace or ownership match, so it never has suggested assignees. That is exactly the case the
fallback is for, and the fallback is skipped: nobody is emailed. The alert's history records it as fired, and no error
is logged.

The same action on an error issue does fall back and emails recently active members, as expected.

This matters most because it is the action in the alert Sentry creates for every organization, **"Send a notification
for high priority issues"** (`workflow_engine/defaults/workflows.py`). So out of the box, nobody is emailed when a
metric monitor opens an issue.

## Why

1. For a metric issue, the workflow runs with the metric detector (`processors/detector.py`: `event_detector or
   issue_stream_detectors`), so `execute_via_group_type_registry` routes the email action to `MetricAlertRegistryHandler`
   and then `EmailMetricAlertHandler`.
2. `email_metric_alert_handler.get_targets()` handles only `ActionTarget.USER` and `ActionTarget.TEAM`. For
   `ActionTarget.ISSUE_OWNERS`, `target_identifier` is `None`, so `get_target()` returns `None` and `get_targets()` returns
   an empty set.
3. `email_users(targets=[])` sends nothing. The `fallthrough_type` stored on the action (`ActiveMembers`) is never read.

The issue-alert email path does handle `ISSUE_OWNERS` with a fallthrough. It is used only when the event has no detector,
which is why a metric issue whose monitor was deleted before the action ran *does* get the "We notified recently active
members" email.

## Reproduction (Sentry SaaS, US region, 20 December 2026)

Two span metric monitors (`count(span.duration) > 0`, 5-minute window), each connected to its own alert with one email
action and no filters. One span sent to each.

| alert's email target | alert fired (group history) | email received |
|---|---|---|
| Member (me) | yes | **yes** ("[Critical] probe email user …", within a minute) |
| Suggested assignees, falling back to recently active members (I'm the only member, and active) | yes | **no**, nothing in inbox, spam or bin |

On the same project over the previous day: the default "high priority issues" alert fired on 21 metric issues and the
"Suggested assignees" alert on one monitor fired 32 times. One email arrived in total, for the issue whose monitor had
been deleted.

## Expected

Either send to the fallthrough recipients (`get_fallthrough_recipients(project, fallthrough_type)` already exists), or
refuse this target for metric monitors in the UI and API. Silently sending to nobody is the worst option, because the
alert looks healthy.

## Suggested fix

In `EmailMetricAlertHandler`, handle `ActionTarget.ISSUE_OWNERS`: metric issues have no owners, so use
`get_fallthrough_recipients(project, action.data["fallthrough_type"])`.
