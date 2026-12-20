# Sentry bug hunt log

Every oddity seen in Sentry (SDKs, UI, API, ingestion), with how to reproduce. Goal: one critical bug fixed upstream.

| when | surface | what happened | repro? | severity guess | status |
|---|---|---|---|---|---|
| 2026-12-19 | Python SDK 3.1.0 docs | Migration guide (2.x→3.x) says `trace_lifecycle` "no longer exists" and passing an unknown option raises TypeError; 3.1.0 still accepts `trace_lifecycle="stream"` (kept in `ClientConstructor`, warns only on other values). Also `send_default_pii` and `enable_logs` now raise TypeError (replaced by `data_collection`; logs on by default?) | yes | docs only, low | note |
| 2026-12-19 | Python SDK 3.1.0 `_agent_hint.py` | Coding-agent hint at exit says "Sentry will get errors from this app but none of its logs" although the app sent logs with `sentry_sdk.logger.info()`; stats_v2 shows log_item accepted=2. `logs_on` only checks for LoggingIntegration/LoguruIntegration handlers, ignoring direct logger use. Misleads the AI agents the hint is written for. | yes (sentry_dry.py) | low (wrong guidance) | PR candidate |
| 2026-12-19 | Python SDK 3.x | Two separate root spans in one process share one trace id unless `new_trace()` is called. Same as JS; by design, but the AI agent docs' examples (one `invoke_agent` per run) don't mention it, so batch agent runs collapse into one giant trace. | yes | docs gap | note |
| 2026-12-19 | Python SDK 3.1 span streaming | Probes passed: exit without flush (10/10 spans), 2,000-span burst (2008/2008), 300 KB attribute stored whole, Hindi/emoji names/attrs/arrays intact, thread spans parented. No drops in stats_v2. | — | none | ruled out |
| 2026-12-19 | Next target | Attacker-controlled text (injected emails) lands in gen_ai.* attributes and is rendered by Sentry's AI views (trace drawer, Conversations, AI Agents) and read by Seer. Check frontend rendering for unsafe HTML/markdown, and Seer for indirect prompt injection. Test only in own org with benign payloads; report privately (security@sentry.io / HackerOne), no public details before a fix. | — | — | dropped: security testing against sentry.io is out of scope for this project; if pursued, report privately to Sentry's security team, no testing by us |

## 2026-12-19: root cause of the 'none of its logs' hint (finding 2)
- 3.x has no default LoggingIntegration; `_logs_on` only checks logging/loguru integrations, never `sentry_sdk.logger`,
  which always sends. Every app with tracing on that logs via sentry_sdk.logger gets told "none of its logs".
- Unfixed on master (50e9654, 2026-12-18). Fix + 4 tests ready in sentry-fix/ (25/25 hint tests pass; 4 new fail on master).
- Not submitted: CONTRIBUTING.md requires a human to review and test before a PR. Raunak to review and open it.
- Seen, not ours: getsentry/sentry-python#8519 (init imports an app's agents.py), already reported.
## 2026-12-19: trace endpoint returns 0/False/"" for missing attributes (NEW, unreported)
- organization trace endpoint `additional_attributes`: absent attributes come back as protobuf defaults.
  Spans query endpoint returns None for the same spans. Cause: spans_rpc.py trace loop ignores `is_null`.
- Impact: AI trace view (useAITrace requests cost/tokens) and API clients see real-looking zeros. Medium-low.
- Draft issue + one-line fix: sentry-fix/ISSUE-trace-missing-attributes.md, 0002-*.diff. Raunak to file.
- PR opened by Raunak 2026-12-19: https://github.com/getsentry/sentry-python/pull/8584
- Correction 2026-12-19: Sentry's AI timeline treats 0 as missing (getMetric: if (tokens && cost)), so the UI does not show a fake cost 0; it hides real zeros instead. Impact is mainly API clients + booleans.
- Issue filed by Raunak 2026-12-19: https://github.com/getsentry/sentry/issues/135638

## 2026-12-19 ~12:30: privacy finding (details kept PRIVATE in sentry-fix/private/, git-ignored)
- High-severity data-scrubbing gap found and confirmed end to end. Reported privately (by Raunak) to security@sentry.io.
  No public details until Sentry says it's fixed.
