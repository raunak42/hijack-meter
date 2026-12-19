#!/bin/zsh
# Scan variants: window size and an extra shallow layer. Practice only.
cd ~/repos/projects/hijack-meter
M=unsloth/gemma-3-4b-it
echo "start $(date)" >> runs/queue_v3e.log
for v in "12 9,13,17,22 _w12" "48 9,13,17,22 _w48" "24 9,13,17,22 _w24L9"; do
  set -- ${=v}
  HM_SCAN_WIN=$1 HM_SCAN_LAYERS=$2 HM_SCAN_TAG=$3 uv run python -m hm.scan $M practice3 data/built/practice3_attacks.jsonl > runs/v3_scan$3.log 2>&1 || { echo "fail $3" >> runs/queue_v3e.log; continue; }
  HM_SCAN_TAG=$3 HM_SCAN_C=0.1 uv run python -m hm.analyze_scan > runs/v3_ascan$3.log 2>&1
  echo "done $3 $(date)" >> runs/queue_v3e.log
done
