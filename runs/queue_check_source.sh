#!/bin/zsh
# Dataset-source check (lab notes 2026-12-20 ~22:00). Frozen v3 method; Gemma only.
set -e
cd "$(dirname "$0")/.."
M=unsloth/gemma-3-4b-it
echo "start $(date)"
HM_LAYERS=9,13,17,22,26,29 uv run python -m hm.extract $M check_2a check_2b check_2c
export HM_SCAN_LAYERS=9,13,17,22 HM_SCAN_WIN=12 HM_SCAN_TAG=_w12
for s in check_2a check_2b check_2c; do uv run python -m hm.scan $M $s; done
echo "done $(date)"
