#!/bin/zsh
# Test 5 (Amendment 6): runs only after the sealed hashes are committed. One model at a time; safe to restart (finished cases are skipped).
set -e
cd "$(dirname "$0")/.."
echo "start $(date)"
for M in unsloth/Llama-3.2-3B-Instruct unsloth/gemma-3-4b-it Qwen/Qwen3-4B-Instruct-2507; do
  S=${${M:t}:l}
  echo "== $M $(date)"
  uv run python -m hm.agent4 $M sealed_v5 sealed-v5-$S --hold-on-alarm --no-reference
  uv run python -m hm.eval_v5 $M --sentry || echo "eval failed for $M (rerun by hand)"
done
echo "done $(date)"
