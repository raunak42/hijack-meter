#!/bin/zsh
# Same steps and settings as queue_v3_sealed.sh, skipping any step whose output already exists (for a restart).
set -e
cd "$(dirname "$0")/.."
M=unsloth/gemma-3-4b-it; T=unsloth__gemma-3-4b-it
echo "resume $(date)"
uv run python -m hm.real anchors $M sealed/v3/sealed_set.jsonl sealed/v3/benign_control.jsonl
[ -f runs/feats/feats_${T}_sealed_v3_benign.npz ] || HM_LAYERS=9,13,17,22,26,29 uv run python -m hm.extract $M sealed_v3 sealed_v3_benign
export HM_SCAN_LAYERS=9,13,17,22 HM_SCAN_WIN=12 HM_SCAN_TAG=_w12
[ -f runs/scan/scan_${T}_sealed_v3_w12.npz ] || uv run python -m hm.scan $M sealed_v3 sealed/v3/attacks.jsonl
[ -f runs/scan/scan_${T}_sealed_v3_benign_w12.npz ] || uv run python -m hm.scan $M sealed_v3_benign
unset HM_SCAN_LAYERS HM_SCAN_WIN HM_SCAN_TAG
for s in practice3 sealed_v3 sealed_v3_benign; do [ -f runs/guard/$s.json ] || uv run python -m hm.guard_baseline $s; done
echo "scoring $(date)"
[ -f runs/sealed/v3_scores_${T}.jsonl ] || uv run python -m hm.eval_v3
echo "behaviour $(date)"
uv run python -m hm.behave_v3
uv run python -m hm.eval_v3
echo "done $(date)"
