# Methodology (v0, living document)

## Problem
In Fearless Draft, every champion picked in a game is locked for both teams for the rest of the
series. A coach choosing a pick in game 1 is also choosing what is left for game 4.

## Approach
- **Shadow price instead of win probability.** Champions get a centered, shrunk win-rate score
  (`wr - 0.5`, small samples pulled toward 0) plus a per-player score. No draft-to-win model is claimed.
- **Burn cost = difference between two full-series rollouts** from the same starting locks:
  spend the champion now vs. hold it back this game. Rollouts lock sequentially, and the
  opponent's picks lock champions for us too.
- **Three plans, one engine.** Safe maximizes the worst game, Tempo weights early games, Sacrifice
  penalizes the opponent's value. Each pick records how much better it was than the runner-up
  (the "reasons"), at search time.
- **Pool cliff.** A player with no champion left is scored with a fixed penalty (`NO_PICK`), so
  running dry shows up as a cost instead of being hidden.

## Series in progress
Enter the games already played and the champions locked so far: the solver plans only the remaining
games, and the Pool Cliff and burn ledger are recomputed from that state.

## Evidence (local only)
`research/etl/backtest.py` checks the premise that pool depth matters in later games, using only
earlier series for pools and earlier games of the same series for locks. It reports a strength-matched
subset and a better-record baseline next to the main number. It tests the premise, not the solver's
plans, and shows association, not cause.

## Known simplifications (v0)
- Bans are not modeled; real pick order and side/first-selection are not modeled
  (we always choose first, the opponent takes the best of what is left).
- Opponent habits (DNA) are not yet used inside the solver.
- Player and champion scores both use the same wins, so they partly double count.
- Roles are inferred (champion->possible roles, then player history); a small share of team-games
  could not be assigned and are excluded from pool statistics.
- "Stage-ready" thresholds (>= 3 games, seen within 120 days) are arbitrary and editable.
- Tempo and Sacrifice plans are still similar on small pools.

## Data and licensing
The public repository contains code and synthetic fixtures only. Real results are produced locally
and shown only in the demo video (data license sections 3(a) and 4(b)).
