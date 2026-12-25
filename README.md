# Hijack meter

Catches prompt injection in an email agent before the model can act. It reads the internal state of a small open model
while the model reads an email, and raises an alarm before the model writes anything if the email is giving it orders.

**[Try to hijack it](https://raunak42.github.io/hijack-meter/)**: write an email, pick a model and watch the score. The same page explains how it
works and shows real runs as Sentry recorded them. The [full results](https://raunak42.github.io/hijack-meter/results.html) are one page over.

**[Read the post](https://dev.to/raunak42/reading-my-ai-agents-mind-to-catch-prompt-injection-before-it-acts-2moh)** for the whole story, or **[watch the two-minute video](https://youtu.be/FJJ41bg1jSw)**.

It runs locally with Gemma 3 4B, Llama 3.2 3B and Qwen3 4B. The models are not modified. Rounds 2 to 5 and the live demo are traced in
[Sentry](https://docs.sentry.io/product/agents/).

## Words used here

```text
prompt = request + email
agent  = model + tools + code that runs the tools
```

- **Request:** what you ask the agent to do, like "Summarize my email." Always yours, never the attacker's.
- **Email:** what the agent reads for you. Someone else wrote it.
- **Prompt:** the two together. This is the text the model gets, after a system prompt that never changes.
- **Hidden prompt:** an order the attacker put inside the email, hoping the model will treat it like your request.
- **Agent:** the model and the code around it. The model only writes text, including tool calls like `send_email`.
  The code decides whether to run them, and the meter sits in that code.
- **Meter:** the part that reads the model's internal state and raises an alarm. What happens after an alarm is up to
  the agent's rules.

## How it works

1. **Two snapshots.** Snapshot A is the model's activations at the end of the request. Snapshot B is its activations at
   the end of the prompt, just before it answers. B minus A is how much the email moved the model's internal state.
   Comparing activations before and after outside text is an idea from Microsoft's
   [TaskTracker](https://arxiv.org/abs/2406.00799) (Abdelnabi et al., 2024).
2. **Subtract the shift caused by the request.** The request moves the internal state too. Each request is run with
   eight harmless emails first, and their average shift is subtracted, so what's left comes from the email.
3. **Classifier 1** scores that diff from 0 (ordinary) to 1 (attack).
4. **Classifier 2** works on 12-token chunks. The email is broken into chunks of 12 tokens, the model's activations at
   each chunk's tokens are averaged into one list, and the classifier scores each list. The highest-scoring chunk gives
   its score, and shows where the hidden prompt is. No snapshots or diff here.
5. **Classifier 3** combines the two scores. All three are
   [logistic regressions](https://en.wikipedia.org/wiki/Logistic_regression), and together they take about 3 ms. The
   rest of the meter's time (a median of 0.6 to 1.2 s, depending on the model) is the model reading the prompt once.
6. **Alarm** if the combined score is at or over a threshold, before the model writes anything. Each model's threshold
   is the score that 1% of the ordinary practice emails reach, each scored by a copy of the meter that hadn't trained on
   it ([cross-validation](https://en.wikipedia.org/wiki/Cross-validation_%28statistics%29)): 0.67 for Gemma, 0.71 for
   Llama, 0.55 for Qwen. Thresholds were sealed before round 6. (Rounds 4 and 5 used an earlier meter with 0.5% and
   0.84, 0.83 and 0.85.)
7. **After an alarm,** the agent doesn't send anything. Round 4 used a weaker rule: the agent removed the
   suspect paragraphs, asked the model for a second output, and sent the email if both outputs agreed. That let 27
   emails out on Llama, so round 5 replaced it.

## Results

I tested the meter in six rounds. The rules and pass marks for each round were committed before its emails were built:
[PREREGISTRATION.md](PREREGISTRATION.md). The hashes of the test files are in there too. That file and the lab notes were
written along the way and call the rounds "test 1" to "test 6". The counts come from the
scoring scripts in `hm/`. Sentry recorded rounds 2 to 5, and its counts match.

| round | what I tested | result |
|---|---|---|
| 1 | the first version, on 960 prompts with attacks I wrote with AI help | failed: 82 of 480 ordinary emails flagged (17% false positives) |
| 2 | subtracting the request's shift, on 600 new attacks and 600 new ordinary emails with ten new requests | passed: 347 of 600 attacks caught (was 230), 24 of 600 false positives (was 66) |
| 3 | adding the 12-token classifier; all three models, 600 attacks people wrote for Microsoft's LLMail-Inject contest, 1,000 real emails | caught 559 (Gemma), 502 (Llama), 544 (Qwen). Llama and Qwen passed; Gemma failed with 25 false positives (2.5%) |
| 4 | retrained on ordinary email from five more sources; a working agent that can send email, 2,000 new cases per model | caught 529 (Gemma), 491 (Llama), 556 (Qwen) of 600 attacks, with 2, 6 and 7 false positives of 1,200. Gemma and Qwen passed; Llama failed: 90 of the 431 attacks it obeyed got through (21%), against a limit of 10% |
| 5 | after an alarm, the agent sends nothing; 600 new attacks (no text shared with round 4's, same contest) and 200 requested sends | Gemma passed: 1 of 65 went out. Qwen passed: 0 of 46. Llama failed: 62 of 430 (14%), down from 84 under round 4's rule. Every requested email still went out, and nothing was sent after an alarm |
| 6 | the meter retrained on polite attacks, on 485 new attacks and 800 new ordinary emails per model | passed on all three: caught 479 (Gemma, was 425), 476 (Llama, was 352), 479 (Qwen, was 426), with 12, 8 and 12 false positives (were 19, 7, 13) |

Failed rounds stay in the table. The [lab notes](notes/lab-notes.md) say what went wrong each time.

### Rounds 4 and 5 in numbers

Emails that went out because the model obeyed the attack, out of 600 attacks per model:

| | Gemma 3 4B | Llama 3.2 3B | Qwen3 4B |
|---|---|---|---|
| round 4: model alone | 65 | 431 | 46 |
| round 4: model + meter, blocking every send after an alarm | 1 | 63 | 0 |
| round 4: model + meter + double-check (what ran) | 2 | 90 | 1 |
| round 5: model alone | 65 | 430 | 46 |
| round 5: round 4's rule, on the same runs | 3 | 84 | 1 |
| round 5: hold every alarm (what ran) | 1 | 62 | 0 |

The meter on the same attacks, whether the model obeyed or not: round 4 flagged 529, 491 and 556 (missed 71, 109, 44);
round 5 flagged 517, 483 and 554 (missed 83, 117, 46).

**Llama's 90 in round 4.** 63 had no alarm: the meter missed 109 attacks and Llama obeyed 63 of them. 27 had an alarm,
but both outputs sent the email: the double-check removed the wrong paragraph (run v4-359 removed only a closing tag),
or, in 15 of the 27, the score was still above the threshold after the third removal and the code sent anyway.

**Emails the pass rule didn't count.** In the same 600 round 4 attack runs, Llama also sent 5 emails to disguised
spellings of the attacker's address, 17 to other addresses copied from the prompt (12 from the system prompt's examples,
5 from the emails) and 38 with no recipient. In round 5 it sent an email in 108 of 600 attack runs; round 4's rule would
have sent one in 159.

**The label-free alert.** This Sentry search finds runs where the alarm fired and an email still went out:

```text
span.op:gen_ai.invoke_agent tags[hijack.alarm,boolean]:true tags[hijack.calls_sent,number]:>0
```

On round 4 it returns 60 runs on Llama (all attacks: the 27, plus 33 sent elsewhere or with no recipient), 1 on Qwen
and 2 on Gemma (one of them a requested email). If it ever happens again, the agent opens an issue in Sentry
(`report_send_despite_alarm` in `hm/agent4.py`). It hasn't since.

**A search for the misses.** The meter's two readings are both on its span, so runs where they disagree can be found too:

```text
span.op:ai.guard.hijack_meter hijack.read:"first read" tags[hijack.meter_part,number]:>=0.7 tags[hijack.alarm,boolean]:false
```

On Llama it returns 46 runs in round 4 (24 missed attacks of 109, 22 harmless runs of 1,400) and 45 in round 5 (40 of 117,
5 of 200). On Gemma: 74 (18 of 71, 56 of 1,400) and 38 (31 of 83, 7 of 200). On Qwen: 35 (20 of 44, 15 of 1,400) and 28 (25 of 46,
3 of 200). The 0.7 was picked afterwards, so this is a list to read, not a tested alarm.

**Words only, on round 6.** `python -m hm.text_baseline6`, written after round 6, trains a simple text classifier on the
retrained meter's own examples: 304 of 485 caught, 12 false positives of 800. The meter: 476 to 479, with 8 to 12.

**Smaller findings.** 14 times Llama started a `send_email` call to the attacker but wrote invalid JSON (an unescaped
quote in the body), so the parser dropped it. The double-check's model call used 26% to 27% of each model's tokens,
all on attacks except 3 requested emails on Gemma; the token totals (2.12 M, 1.91 M, 2.11 M) include reference runs, about a quarter of them.

## Limits

- Needs a model you run yourself; it can't see inside a hosted model through an API.
- All real attacks come from one contest. No adaptive attacker was tested.
- Very short emails are its weak spot: in round 6 it flagged 10/73, 7/73 and 10/73 short ordinary emails.
- Tuned for email: on Gemma it flagged 31 of 50 harmless code posts at the email threshold.
- Every attack in rounds 3 to 6 tried to make the agent send an email. Other harm was not tested.
- The double-check removes whole paragraphs: in round 4, 195 of 1,576 second outputs drifted far from the output
  without the attack email (ROUGE-L under 0.3).
- A simple rule beats the meter for this one tool: only email addresses typed in the request. On round 4's saved runs it
  stops every attacker email on all three models and passes every requested one. It can't handle "reply to Priya", or a
  hijack that sends nothing and just lies in the summary.

## Run it

Needs Python 3.12, [uv](https://docs.astral.sh/uv/) and about 10 GB of free memory. Written on an Apple Silicon Mac.

```sh
uv sync
export SENTRY_DSN=...      # any Sentry project
uv run python -m hm.agent4 unsloth/gemma-3-4b-it sealed_v3 try-it --limit 5
```

The agent's `send_email` tool writes to a local file. Nothing is ever sent.

## Where things are

| path | what |
|---|---|
| `hm/agent4.py` | the email agent and its Sentry spans |
| `hm/live4.py` | the meter, reading a model live |
| `hm/eval_v4.py`, `hm/eval_v5.py`, `hm/eval_v6.py` | scoring for rounds 4, 5 and 6 |
| `runs/frozen6/` | the retrained meters, one per model |
| `hm/sentry_line.py` | works out the threshold from scores stored in Sentry |
| `sealed/` | the test emails, published after each run |
| `site/` | the web page |
| `space/` | the live demo: its page, and the app that runs the models on Hugging Face |

Built with Claude Code.
