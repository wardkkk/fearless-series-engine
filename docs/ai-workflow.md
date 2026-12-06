# \# AI workflow log

# 

# \## Summary

# \- I chose the problem (Fearless Draft series planning), set the scope, and decided what to cut.

# \- I worked with AI assistants (a chat assistant, and Junie in WebStorm) that generated most of the

# &#x20; code under my direction. I ran, tested and reviewed everything on my machine.

# \- I handled the data side myself: downloading the GRID data, checking its structure, reading the

# &#x20; license, asking the organizers about it, and keeping all licensed data out of the public repo.

# \- I did not accept output on trust: tests, type checks and a repo guard (`pnpm verify:repo`)

# &#x20; run before every commit.



# \## Tools and what each did

# | Tool | Used for |

# |---|---|

# | WebStorm | Opening and running the TypeScript app and tests, running Junie |

# | PyCharm | \[FILL IN or delete: ETL scripts in research/etl] |

# | DataGrip | \[FILL IN or delete: browsing data/grid.duckdb] |

# | Junie (in WebStorm) | Wrote unit tests for `packages/core/src/load.ts` |

# | AI chat assistant | Planning, solver design, ETL, UI, code review |

# 

# \## Junie task: tests for load.ts

# Prompt (summary): add Vitest unit tests for entry-score shrinkage, `poolFromJson` ignoring role-less

# players and other-role entries, and `teamPools` picking the player with the most games per role.

# Constraints given: follow `.junie/guidelines.md`, no new dependencies.

# 

# Result: finished in 1 min 52 s. Created `packages/core/src/load.test.ts` (+63 lines), changed no

# production code, added no dependencies. It reported 18 passing core tests and a clean typecheck.

# I re-ran `pnpm test`, `pnpm typecheck` and `pnpm verify:repo` myself before committing.

# 

# What went wrong / what I had to fix: \[FILL IN, or write "nothing noticed"]

# 

# \## Guardrails

# \- `.junie/guidelines.md` tells agents never to add data to Git, add no dependencies without a note,

# &#x20; and add a test with every logic change.

# \- The data license forbids publishing GRID data or derivatives, so the repo holds code and synthetic

# &#x20; fixtures only; real numbers appear only in the demo video.

# \- \[KEEP only if true: I enabled the "do not use my data for training/retention" option in the AI

# &#x20; tool settings, and did not open the data folder to any AI tool.]