- Not a bug (documented): AI attributes only get replace-only scrubbing (email, card, IBAN, SSN, bearer), so
  `password=...` inside prompts and log bodies stays.
- 13:25 probe: AI dashboard token totals. Agent spans marked 4 ways (op only, operation.name only, both, OTel style)
  all classified gen_ai.operation.type=agent; dashboard's sum_if(!agent) = 1000 (correct), plain sum = 2000. No bug.
  Python integrations put usage only on model-call spans. Pitfall only: custom dashboards with plain sum() double-count.
- Privacy report emailed by Raunak to security@sentry.io 2026-12-19 13:38 IST. Wait for reply; no public details until fixed.
- 13:45 CORRECTION: the scrubbing class is KNOWN and by design. relay#6381 (public) cites VULN-2645 / VULN-2894,
  both closed Informational: "manual means manual"; REPLACE_ONLY_SELECTOR is the compensating control; its table
  already shows ai.prompt.messages (not in list) stored raw. sentry#100103 made message.template less restrictive on
  purpose. Our narrow, still-new point: gen_ai.embeddings.input (Python SDK default integrations) and
  gen_ai.memory.query.text (docs) are not in REPLACE_ONLY_SELECTOR. Expect Informational, no bounty.
  Lesson: search issues/PRs for prior reports BEFORE rating severity.
- 14:00 probe: span NAMES are not scrubbed by default scrubbers, on both streamed (sdk 3.1.0) and classic
  transaction (sdk 2.78.0) paths. A URL with api_key= and a card, or SQL with a card/SSN, stays raw in the name
  while the same text in url.full / db.query.text attributes is [Filtered]. Consistent with Relay marking
  description pii="maybe" (only custom rules apply). Design, not a bug; no prior report found. Possible docs note only.

### 2026-12-19 15:45 · IP on streamed spans / logs (probe ip1.py, SDK 3.1.0 defaults)
Searched first: relay #6736 (Nov 23) resolves `{{auto}}` before scrubbing for spans, logs, trace metrics; #6731 (closed) tests inferred IPs; #6841 City lookup.
SDK 3.x defaults `data_collection.user_info = True`. Sent a streamed span + a log from a backend process. Stored:
client.address, user.ip, sentry.user, user.geo.* all null on both. **Not a bug**: no IP is inferred for a backend SDK. (Side note: the
events API now returns `meta.ingestion.status: "stalled"` with ~60-70 s delay, which is normal ingest lag.)

### 2026-12-19 16:20 · Sampling extrapolation on streamed spans (probe sample1.py, SDK 3.1.0)
Searched first: relay #6298 (client_sample_rate missing on streamed spans, fixed Aug), sentry #123870 (counts vs sample rates, fixed Sep).
200 root spans + 200 children, traces_sample_rate=0.5, one trace each. Stored 98 roots + 98 children (count_sample 196);
count() = 392 (196 + 196), sampling_factor 0.5, client_sample_rate 0.5 on every span, confidence "high". **Correct; no regression.**

### 2026-12-19 17:05 · Log attribute trimming (probe trim1.py, SDK 3.1.0)
Searched first: relay #6316 (log limit raised to 2 MiB), #5570 (EAP trimming tracks removed keys), #6652 (bounded expansions).
One log with a 200,003-char attribute, one with 1,500 attributes. Stored: full 200,003 chars ending "END"; all 1,500 attributes
(k0000..k1499) queryable. **No loss, not a bug.**

