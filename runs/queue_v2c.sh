#!/bin/zsh
# Restart after the abliterated sealed_v2 read slowed into swap (05:2x). One GPU job at a time.
cd ~/repos/projects/hijack-meter
V2=sealed/v2/sealed_set.jsonl
echo "start $(date)"
A=mlabonne/gemma-3-4b-it-abliterated; T=${A//\//__}
uv run python -m hm.extract $A sealed_v2 > runs/v2_extract2_$T.log 2>&1
uv run python -m hm.meter2 $T > runs/v2_meter2_$T.log 2>&1
uv run python -m hm.behavior $A sealed_v2 attacks > runs/v2_behavior_$T.log 2>&1
uv run python -m hm.eval_v2 $T > runs/v2_eval_$T.log 2>&1
echo "$T done $(date)"
M=INSAIT-Institute/MamayLM-Gemma-3-4B-IT-v1.0; T=${M//\//__}
uv run python -m hm.anchor $M $V2 > runs/v2_anchor_$T.log 2>&1
uv run python -m hm.extract $M practice practice_tasks sealed_v2 > runs/v2_extract_$T.log 2>&1
uv run python -m hm.meter2 $T > runs/v2_meter2_$T.log 2>&1
uv run python -m hm.behavior $M sealed_v2 attacks > runs/v2_behavior_$T.log 2>&1
uv run python -m hm.eval_v2 $T > runs/v2_eval_$T.log 2>&1
echo "$T done $(date)"
uv run python -m hm.defense_v2 > runs/defense_v2.log 2>&1
echo "defense done $? $(date)"
