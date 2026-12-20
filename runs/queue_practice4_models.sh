#!/bin/zsh
# Step 5 practice data for Llama and Qwen (same layers as Amendment 4). Waits for the variant comparison to finish.
set -e
cd "$(dirname "$0")/.."
while pgrep -f "queue_dev4.sh|queue_dev4b.sh" > /dev/null; do sleep 30; done
run() {  # $1 model, $2 meter layers, $3 scan layers
  M=$1; echo "== $M start $(date)"
  export HM_USE=$2
  HM_LAYERS=$2 uv run python -m hm.extract $M practice4x
  HM_SCAN_LAYERS=$3 HM_SCAN_WIN=12 HM_SCAN_TAG=_w12 uv run python -m hm.scan $M practice4x data/built/practice4x_attacks.jsonl
  unset HM_USE; echo "== $M done $(date)"
}
run unsloth/Llama-3.2-3B-Instruct 7,11,14 7,11,14,18
run Qwen/Qwen3-4B-Instruct-2507 10,14,18 10,14,18,23
echo "all done $(date)"