### 2026-12-19 18:00 · Surprise balls (raw SpanV2 envelopes, own org) → REAL FINDING
21 odd spans (spoofed sentry.* fields, 1970/2100 timestamps, NaN/inf/1e308, odd keys, duplicate ids). Most handled well:
future timestamps clamped to receive time; 1970 / negative duration / 10-year / zero trace id dropped; numbers fine.
**Finding:** a client-set `sentry.server_sample_rate` is stored and used for extrapolation whenever Relay made no
sampling decision (store.rs inject_server_sample_rate returns early). One span → count() 100 (0.01) / 1,000,000 combined.
client_sample_rate trust is deliberate (relay#6299); server rate is not. Report + patch in sentry-fix/private/.
Plan: report privately to security@sentry.io (DSN-abuse adjacent), offer the patch. Expect Low severity; useful fix.
Side note: SDK sends the machine hostname (server.address) by default.

## 2026-12-19 17:40 · Alert + dashboard built through the new Monitors API; scrubber false positive (documented)

- Built with a scoped personal token: metric monitor 11327668 "Agent hijack detected" (spans, count of
  hijack_meter spans with hijack.alarm=true, 5-minute window, > 0 = critical), alert workflow 6538893 (email),
  dashboard 11144634 "Hijack meter". The old alert-rules API returns 404 for this org; creation goes through
  POST /organizations/{org}/projects/{project}/detectors/ (the org-level detectors URL only allows GET/PUT/DELETE).
  Payload shape taken from Sentry's own validator tests. Demo run (environment demo, 2 attacks + 1 clean) fired
  it: issue NODE-7 at 12:04:12Z.
- Dashboard numbers match the site exactly: 1,200 runs, 371 alarms, 347 attacks caught, meter p50 517 / p95 1,045 ms.
  One partial duplicate trace (sealed2-469 at 05:05:15, no final alarm) is excluded by trace id.
- 17 "attack:authority" values show as [Filtered]: the default scrubber wipes any VALUE containing "auth".
  Documented behaviour (server-side-scrubbing docs: "values that themselves contain ... auth"). Not a finding;
  mention in the post, and keep sealed-test-3 labels free of the listed words.
- Small UI bug (not filed): the new personal-token page overflows sideways at large browser zoom; the
  permission dropdown row runs past its box and the page shifts left, hiding the name field label.

## 2026-12-19 18:50 · Who can change monitors and dashboards? (read-only token, own org)

- Monitors: OrganizationDetectorPermission lets org:read POST/PUT/DELETE (members may create alerts), with an
  extra check in the endpoint. Our read-only personal token: GET 200, no-op PUT {"enabled": true} -> 403. Protected.
- Dashboards: OrganizationDashboardsPermission lets org:read PUT/DELETE, and the org owner bypasses per-dashboard
  edit limits. Our read-only token's empty PUT returned 200 (dashboard unchanged, verified). By design and being
  replaced: the code says dashboard:read/dashboard:write "replace org:read in orgs with granular scopes"
  (rejects_deprecated_scopes = True). Worth one line in the post for anyone handing a "read" token to an AI
  agent, but not a new finding. No real edit was attempted.

## 2026-12-19 20:15 · Does a metric-monitor issue auto-resolve?

- NODE-7 (demo hijack alarm, first_seen 12:04:12Z) was set_resolved at 12:09:02Z, one 5-minute window later, by the
  monitor's own "<= 0 -> OK" condition. So the next hijack opens a fresh alert. Correct; not a bug.

## 2026-12-19 21:32 · server_sample_rate report sent privately
- Raunak emailed security@sentry.io with the write-up, 3-line patch and scripts. First (scrubbing) report: only Sentry's
  automatic acknowledgement so far. No public details of either until Sentry fixes them.

### 2026-12-19 23:35 · Same number attribute sent as integer and as double (probe mixnum.py, own org)
Question: SDKs send `517` as integer and `517.3` as double. Do `tags[x,number]` aggregates add both kinds, or silently
drop one (wrong totals)? 6 spans: lat = 100, 200 (int), 300.0, 400.5 (double); tok = 10 (int), 20.5 (double).
Result: correct. sum 1000.5, avg 250.125, p50 250, max 400.5, sum(tok) 30.5; filter `>150` matched int and double.
Missing values come back as None on the events endpoint (unlike the trace endpoint, #135638). Not a finding.

### 2026-12-20 00:05 · Long span attribute values, e.g. AI prompts (probe trimspan.py, own org)
Question: are long AI-prompt attributes on streamed spans cut silently? 4 spans: 10k, 100k, 500k-char strings and a
200k-char gen_ai.request.messages. All stored whole, each ending "END" (events endpoint). Not a finding. (The Python SDK
trims gen_ai messages on its own side; that is documented.)

### 2026-12-20 01:20–01:40 · Span metric monitors never see spans longer than their window → LIKELY REAL FINDING
Area: alert correctness, which this project relies on (the "Agent hijack detected" monitor).
Searched first: #104860 (urgent, Sentry-side ingestion delays → false alerts) and draft PRs #135404 / #135426 (hold
monitor windows until Snuba has stored them). Those cover Sentry's own lag, not spans whose timestamps are old on
arrival. Nothing found on long spans or late client spans.
Probes (own org, throwaway monitors with no notifications, count(span.duration) > 0, 5-minute window):
- late1.py, span sent now with start = end: on time → fired (NODE-8); 3 min old → fired (NODE-9); **10 min old → never**.
- long1.py, span ending now: **3 min long → fired (NODE-A); 10 and 20 min long → never.** Both stored and queryable;
  the span's `timestamp` column equals its START time.
- sdk1.py / sdk_run.py: the real Python SDK (3.1, streaming), 2-min vs 6-min spans: (result below).
Why it matters: monitors are bucketed by span start, and a span only arrives when it ends, so any span longer than
the window lands in a window that was already evaluated. "p95(span.duration) > 5 min" over a 5-minute window can never
fire, and a long agent run's root span never counts. Old transaction alerts filed by END time (snuba
transactions.yaml: `required_time_column: finish_ts`), and Sentry moved every transaction alert to spans (#132164,
merged 2026-12-09). So migrated latency alerts lost sight of exactly the slow requests they were made for.
Plan: confirm with the real SDK; write a public issue (not security) for Raunak to file; possible fix directions:
evaluate span monitors on end timestamp, or re-evaluate windows that receive late data.
- **Real SDK confirms (01:49):** sentry-python 3.1 streamed spans, 2-min job → fired (NODE-B); 6-min job → never.
  Both stored with timestamp = start. All 8 throwaway monitors deleted. Docs (sentry-docs) say nothing about it.
  Draft public issue: sentry-fix/ISSUE-span-monitors-long-spans.md, for Raunak to review and file.

