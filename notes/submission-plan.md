# Submission plan (written 2026-12-19, deadline Dec 27 11:59 PM PST, aim to publish Dec 24–25)

Where we stand: substance is top 2–3 of ~350 entries (no one else reads model internals, runs sealed
pre-registered tests, or uses real contest attacks; most Sentry fixes). Odds of a prize ~1 in 3. The post decides it.

Closest competitors (re-check before publishing):
- WalletGuard: found a Sentry cost-pricing bug (7.1x), Sentry fix PR, **live demo with no login**.
- "Three models, one coding agent, 180 traced runs": careful experiment, 2 sentry-sdk bugs.
- "Adding retries made my agent worse, 19 models": rigour + story.
- "The tool said evidence incomplete": top reactions (49), sharp simple story.

## Must fix (the risks)

1. **Sentry at the centre, not bolted on.** Tell the post through what Sentry showed and does:
   - traces caught the gap between alarm and obey (case by case, in sealed-v3 traces);
   - the hijack alert pages you (NODE-7 demo), the dashboard counts every number;
   - headline numbers are counted from traces, not from my logs;
   - the fixes and reports we sent to Sentry.
2. **Judges can't open private traces.** Strong screenshots (alert email, NODE-7 issue, dashboard, one
   alarmed trace waterfall; filter out env `bughunt`), plus the site's own trace viewer from exported trace
   JSON, clearly labelled. Consider a no-login live demo page (replays already exist on the site).
3. **Readable in 60 seconds.** Open the post with one picture/GIF: attack email -> alarm -> Sentry alert.
   Plain words first; details on the site.
4. **Frame the miss as honesty, not failure.** "Caught 93% of 600 real attacks (text tools: 10–15%); flagged
   2.5% of normal mail vs our pre-set 2% limit, so by our own rule a miss; the alarm line needs per-customer
   setting." Miss stated up front, strengths right after.
5. **Post early** (Dec 24–25) so it can gather reactions.

## Work queue

| when | task |
|---|---|
| Dec 19–20 night | sealed v3 behaviour run finishes (obeyed + caught-among-obeyed); beyond-email test (code, tables) runs |
| Dec 20 | publish sealed v3 + beyond files; site: test 3 section (miss up front), beyond-email results, use-cases section |
| Dec 20–21 | Sentry screenshots; export sealed-v3 traces for the site viewer; 60-second demo GIF (alert firing) |
| Dec 22–24 | write the DEV post (Sentry-centred, opens with the GIF); "built with Claude Code" OK, no employer plan talk |
| Dec 24 | check every number against its source (results json, Sentry queries) |
| Dec 24–25 | publish with #sentrychallenge; Raunak reads cheat sheet before comments come in |

## Use cases to pitch (proposals unless tested)

Coding agents (README/issue/comment), web-browsing agents, document Q&A / company knowledge bots, tool and
plugin outputs, agent-to-agent pipelines, general "is the agent still on task?" drift metric in Sentry.
Limits to state: needs open models you run (not GPT/Claude APIs); only email (and the beyond test) measured.

## Ongoing

- Sentry bug hunt every tick (useful findings only; search prior reports first).
- Watch PR getsentry/sentry-python#8584, issue getsentry/sentry#135638, and two private security reports
  (scrubbing; server_sample_rate, sent 2026-12-19). No public details of private reports until fixed.
- Optional for Raunak: one-page cheat sheet (10 likely questions + answers).
- After Dec 27: decide on an arXiv preprint. Delete the read/write Sentry token.

## 2026-12-20 00:55 · Llama + Qwen added (Raunak: "after gemma you can do those two models one after the other")
- Amendment 4 committed (f69fc69) before any run: Llama 3.2 3B (layers 7/11/14, scan +18) and Qwen3 4B 2507
  (10/14/18, scan +23); sealed v3 only; behaviour on the 600 attacks; Sentry envs sealed-v3-<model>.
- Queue `runs/queue_models.sh` (log runs/queue_models.log) waits for the Gemma queues; ~5–6 h per model.
- Check after the run: Gemma's final v3 report still 559/600, 25/1000 (the code changes must not move it).
