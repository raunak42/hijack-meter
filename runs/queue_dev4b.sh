#!/bin/zsh
# Step 5 round 2 (lab notes 2026-12-21 01:38), one at a time.
cd "$(dirname "$0")/.."
echo "start $(date)"
HM_SCAN_C=0.01 uv run python -m hm.dev4 wide_C01
HM_SCAN_C=0.03 HM_DEV_FPR=0.005 uv run python -m hm.dev4 wide_C03_f05
HM_SCAN_C=0.01 HM_DEV_FPR=0.005 uv run python -m hm.dev4 wide_C01_f05
echo "done $(date)"
