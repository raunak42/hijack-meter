#!/bin/zsh
# v3 dev, practice only. Fast reader: stops after layer 17 (identical values, checked).
cd ~/repos/projects/hijack-meter
echo "start $(date)"
M=unsloth/gemma-3-4b-it; T=${M//\//__}
uv run python -m hm.real anchors $M > runs/v3_anchors3_$T.log 2>&1 && HM_LAYERS=9,13,17 uv run python -m hm.extract $M practice3 > runs/v3_extract_p3_$T.log 2>&1
uv run python -m hm.analyze_v3 $T > runs/v3_dev_$T.log 2>&1
echo "v3b done $? $(date)"