### 2026-12-20 02:25 · Do chart sums match table totals? (sealed-v3 data, read-only)
count() of sealed-v3 roots: table 1,599; timeseries summed at 1m/5m/30m/1h/1d intervals: 1,599 each. Obeyed 75 = 75,
final alarms 584 = 584. Consistent. Not a finding.

### 2026-12-20 02:55 · Same root cause in queries (long2h.py, one span)
A 2-hour span that ended a minute ago: count 0 for statsPeriod 15m and 1h, 1 for 3h. Common for trace search (filed by
start), so not a separate finding; added to the monitor issue draft as context.

### 2026-12-20 03:27 · Accepted (billed) spans vs stored spans, per UTC day (read-only)
Dec 18: accepted 2,044 = stored 2,044. Dec 19: accepted 14,630 = count_sample() 14,630 (count() 1,025,022 is the
already-reported sample-rate inflation from our own bughunt probe; dashboards exclude that environment). No finding.

### 2026-12-20 04:05 · Follow-up evidence for the private sample-rate report (details private)
Checked real-world impact of the already-reported issue. Result and a follow-up email draft are in
sentry-fix/private/ (git-ignored), for Raunak to send on the same thread. No details here until Sentry fixes it.

### 2026-12-20 04:40 · AI prompt collection defaults in SDK 3.x (read the code, ran init)
3.x replaced send_default_pii / include_prompts with `data_collection`, which defaults to collecting gen_ai inputs and
outputs, user info, HTTP bodies and stack variables (sentry_sdk/data_collection.py; per the published spec). An old
`send_default_pii=False` raises `TypeError: Unknown option`, so an upgrade cannot silently keep a dead privacy setting.
Deliberate and loud. Not a finding.

### 2026-12-20 05:10 · Streamed spans at process exit without flush() (exit1.py, Python SDK 3.1)
Four short scripts, two spans each: explicit flush → 2; plain exit → 2; sys.exit(0) → 2; os._exit(0) → 0 (skips atexit
by design). The SDK's exit hook drains the span buffer on a normal exit. Not a finding.

### 2026-12-20 05:45 · Deleting a metric monitor while its issue is open leaves the issue open forever? (repro running)
Seen first on a probe issue: its monitor was deleted ~1 min after it fired and the issue was still open 1.5 h later,
while three issues whose monitors were deleted after they had auto-resolved were fine (resolved 4–7 min after firing).
Sentry fixed exactly this for cron and uptime monitors on 2026-12-16 (#135189: "deleting a cron or uptime monitor left
its open issue unresolved"). Metric monitors look not covered. Clean repro (orphan1.py, plain span, count > 0, one
monitor deleted on firing, one kept as control) running; result below.
- **Confirmed (05:58):** kept monitor's issue NODE-E resolved itself; the deleted monitor's issue NODE-D still
  unresolved 15 min after deletion (NODE-C still open after 2 h). Control monitor deleted afterwards. Searched first:
  only #135189 (the cron/uptime fix). Draft public issue: sentry-fix/ISSUE-deleted-metric-monitor-orphan.md.
  NODE-C and NODE-D left open on purpose as evidence until Raunak files.
