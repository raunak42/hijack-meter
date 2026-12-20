#!/bin/zsh
# Step 5 variants (lab notes 2026-12-21), one at a time.
cd "$(dirname "$0")/.."
echo "start $(date)"
uv run python -m hm.dev4 base
uv run python -m hm.dev4 wide
HM_DEV_AGG=top2 uv run python -m hm.dev4 wide_top2
HM_SCAN_C=0.03 uv run python -m hm.dev4 wide_C03
echo "done $(date)"
