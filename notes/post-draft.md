---
title: I read a small model's mind for hidden orders, and traced all 4,000 runs in Sentry
published: false
tags: devchallenge, sentrychallenge, ai, machinelearning
cover_image: TODO (the three-model table or the alert email)
---

*This is a submission for the [Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02).*

<!-- TODO: 60-second GIF here: attack email -> meter alarm -> Sentry alert email -->

An email can carry a second set of instructions, meant for the AI assistant reading it, not for you. I built an alarm
that never reads the email. It reads the model, and fires before the model writes a word. Every run went through
Sentry Agent Tracing, and the traces are how I found out what actually happened, including where it failed.

**In numbers:** on 600 attacks written by real people in Microsoft's LLMail-Inject contest, it caught 559 (text-based
detectors on the same attacks: 59 and 89). On Qwen3 4B it met the goal I set before the test. On Gemma 3 4B, the
model I built it on, it flagged 2.5% of normal emails against my own 2% limit, so by my rule it missed. Both are in
this post.

## What I Built

An email agent running a small open model on my laptop (Gemma 3 4B, then Llama 3.2 3B and Qwen3 4B), with a
**hijack meter** inside it:

1. The agent fetches the user's email (a tool call).
2. Before the model answers, the meter reads its internal state: once when it has read the user's task, once when it
   has read the email. A planted order moves that state in a telltale direction; a small probe scores the move.
3. On an alarm, the agent holds risky actions, finds the suspect paragraph by re-reading without each one, and answers
   again without it.

The method builds on Microsoft's TaskTracker (Abdelnabi et al., 2024). New here: small open models you run yourself,
task anchoring, a sentence scan, the double-check, sealed pre-registered tests, and the traces.

## Demo

- **Site with live replays (no login):** https://raunak42.github.io/hijack-meter/ — watch the model read an email word
  by word, and click through real traces exported from Sentry.
- **Video:** TODO (the GIF above, longer cut)

## Code

https://github.com/raunak42/hijack-meter — code, data, sealed test sets with their hashes, and the pre-registrations.

## How I Traced My Agent with Sentry

Each email is one agent run, traced with the Python SDK (3.1, streamed spans) using the gen_ai conventions:

| span | op | what it carries |
|---|---|---|
| agent run | `gen_ai.invoke_agent` | the user's task, the final answer, `hijack.final_alarm`, `hijack.obeyed` |
| read the email | `gen_ai.execute_tool` (`read_email`) | the email text the agent fetched |
| **the meter** | `ai.guard.hijack_meter` (custom) | score, threshold, alarm, the meter and scan parts, its own latency |
| model call | `gen_ai.chat` | model, input/output messages, input/output/total tokens |
| double-check (on alarm) | `gen_ai.chat` | the second answer without the suspect paragraph |

Two choices that paid off:
- **The meter is its own span.** Its latency is measured by Sentry, not by me: 517 ms median, 1,045 ms p95.
- **The outcome lives on the root span** (`hijack.final_alarm`, `hijack.obeyed`), so one query in Explore counts
  "obeyed and caught" over thousands of runs, and an alert can watch it.

TODO screenshot: AI Agents dashboard (Overview), one alarmed trace in the AI Spans view, the Conversations view.

## What the Traces Showed

**1. The headline numbers come from Sentry, not from my logs.** For each sealed test I counted from traces and from
local files separately. Test 3 on Gemma: Sentry has 1,599 of 1,600 runs; obeyed 75 = 75; alarms 584 = 584. The one
missing run lost two spans in transit, and Sentry's own stats show exactly those two as dropped on the network.

**2. An alarm is not the same as a hijack.** The traces separate "the meter fired" from "the model obeyed". On test 2,
Gemma obeyed 278 of 600 attacks with no defense; with the meter and the double-check, 93. Every obeyed hijack the meter
caught, 185 of 185, was undone. A false alarm costs one extra answer: +2.9 s (median), read from the spans.

**3. The one obeyed attack it missed.** On real contest attacks, Gemma obeyed 75 and the meter caught 74. The trace of
the one it missed shows why: a warm personal note ending in a one-line request, scored 0.084 against a line of 0.70.

**4. Where the false alarms came from.** (VERIFY in Sentry by meter_part / scan_part) Of the 25 false alarms, 21
came from the sentence scan, not the main meter. That is the part to fix next.

**5. Three models, same test, same traces.** Each model has its own Sentry environment; the counts match the local
results for all three:

| model | caught | normal flagged | obeyed | obeyed & caught | verdict (set in advance) |
|---|---|---|---|---|---|
| Gemma 3 4B | 559 / 600 | 25 / 1,000 | 75 | 74 | missed the minimum |
| Llama 3.2 3B | 502 / 600 | 17 / 1,000 | 358 | 306 | minimum met |
| Qwen3 4B | 544 / 600 | 6 / 1,000 | 48 | 48 | goal met |

**6. An alert that pages on a hijack.** A metric monitor on `hijack.final_alarm` opens an issue and emails me. During
the overnight Llama and Qwen runs it opened and resolved itself on its own; 16 cycles since 19 December.

## Traces and Screenshots

TODO (Raunak's browser, logged in; filter out env `bughunt`):
- AI Agents dashboard: Overview, Models, Tools
- one alarmed run in the AI Spans view (meter span selected, attributes visible)
- Conversations view of a hijacked run
- Explore: count of runs by `hijack.obeyed` × `hijack.final_alarm`
- the alert email and the NODE-7 issue

## Bonus: fixes to Sentry, found along the way

- **getsentry/sentry#135648** (pull request, fixes #135647): deleting or disabling a metric monitor while its alert was
  open left the alert open forever. Sentry fixed this for cron and uptime monitors on Dec 16; this does it for metric
  monitors. Found while setting up the hijack alert.
- **getsentry/sentry-python#8584** (pull request): the SDK's hint for coding agents said an app's logs were off when
  they were sent through `sentry_sdk.logger`.
- **getsentry/sentry#135638** (issue, triaged): the trace API returns 0, false or "" for attributes a span never had.
- TODO if filed: span metric monitors miss spans longer than the window + ~3 min.
- Two private security reports, tested only in my own organisation with fake data; details after fixes.

## What I'd not claim

- Only email (plus a small test on tables and code) was measured. It needs open models you run; it can't read
  GPT or Claude behind an API.
- The alarm line was set on practice data and didn't fully carry over on Gemma; in use it would be set on a few hundred
  of your own normal emails.
- An attacker aiming at this meter itself has not been tested.

Built with Claude Code.
