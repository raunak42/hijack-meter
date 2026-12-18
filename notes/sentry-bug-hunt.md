# Sentry bug hunt log

Every oddity seen in Sentry (SDKs, UI, API, ingestion), with how to reproduce. Goal: one critical bug fixed upstream.

| when | surface | what happened | repro? | severity guess | status |
|---|---|---|---|---|---|
| 2026-12-19 | Python SDK 3.1.0 docs | Migration guide (2.x→3.x) says `trace_lifecycle` "no longer exists" and passing an unknown option raises TypeError; 3.1.0 still accepts `trace_lifecycle="stream"` (kept in `ClientConstructor`, warns only on other values). Also `send_default_pii` and `enable_logs` now raise TypeError (replaced by `data_collection`; logs on by default?) | yes | docs only, low | note |
| 2026-12-19 | Python SDK 3.1.0 `_agent_hint.py` | Coding-agent hint at exit says "Sentry will get errors from this app but none of its logs" although the app sent logs with `sentry_sdk.logger.info()`; stats_v2 shows log_item accepted=2. `logs_on` only checks for LoggingIntegration/LoguruIntegration handlers, ignoring direct logger use. Misleads the AI agents the hint is written for. | yes (sentry_dry.py) | low (wrong guidance) | PR candidate |
| 2026-12-19 | Python SDK 3.x | Two separate root spans in one process share one trace id unless `new_trace()` is called. Same as JS; by design, but the AI agent docs' examples (one `invoke_agent` per run) don't mention it, so batch agent runs collapse into one giant trace. | yes | docs gap | note |
