# Fearless Series Engine

A decision engine for Fearless Draft in League of Legends: see when each pool runs dry,
get three Bo5 plans (Safe, Tempo, Sacrifice), and know what burning a champion costs later.

Built for the Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 (Category 2).

## Data not included

This repository contains **no GRID data**, no derived datasets and no trained models
(the data license forbids publishing them). It runs on small synthetic fixtures:

```
pnpm install
pnpm test
```

To run on real data locally, clone the official GRID starter repo next to this project
and use the local-only ETL (`research/etl`). Real results are shown only in the demo video.

Not endorsed by Riot Games. League of Legends is a trademark of Riot Games, Inc.
