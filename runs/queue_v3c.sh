#!/bin/zsh
# v3 dev: deeper layers. Practice data only.
cd ~/repos/projects/hijack-meter; echo "start $(date)"
M=unsloth/gemma-3-4b-it; T=${M//\//__}
HM_LAYERS=9,13,17,22,26,29 uv run python -m hm.extract $M practice3 > runs/v3_extract_p3_deep.log 2>&1 || exit 1
HM_USE=9,13,17,22,26,29 uv run python -m hm.real anchors $M > runs/v3_anchors3_deep.log 2>&1 || exit 1
for U in 13,17,22 17,22,26 9,13,17,22,26,29; do
  HM_USE=$U HM_FPR=0.02 uv run python -m hm.analyze_v3 $T > runs/v3_dev_L$U.log 2>&1
done
echo "v3c done $(date)"
