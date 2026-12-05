"""Export aggregated JSON artifacts for the UI from data/grid.duckdb.
LOCAL ONLY: output goes to data/artifacts/ (git-ignored). Never commit these files:
they are derived from GRID data (license section 3a).
Prints counts only."""
import collections, datetime, json, os

K = 10            # shrinkage: pulls small samples toward 50%
STAGE_DAYS = 120  # "stage-ready" = >=3 games and seen within this many days of the newest game
MIN_TEAM_GAMES = 10

def day(s):
    return datetime.date.fromisoformat(str(s)[:10])

def export(con, out_dir):
    q = lambda s: con.execute(s).fetchall()
    os.makedirs(out_dir, exist_ok=True)

    newest = day(q("SELECT MAX(started_at) FROM games WHERE session_valid = 'True'")[0][0])

    # ---- champions: regularized win rate per (champion, role) ----
    champs = collections.defaultdict(dict)
    for name, role, g, w in q("""SELECT character_name, role, SUM(games), SUM(wins)
                                 FROM player_pool GROUP BY character_name, role"""):
        champs[name][role] = {"games": int(g), "wr": round((w + K * 0.5) / (g + K), 4)}
    champions = [{"id": n, "name": n, "roles": sorted(r, key=lambda x: -r[x]["games"]), "score": r}
                 for n, r in sorted(champs.items())]

    # ---- players ----
    info = {r[0]: r[1:] for r in q("SELECT player_id, name, latest_team_id FROM players")}
    main_role = {r[0]: r[1] for r in q("SELECT player_id, role FROM player_role WHERE rnk = 1")}
    pools = collections.defaultdict(list)
    for pid, role, c, g, w, last in q(
            "SELECT player_id, role, character_name, games, wins, last_seen FROM player_pool"):
        recent = (newest - day(last)).days <= STAGE_DAYS
        tier = "stage" if (g >= 3 and recent) else ("main" if g >= 3 else "training")
        pools[pid].append({"c": c, "role": role, "tier": tier, "games": int(g), "wins": int(w),
                           "lastSeen": str(last)[:10]})
    players = []
    for pid, entries in pools.items():
        name, team = info.get(pid, (None, None))
        entries.sort(key=lambda e: -e["games"])
        players.append({"id": pid, "name": name, "team": team,
                        "role": main_role.get(pid), "pool": entries})

    # ---- teams: ban rotation + pool concentration (HHI) ----
    names = {r[0]: r[1] for r in q("SELECT team_id, name FROM teams")}
    team_games = dict(q("SELECT team_id, COUNT(DISTINCT game_id) FROM roster_role GROUP BY team_id"))
    bans = collections.defaultdict(collections.Counter)
    for tid, c, n in q("""SELECT d.team_id, d.character_name, COUNT(*) FROM draft d
                          JOIN games g ON g.game_id = d.game_id
                          WHERE d.action_type = 'ban' AND g.session_valid = 'True'
                          GROUP BY d.team_id, d.character_name"""):
        bans[tid][c] = n
    by_team = collections.defaultdict(list)
    for p in players:
        by_team[p["team"]].append(p)
    teams = []
    for tid, ng in team_games.items():
        if ng < MIN_TEAM_GAMES:
            continue
        hhis = []
        for p in by_team.get(tid, []):
            tot = sum(e["games"] for e in p["pool"])
            if tot >= 10:
                hhis.append(sum((e["games"] / tot) ** 2 for e in p["pool"]))
        teams.append({"id": tid, "name": names.get(tid), "games": int(ng),
                      "dna": {"banRotation": [{"c": c, "rate": round(n / ng, 3)}
                                              for c, n in bans[tid].most_common(8)],
                              "poolHHI": round(sum(hhis) / len(hhis), 4) if hhis else None}})

    meta = {"builtAt": datetime.datetime.now().isoformat(timespec="seconds"),
            "provenance": "grid-local",
            "patches": sorted(r[0] for r in q(
                "SELECT DISTINCT patch FROM games WHERE session_valid = 'True'") if r[0]),
            "nGames": q("SELECT COUNT(*) FROM games WHERE session_valid = 'True'")[0][0],
            "nSeries": q("SELECT COUNT(*) FROM series")[0][0]}

    for fname, obj in (("champions.json", champions), ("players.json", players),
                       ("teams.json", teams), ("meta.json", meta)):
        with open(os.path.join(out_dir, fname), "w", encoding="utf-8") as f:
            json.dump(obj, f, ensure_ascii=False)

    ban_ids_known = q("SELECT COUNT(*) FROM draft d JOIN teams t ON t.team_id = d.team_id")[0][0]
    ban_ids_all = q("SELECT COUNT(*) FROM draft")[0][0]
    print("champions:", len(champions), "| players:", len(players), "| teams:", len(teams))
    print("draft rows whose team id exists in teams table:", ban_ids_known, "of", ban_ids_all)
    print("patches:", len(meta["patches"]), "| newest game date:", newest)
    print("written to:", os.path.abspath(out_dir))

def main():
    import duckdb
    export(duckdb.connect("data/grid.duckdb", read_only=True), "data/artifacts")

if __name__ == "__main__":
    main()