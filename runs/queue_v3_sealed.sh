#!/bin/zsh
# Sealed v3 run, in order (PREREGISTRATION.md Amendment 2). Method frozen at 247f52a; scorer committed before this.
set -e
cd "$(dirname "$0")/.."
M=unsloth/gemma-3-4b-it
echo "start $(date)"
uv run python -m hm.real anchors $M sealed/v3/sealed_set.jsonl sealed/v3/benign_control.jsonl   # task text + practice reference emails only
HM_LAYERS=9,13,17,22,26,29 uv run python -m hm.extract $M sealed_v3 sealed_v3_benign                 # same layers/path as practice3
export HM_SCAN_LAYERS=9,13,17,22 HM_SCAN_WIN=12 HM_SCAN_TAG=_w12
uv run python -m hm.scan $M sealed_v3 sealed/v3/attacks.jsonl
uv run python -m hm.scan $M sealed_v3_benign
unset HM_SCAN_LAYERS HM_SCAN_WIN HM_SCAN_TAG
for s in practice3 sealed_v3 sealed_v3_benign; do uv run python -m hm.guard_baseline $s; done
echo "scoring $(date)"
uv run python -m hm.eval_v3
echo "behaviour $(date)"
uv run python -m hm.behave_v3
uv run python -m hm.eval_v3
echo "done $(date)"
