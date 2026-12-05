import duckdb

c = duckdb.connect("data/grid.duckdb", read_only=True)

print("== draft games NOT in games.csv, by number of actions ==")
print(c.sql("""
    SELECT n_actions, COUNT(*) AS games FROM (
        SELECT d.game_id, COUNT(*) AS n_actions
        FROM draft d
        WHERE d.game_id NOT IN (SELECT game_id FROM games)
        GROUP BY d.game_id
    ) GROUP BY n_actions ORDER BY n_actions
"""))

print("\n== top 4 champions by roster position (1-5) ==")
print(c.sql("""
    WITH r AS (
        SELECT character_name,
               row_number() OVER (PARTITION BY game_id, team_id) AS pos
        FROM rosters
    ),
    agg AS (
        SELECT pos, character_name, COUNT(*) AS n FROM r GROUP BY pos, character_name
    ),
    ranked AS (
        SELECT *, row_number() OVER (PARTITION BY pos ORDER BY n DESC) AS rk FROM agg
    )
    SELECT pos, character_name, n FROM ranked WHERE rk <= 4 ORDER BY pos, rk
"""))