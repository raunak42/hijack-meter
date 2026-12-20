# Email alerts to "Suggested assignees" send nothing when the issue comes from a metric monitor

**Repo:** getsentry/sentry · **Area:** Alerts (workflow engine) / email notifications

## What happens

An alert whose action is **Email → Suggested assignees (fall back to recently active members)** never sends an email for
issues created by a metric monitor. The alert's history records it as fired, and no error is logged.

This is the action used by the alert Sentry creates for every organization, **"Send a notification for high priority
issues"** (`workflow_engine/defaults/workflows.py`). So by default, nobody is emailed when a metric monitor opens an issue.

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
| Suggested assignees → recently active members (I'm the only member) | yes | **no**, nothing in inbox, spam or bin |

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
