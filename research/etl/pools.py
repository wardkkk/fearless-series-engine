"""Build player_pool and player_role tables from roster_role (local-only, data/grid.duckdb).
Prints counts and summary statistics only."""
import statistics

def build(con):
    ex = con.execute
    ex("DROP TABLE IF EXISTS player_pool")
    ex("""CREATE TABLE player_pool AS
          SELECT rr.player_id, rr.role, rr.character_name,
                 COUNT(*) AS games,
                 SUM(CASE WHEN g.winner_team_id = rr.team_id THEN 1 ELSE 0 END) AS wins,
                 MAX(g.started_at) AS last_seen
          FROM roster_role rr JOIN games g ON g.game_id = rr.game_id
          GROUP BY rr.player_id, rr.role, rr.character_name""")
    ex("DROP TABLE IF EXISTS player_role")
    ex("""CREATE TABLE player_role AS
          SELECT player_id, role, SUM(games) AS games,
                 ROW_NUMBER() OVER (PARTITION BY player_id ORDER BY SUM(games) DESC) AS rnk
          FROM player_pool GROUP BY player_id, role""")

def summarize(con):
    q = lambda s: con.execute(s).fetchall()
    n_players = q("SELECT COUNT(DISTINCT player_id) FROM player_pool")[0][0]
    n_rows = q("SELECT COUNT(*) FROM player_pool")[0][0]
    print("players with role data:", n_players, "| player-role-champion rows:", n_rows)

    ok = q("""SELECT COUNT(*) FROM games WHERE session_valid = 'True'
              AND winner_team_id IN (team1_id, team2_id)""")[0][0]
    tot = q("SELECT COUNT(*) FROM games WHERE session_valid = 'True'")[0][0]
    print("valid games where winner id matches a team:", ok, "of", tot)

    busy = {r[0] for r in q("SELECT player_id FROM player_pool GROUP BY player_id HAVING SUM(games) >= 15")}
    sizes = [r[1] for r in q("""SELECT player_id, COUNT(*) FROM player_pool
                                WHERE games >= 2 GROUP BY player_id""") if r[0] in busy]
    print("players with >=15 games:", len(busy))
    if sizes:
        print("pool size (champions played >=2 times): min", min(sizes),
              "| median", statistics.median(sizes), "| max", max(sizes))

    main_share = q("""SELECT r.rnk, COUNT(*) FROM player_role r GROUP BY r.rnk ORDER BY r.rnk""")
    print("players by number of roles played (rank 1=main role present):", main_share)

def main(con=None):
    if con is None:
        import duckdb
        con = duckdb.connect("data/grid.duckdb")
    build(con)
    summarize(con)

if __name__ == "__main__":
    main()