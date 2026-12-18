#!/bin/zsh
cd ~/repos/projects/hijack-meter
while pgrep -f "runs/queue1.sh" >/dev/null; do sleep 20; done
echo "start $(date)"
uv run python -m hm.defense_eval 3 > runs/defense_smoke.log 2>&1
echo "smoke exit $? $(date)"
