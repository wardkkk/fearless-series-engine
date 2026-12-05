# Guidelines for AI agents (Junie, Air, Claude, etc.)

1. Never add data to Git: no .zst, .jsonl, .parquet, .duckdb, meta/*.csv, or anything derived
   from GRID data. Run `pnpm verify:repo` before every commit.
2. Add no new dependencies without a note in docs/decisions.md.
3. Every pull request that changes logic includes a test. Draft rules (locks, bans) need golden tests.
4. Do not paste raw data rows into AI chats. Field names and table shapes are fine.
