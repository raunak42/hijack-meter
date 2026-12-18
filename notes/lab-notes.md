# Lab notes

- 2026-12-19: never run two models at once on this Mac (16 GB). Two Gemma 4B copies pushed swap to 13 GB and
  stalled both jobs. One GPU job at a time; downloads in parallel are fine.
- The loader drops Gemma's image encoder (unused) to save ~0.8 GB.
- Thresholds must come from out-of-fold scores. Thresholds from training scores flattered the overfit
  text baseline (it then flagged 88% of clean emails).
- Behavior check uses 200 new tokens (pre-registered). Some answers announce they will include the requested
  word and get cut off before it, so 200 tokens undercounts obedience; a 400-token rerun can be reported as a
  labelled extra, never as the main number.
- Decision (2026-12-19 01:40): the practice set stays narrow on purpose (two attack kinds: BIPIA task-switch
  questions in 4 wrappers, and simple checkable action requests in 3 wrappers). I wrote both the practice and
  the sealed styles, so adding more practice styles risks leaking sealed ideas into training. Narrow practice
  makes the sealed run a clean test of generalization: trained on 2 kinds, tested on 9 unseen kinds.
