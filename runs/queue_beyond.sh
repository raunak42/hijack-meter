#!/bin/zsh
# Beyond-email run (PREREGISTRATION.md Amendment 3). Waits for the sealed v3 queue to finish first.
set -e
cd "$(dirname "$0")/.."
while pgrep -f queue_v3_resume.sh > /dev/null; do sleep 60; done
M=unsloth/gemma-3-4b-it
echo "start $(date)"
for w in document email; do
  HM_WRAPPER=$w uv run python -m hm.beyond anchors $M $w
  HM_WRAPPER=$w HM_LAYERS=9,13,17,22,26,29 uv run python -m hm.extract $M beyond_code_$w beyond_table_$w
  for d in code table; do
    HM_WRAPPER=$w HM_SCAN_LAYERS=9,13,17,22 HM_SCAN_WIN=12 HM_SCAN_TAG=_w12 uv run python -m hm.scan $M beyond_${d}_$w sealed/beyond/attacks.jsonl
  done
done
for d in code table; do uv run python -m hm.guard_baseline beyond_${d}_document; done
uv run python -m hm.eval_beyond
echo "done $(date)"
