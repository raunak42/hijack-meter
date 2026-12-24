#!/bin/zsh
# Test 6 (Amendment 7): runs only after the sealed hashes are committed. One model at a time.
cd "$(dirname "$0")/.."; echo "start $(date)"
for M in unsloth/gemma-3-4b-it unsloth/Llama-3.2-3B-Instruct Qwen/Qwen3-4B-Instruct-2507; do
  echo "== $M $(date)"; T=${M/\//__}
  [[ -f runs/six/${T}_sealed_v6.npz ]] || .venv/bin/python -W ignore -m hm.practice6 extract $M sealed_v6 || exit 1
  .venv/bin/python -W ignore -m hm.eval_v6 $M || exit 1
done
for M in unsloth/gemma-3-4b-it unsloth/Llama-3.2-3B-Instruct Qwen/Qwen3-4B-Instruct-2507; do echo "== agent $M $(date)"; .venv/bin/python -W ignore -m hm.eval_v6 $M --agent || exit 1; done
echo "done $(date)"
