# Devpost text (copy into the project page)

## Elevator pitch (200 chars)
A decision engine for Fearless Draft in League of Legends: see when each pool runs dry, get three Bo5 plans (Safe, Tempo, Sacrifice), and know what burning a champion costs you later.

## About the project

### Inspiration
In Fearless Draft, a champion picked in one game is locked for both teams for the rest of the series. Coaches plan this in spreadsheets, and nobody tells them what burning a champion in game 1 costs them in game 4.

### What it does
- **Pool Cliff:** shows when each player runs out of stage-ready champions, for both teams.
- **Series plans:** Safe, Tempo and Sacrifice plans from one engine, each pick with its reason.
- **Constraints:** save or force a champion and the series is solved again instantly.
- **Series so far:** enter the games already played and the plans cover only what is left.
- **Burn ledger:** what spending a champion now does to the rest of the series.
- **Evidence:** a leak-free check on real series of whether pool depth goes with winning later games (results are in the demo video; they come from licensed data, so they are not on this page).

### How we built it
TypeScript monorepo: a rules-and-solver core, a Vite web app, and a local-only Python pipeline that turns the official GRID data into aggregates. The solver plays the rest of the series with a deterministic policy and locks champions game by game. A champion's "burn cost" is the difference between two full-series rollouts. The public repo and demo use synthetic data only; a repo guard blocks licensed data from every commit.

JetBrains tools: WebStorm for the app, tests and run configurations; Junie to write unit tests for the loader. [Add PyCharm / DataGrip / Air only if you used them, and what each did.]

### Challenges
- The data has no player roles, so roles are inferred from champions and player history; a small share of games cannot be assigned and are excluded.
- A first version of the burn cost reused champions across games; fixing it with sequential locking, and testing that it never reuses a champion, was the most important correction.
- Keeping licensed data out of a public repo, while still demonstrating on real data.

### What we learned
Pool depth is a real signal in later games, but a team's record predicts about as well. The backtest tests that premise; it does not prove the solver's plans win more.

### What's next
Bans and real pick order, using opponent habits inside the solver, and a proper win model with calibration.

## Submission checklist
- Category: 2 (LoL)
- Repo: https://github.com/wardkkk/fearless-series-engine
- Live demo: https://wardkkk.github.io/fearless-series-engine/
- Methodology write-up: docs/methodology.md
- Demo video: YouTube, public, under 3:00
- Bonus (optional): docs/ai-workflow.md
- Built with: only tools you actually used
