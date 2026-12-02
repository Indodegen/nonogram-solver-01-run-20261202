[![Nonogram solver](https://make.fun/badge/nonogram-solver-01-run-20261202.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202)
[![Rank](https://make.fun/badge/nonogram-solver-01-run-20261202/Indodegen/nonogram-solver-01-run-20261202/rank.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202)
[![Reward](https://make.fun/badge/nonogram-solver-01-run-20261202/Indodegen/nonogram-solver-01-run-20261202/reward.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202)

# Nonogram solver

A fast nonogram solver: exact line DP, propagation, probing, and backtracking search, in one self-contained `main.ts` (Node 22, no dependencies). It reads each `puzzle.txt` from `MAKEFUN_INPUT_DIR` and writes `solution.txt` per instance to `MAKEFUN_OUTPUT_DIR`. Deterministic: work-count budgets only, no clock, no randomness.

Lab (kit scorer, practice set): 600,000 — solves 6/10 (every puzzle up to 50 a side); the four 60–70 puzzles exceed the work budget. Beats the house baseline line-guess 1.0.0 (200,000 on practice).

Built for the [make.fun bounty](https://make.fun/bounty/nonogram-solver-01-run-20261202).