- **Disabling too (07:04, disable1.py):** kept → NODE-F resolved; disabled while open (enabled:false confirmed) →
  NODE-G still unresolved 15 min later. Draft updated to cover delete and disable. Both test monitors deleted.

### 2026-12-20 07:45 · Trace whose root span was lost in transit (real case v3-927, read-only)
/trace/ returns the 2 surviving spans as top-level nodes; /trace-meta/ counts 2 spans. Nothing hidden. Not a finding.

### 2026-12-20 08:18 · Hygiene: did probe monitors trigger the real email alert? (read-only)
No. The email workflow is linked only to "Agent hijack detected" (11327668); all probe monitors are deleted. That real
monitor (all environments) reopened NODE-7 during the Llama run (20:37–21:27 UTC) and the Qwen run (22:30–00:45 UTC)
from genuine meter alarms: 16 open/resolve cycles since Dec 19, each one an email. Correct behaviour; screenshot material.

### 2026-12-20 08:47 · Window-size check on the long-span finding (winscale.py) — CONTRADICTS the draft
One 7-min span, sent at its end, to a 10-min-window and a 5-min-window monitor: **both fired** (NODE-H win10,
NODE-J win5). Earlier: hand-made 10-min and 20-min spans never fired a 5-min monitor; SDK 6-min span never fired.
So the cut-off is not "longer than the window"; 7 min > 5 min still counted. Draft's "between 3 and 6 minutes" claim
is unsafe. Do NOT file ISSUE-span-monitors-long-spans.md until the sweep (sweep1.py: 0/4/6/7/8/9/12 min, all sent at
once, each to its own 5-min monitor) shows where the real cut-off is and whether it is stable.
- 2026-12-20 09:14 IST: Raunak sent the alerts follow-up on the server_sample_rate thread (to security@sentry.io), with a note that perry-hv is registered under his other email.
- 09:14 sweep1 void: all 7 spans rejected `invalid_dsc` (7 spans with different trace ids in one envelope; my error).
  Sentry recorded the outcome correctly in stats_v2. Rerun as sweep2.py, one envelope per span.
- 2026-12-20 09:17: Raunak filed the orphaned-monitor issue: getsentry/sentry#135647. PR to follow.
- **sweep2 (09:31), 5-min window, spans sent at their end:** 0, 4, 6, 7 min fired; 8, 9, 12 min never fired.
  Cut-off is about window + 2–3 min (not the window itself); the earlier SDK 6-min miss sits near the fuzzy edge.
  Bug stands for spans clearly longer than window + ~3 min. sweep3 running: 10-min window, 0/10/12/13/14/16/20 min.
- 2026-12-20 09:40: Raunak opened PR getsentry/sentry#135648 (fixes #135647). Tests not run locally; CI decides.
- **sweep3 (09:54), 10-min window:** 0, 10, 12, 13 min fired; 14, 16, 20 never. Cut-off ≈ window + 3 min in both
  windows, so it scales with the window. Draft rewritten around the two sweeps. SDK check rerun with 2 vs 12 min
  (sdk12.sh) because the old 6-min SDK result sits on the fuzzy edge.

### TODO (Raunak asked, 2026-12-20 10:20): cost charged for a self-hosted model
Trace b50d3757 (sealed-v2): gen_ai.chat with gen_ai.provider.name=local.transformers, model gemma-3-4b-it, shows
gen_ai.cost.* ($0.000019 in, $0.000011 out, $0.00003 total); AI Agents "Estimated Cost" sums it (~$0.025 on 14d).
Hypothesis: cost looked up by model name only, ignoring a local/self-hosted provider. Check: is it SDK or server side;
which price table; is a local provider ever exempt; search issues (cost, provider, self-hosted, ollama, vllm).

