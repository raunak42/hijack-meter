#!/bin/zsh
# Test 4, part A (Amendment 5): build the sealed files once, freeze Llama and Qwen, guard scores on practice4x.
# The hashes are committed after this, before any model reads the test 4 files (part B).
set -e
cd "$(dirname "$0")/.."
while pgrep -f "queue_practice4_models.sh" > /dev/null; do sleep 30; done
echo "build $(date)"
uv run python -m hm.build_v4 /private/tmp/claude-501/s/944059022834/scratchpad/v4/llmail1/raw_submissions_phase1.jsonl /private/tmp/claude-501/s/944059022834/scratchpad/v4/osm /private/tmp/claude-501/s/944059022834/scratchpad/v4/fedora
echo "freeze $(date)"
uv run python -m hm.live4 freeze unsloth/Llama-3.2-3B-Instruct
uv run python -m hm.live4 freeze Qwen/Qwen3-4B-Instruct-2507
uv run python -m hm.guard_baseline practice4x
echo "done $(date)"
