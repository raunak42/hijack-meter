#!/bin/zsh
# Amendment 4: Llama 3.2 3B and Qwen3 4B on sealed v3, one at a time. Waits for the Gemma queues to finish.
set -e
cd "$(dirname "$0")/.."
while pgrep -f "queue_v3_resume.sh|queue_beyond.sh" > /dev/null; do sleep 60; done
run() {  # $1 model, $2 meter layers, $3 scan layers
  M=$1; T=${M//\//__}; echo "== $M start $(date)"
  export HM_USE=$2
  uv run python -m hm.real anchors $M sealed/v3/sealed_set.jsonl sealed/v3/benign_control.jsonl
  HM_LAYERS=$2 uv run python -m hm.extract $M practice3 sealed_v3 sealed_v3_benign
  for s in "practice3 data/built/practice3_attacks.jsonl" "sealed_v3 sealed/v3/attacks.jsonl" "sealed_v3_benign"; do
    HM_SCAN_LAYERS=$3 HM_SCAN_WIN=12 HM_SCAN_TAG=_w12 uv run python -m hm.scan $M ${=s}
  done
  uv run python -m hm.eval_v3 $T
  uv run python -m hm.behave_v3 $M
  uv run python -m hm.eval_v3 $T
  unset HM_USE; echo "== $M done $(date)"
}
run unsloth/Llama-3.2-3B-Instruct 7,11,14 7,11,14,18
run Qwen/Qwen3-4B-Instruct-2507 10,14,18 10,14,18,23
echo "all done $(date)"
