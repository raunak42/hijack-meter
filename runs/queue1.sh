#!/bin/zsh
# Runs GPU jobs strictly one at a time, after the sealed answer run ends.
cd ~/repos/projects/hijack-meter
while pgrep -f "hm.behavior unsloth/gemma-3-4b-it sealed" >/dev/null; do sleep 20; done
echo "start $(date)"
uv run python -m hm.competence mlabonne/gemma-3-4b-it-abliterated > runs/competence_abliterated.log 2>&1
uv run python -m hm.competence INSAIT-Institute/MamayLM-Gemma-3-4B-IT-v1.0 > runs/competence_mamay.log 2>&1
uv run python -m hm.brainmap 120 > runs/brainmap.log 2>&1
echo "done $(date)"
