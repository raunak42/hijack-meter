#!/bin/zsh
# Step 5 practice data (lab notes 2026-12-21). Gemma only, one job at a time.
set -e
cd "$(dirname "$0")/.."
M=unsloth/gemma-3-4b-it
echo "start $(date)"
HM_LAYERS=9,13,17,22,26,29 uv run python -m hm.extract $M practice4x
HM_SCAN_LAYERS=9,13,17,22 HM_SCAN_WIN=12 HM_SCAN_TAG=_w12 uv run python -m hm.scan $M practice4x data/built/practice4x_attacks.jsonl
echo "done $(date)"
