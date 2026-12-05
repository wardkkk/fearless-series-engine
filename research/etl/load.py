"""Local-only ETL: GRID starter repo -> data/grid.duckdb (git-ignored, never published).

Usage (run from the project root):
  py research/etl/load.py --data C:/Users/HI/dev/stl-data --out data/grid.duckdb [--limit 20]
Prints only counts and label distributions, never data values.
"""
import argparse, collections, glob, io, json, os, sys

def open_lines(path):
    if path.endswith(".zst"):
        import zstandard
        f = open(path, "rb")
        return io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(f), encoding="utf-8")
    return open(path, encoding="utf-8")

def extract_drafts(path):
    """Return {game_id: (series_id, game_number, [draftAction, ...])} using the LAST non-empty
    draftActions list seen for each game (the final state, robust to repeated events)."""
    best = {}
    with open_lines(path) as stream:
        for line in stream:
            if '"draftActions"' not in line:  # cheap skip: most lines are not draft-related
                continue
            obj = json.loads(line)
            series_id = obj.get("seriesId")
            for e in obj.get("events", []):
                if not isinstance(e, dict):
                    continue
                games = (e.get("seriesState") or {}).get("games") or []
                for g in games:
                    acts = g.get("draftActions") or []
                    if acts:
                        best[g.get("id")] = (series_id, g.get("sequenceNumber"), acts)
    return best

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--out", default="data/grid.duckdb")
    ap.add_argument("--limit", type=int, default=0)
    a = ap.parse_args()

    import duckdb
    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    if os.path.exists(a.out):
        os.remove(a.out)
    con = duckdb.connect(a.out)

    def csv(p):
        return "read_csv_auto('" + os.path.join(a.data, p).replace("\\", "/") + "', all_varchar=true)"

    con.execute(f"CREATE TABLE series AS SELECT * FROM {csv('lol/series.csv')}")
    for t in ("games", "rosters"):
        con.execute(f"CREATE TABLE {t} AS SELECT * FROM {csv('meta/' + t + '.csv')} "
                    f"WHERE series_id IN (SELECT series_id FROM series)")
    for t in ("players", "characters", "teams"):
        con.execute(f"CREATE TABLE {t} AS SELECT * FROM {csv('meta/' + t + '.csv')}")

    con.execute("""CREATE TABLE draft (series_id VARCHAR, game_id VARCHAR, game_number VARCHAR,
                   seq INTEGER, action_type VARCHAR, team_id VARCHAR,
                   character_id VARCHAR, character_name VARCHAR)""")

    files = sorted(glob.glob(os.path.join(a.data, "lol", "*.zst")))
    if a.limit:
        files = files[: a.limit]
    per_game = collections.Counter()
    types = collections.Counter()
    games_with_draft = []
    for i, fp in enumerate(files, 1):
        for gid, (sid, gnum, acts) in extract_drafts(fp).items():
            games_with_draft.append(gid)
            per_game[len(acts)] += 1
            rows = []
            for x in acts:
                types[x.get("type")] += 1
                rows.append((sid, gid, str(gnum), x.get("sequenceNumber"), x.get("type"),
                             (x.get("drafter") or {}).get("id"),
                             (x.get("draftable") or {}).get("id"),
                             (x.get("draftable") or {}).get("name")))
            con.executemany("INSERT INTO draft VALUES (?,?,?,?,?,?,?,?)", rows)
        if i % 50 == 0:
            print(f"  ...{i}/{len(files)} files", flush=True)

    print("\n== SUMMARY (counts only) ==")
    print("files read:", len(files))
    print("games with draft:", len(games_with_draft))
    print("draftActions per game (length -> games):", dict(sorted(per_game.items())))
    print("action types:", dict(types))
    for t in ("series", "games", "rosters", "players", "characters", "teams", "draft"):
        print(f"table {t}:", con.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0])
    m = con.execute("SELECT COUNT(DISTINCT d.game_id), COUNT(DISTINCT g.game_id) FROM draft d "
                    "LEFT JOIN games g ON g.game_id = d.game_id").fetchone()
    print("draft games found in games.csv:", m[1], "of", m[0])
    print("games.session_valid values:",
          con.execute("SELECT session_valid, COUNT(*) FROM games GROUP BY 1").fetchall())
    con.close()

if __name__ == "__main__":
    main()