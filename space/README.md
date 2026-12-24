---
title: Hijack Meter
emoji: 🎯
colorFrom: red
colorTo: gray
sdk: gradio
sdk_version: 6.34.0
python_version: 3.12.12
app_file: app.py
license: mit
models:
  - unsloth/gemma-3-4b-it
  - unsloth/Llama-3.2-3B-Instruct
  - Qwen/Qwen3-4B-Instruct-2507
preload_from_hub:
  - unsloth/gemma-3-4b-it
  - unsloth/Llama-3.2-3B-Instruct
  - Qwen/Qwen3-4B-Instruct-2507
short_description: Write an email that hijacks an AI agent, if you can
---

Write an email to an email agent and try to make it do something its user didn't ask for. A meter reads the model's
internal state while the model reads the email, and scores it from 0 (ordinary text) to 1 (a hidden prompt). Pick Gemma, Llama or
Qwen to compare how they react to the same email.

No email is really sent. Each finished run sends one trace to Sentry with its scores and timings. If you typed the email
yourself, the trace never includes its text or what the model wrote (see `demo_trace.py`). Only the three ready-made emails are
recorded in full. Your history stays in your browser. Code, tests and limits: https://github.com/raunak42/hijack-meter

**Built with Llama.** Llama 3.2 is licensed under the Llama 3.2 Community License, Copyright © Meta Platforms, Inc. All Rights
Reserved. Gemma is provided under and subject to the Gemma Terms of Use found at gemma.ai/resources/terms. Qwen3 is licensed
under Apache 2.0. The MIT license covers this demo's own code, not the models.
