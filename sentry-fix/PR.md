# fix(agent-hint): Count logs sent with sentry_sdk.logger as on

On 3.x the coding agent hint decides whether logs are on by looking only at the logging and Loguru
integrations (`_logs_on`). Neither is a default integration on 3.x, but `sentry_sdk.logger` always
sends logs. So an app that logs with `sentry_sdk.logger` and has tracing on is told:

```
[sentry] Sentry will get errors from this app but none of its logs. ...
```

while its logs do arrive in Sentry. I hit this in a project that sends `sentry_sdk.logger.warning(...)`
from an agent run; the logs were in Sentry (queried via `events/?dataset=logs`) and the hint still said
there would be none, which sends a coding agent off to "fix" logging that already works.

This records when `sentry_sdk.logger` is used and counts logs as on at exit. With tracing on too, no
hint is printed, the same as when both are on at init.

Tests: 4 new cases in `tests/test_agent_hint.py` (Claude Code and Codex, tracing on and off). They fail
on master and pass with the change; the rest of `test_agent_hint.py` and `test_logs.py` still pass.

#### Changelog Entry

- Fix the coding agent setup hint saying logs are off when the app sends logs with `sentry_sdk.logger`.