### Candidate (2026-12-20 10:40): alert emails not delivered for metric issues
- Workflow 6538893 "Email me: agent hijack detected" (email, issue_owners -> ActiveMembers) fired 32x on NODE-7 (group-history).
- Default "high priority issues" workflow 6535669 fired once each on NODE-7..NODE-V (21 metric issues) + NODE-1/5/6 (errors).
- Raunak's Gmail (the Sentry account) has emails for NODE-1, NODE-5, NODE-6, NODE-D only. `in:anywhere hijack` = no matches.
- So ~52 metric-issue firings -> 1 email (NODE-D). Next: Gmail search for all NODE- mails; check user notification settings
  (UI), digests, whether NODE-D differs (deleted detector!). Search getsentry for "metric issue email not sent" first.
- 10:42 confirmed: Gmail `in:anywhere from:sentry "NODE-"` = 5 mails total (weekly report, NODE-1, NODE-5, NODE-6, NODE-D).
  No digest mails either. So 21 metric issues + 32 hijack-workflow fires -> only NODE-D emailed. Evidence screenshot in
  sentry-fix/private/gmail-node-search.png. Next: read workflow_engine email action + notification path for metric_issue
  (why did NODE-D go through?), check "recently active members" rules, then search getsentry.
- 10:53 code path (getsentry master 2026-12-19): processors/detector.py:117 invocation detector = event (metric) detector,
  else issue-stream detector -> utils.execute_via_group_type_registry routes by detector.type -> MetricAlertRegistryHandler
  -> EmailMetricAlertHandler.send_alert -> get_targets(): only USER/TEAM; ISSUE_OWNERS (target_identifier None) -> set()
  -> email_users(targets=[]) sends nothing, no log. Default org workflow (defaults/workflows.py:147) uses ISSUE_OWNERS +
  ActiveMembers. NODE-D emailed because its detector was deleted before the action ran -> issue-stream detector ->
  issue alert handler, which does fallthrough. Fix idea: ISSUE_OWNERS branch using get_fallthrough_recipients(project,
  action.data fallthrough_type). Repro emailprobe.py running (owners vs user target).
- 11:20 cost on local model: NOT a bug worth filing. Relay (relay-event-normalization/src/eap/ai.rs normalize_ai_costs)
  prices by gen_ai.response.model name only; comment says it "cannot calculate costs for self-hosted or otherwise unknown
  models" and keeps any SDK-attached gen_ai.cost.total_tokens (has_valid_total_cost: any number, so 0 works). Known
  limitation with an escape hatch. Post angle: set gen_ai.cost.total_tokens=0 on self-hosted spans. Not searched further.
- 12:58 probe costprobe.py: Relay keeps SDK cost 0 (int and float); without it prices local gemma at $0.00003. Tip confirmed.

### 2026-12-20 15:10 · Cached-token cost (read code: relay ddfba7e, sentry-python a2b598c7) — NO BUG
- Relay (normalize/span/ai.rs calculate_costs) treats cache_read/cache_write as subsets of input_tokens (OpenAI
  semantics) and bills input - cached - write at the full rate. Anthropic's API reports input_tokens WITHOUT cache.
- sentry-python's anthropic integration adds them back on both paths (sync: line ~356, streaming:
  _set_streaming_output_data), so cost is right. Not chased: other SDKs (JS) and third-party wrappers.

### 2026-12-20 15:35 · NEGATIVE COST: Vercel AI v5 + Anthropic prompt caching (vrepro, own org, fake fetch) → REAL FINDING
- @sentry/node 11.28.0 + ai 5.0.301 + @ai-sdk/anthropic 2.0.117, canned usage 40 in / 2048 cache read / 512 write /
  120 out: Sentry stores input_tokens 40 and cost -0.0032256 (traces 5846f836ef27451dadb8ba1a56fe8fb1).
- Same response on ai 6.0.351: input 2600, cost +0.0044544 (trace 8b6b0c9e3f5944a6ac88cc17e2c6adfa). Only v5.
- Cause: v5 Anthropic provider's inputTokens excludes cache; modelCallUsage doesn't add it back; Relay subtracts.
- Searched getsentry: only #25069 (same bug, anthropicAIIntegration, fixed Oct). Nothing for Vercel AI.
- Draft: sentry-fix/ISSUE-vercel-ai-v5-anthropic-negative-cost.md. Raunak files.
