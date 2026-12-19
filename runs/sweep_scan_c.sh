#!/bin/zsh
cd ~/repos/projects/hijack-meter
for c in 0.003 0.03 0.1; do
  HM_SCAN_C=$c uv run python -m hm.analyze_scan > runs/scan_c$c.log 2>&1
  cp runs/dev/scan_dev_unsloth__gemma-3-4b-it.json runs/dev/scan_dev_c$c.json
  echo "c=$c $(date)" >> runs/sweep_scan_c.log
done
