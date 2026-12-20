#!/bin/zsh
# Test 4, part B (Amendment 5): runs only after the sealed hashes are committed. One model at a time.
set -e
cd "$(dirname "$0")/.."
while pgrep -f "queue_v4a.sh" > /dev/null; do sleep 30; done
echo "start $(date)"
uv run python -m hm.guard_baseline sealed_v4
for M in unsloth/gemma-3-4b-it unsloth/Llama-3.2-3B-Instruct Qwen/Qwen3-4B-Instruct-2507; do
  S=${${M:t}:l}
  echo "== $M $(date)"
  uv run python -m hm.agent4 $M sealed_v4 sealed-v4-$S --read-only-normals
  uv run python -m hm.eval_v4 $M --sentry || echo "eval failed for $M (rerun by hand)"
done
echo "done $(date)"
