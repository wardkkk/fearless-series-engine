"""Evidence strip: does a deeper champion pool at the narrowest role go with winning later games?

LOCAL ONLY. Reads data/grid.duckdb, writes data/artifacts/backtest.json (git-ignored).
No leakage: pools and team records for a series use ONLY series that started earlier; locks use
only the earlier games of the same series. Prints and writes aggregates only.
This is an association, not proof of cause: strong teams may simply have deeper pools, so we also
report a strength-matched subset and a "better record" baseline.
"""
import collections, json, math, os

MIN_PLAYER_GAMES = 10   # a player needs this much history before we trust their pool
MIN_TEAM_GAMES = 10
POOL_MIN_GAMES = 2      # champion counts as "in the pool" after this many prior games
MATCH_BAND = 0.10       # strength-matched: prior win rates within 10 points

def wilson(k, n, z=1.96):
    if n == 0:
        return None
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return {"k": k, "n": n, "rate": round(p, 4), "lo": round(c - h, 4), "hi": round(c + h, 4)}

def collect(con):
    q = lambda s: con.execute(s).fetchall()
    games = q("""SELECT g.game_id, g.series_id, g.game_number, g.started_at, g.winner_team_id
                 FROM games g WHERE g.session_valid = 'True'""")
    ros = collections.defaultdict(lambda: collections.defaultdict(list))
    for gid, tid, pid, champ in q("""SELECT r.game_id, r.team_id, r.player_id, r.character_name
                                      FROM rosters r JOIN games g ON g.game_id = r.game_id
                                      WHERE g.session_valid = 'True' AND r.character_name IS NOT NULL"""):
        ros[gid][tid].append((pid, champ))

    series = collections.defaultdict(list)
    for gid, sid, gn, started, win in games:
        series[sid].append((int(gn), gid, started, win))
    order = sorted(series, key=lambda s: min(x[2] for x in series[s]))

    pcount = collections.defaultdict(collections.Counter)
    pgames = collections.Counter()
    tg, tw = collections.Counter(), collections.Counter()
    rows = []
    for sid in order:
        gl = sorted(series[sid])
        nums = [x[0] for x in gl]
        locks = set()
        for i, (gn, gid, started, win) in enumerate(gl):
            teams = ros[gid]
            if gn >= 2 and nums[: i + 1] == list(range(1, i + 2)) and len(teams) == 2:
                feat = {}
                ok = True
                for tid, members in teams.items():
                    if len(members) != 5 or tg[tid] < MIN_TEAM_GAMES or any(pgames[p] < MIN_PLAYER_GAMES for p, _ in members):
                        ok = False
                        break
                    depths = []
                    for p, _ in members:
                        pool = {c for c, n in pcount[p].items() if n >= POOL_MIN_GAMES}
                        depths.append(len(pool - locks))
                    feat[tid] = (min(depths), tw[tid] / tg[tid])
                if ok and win in feat:
                    (t1, f1), (t2, f2) = sorted(feat.items())
                    rows.append({"g": gn, "t1": t1, "d1": f1[0], "w1": f1[1], "d2": f2[0], "w2": f2[1], "win": win})
            for members in teams.values():
                for _, champ in members:
                    locks.add(champ)  # picks of both teams lock for the rest of the series
        # update history only AFTER the whole series (no leakage)
        for gn, gid, started, win in gl:
            for tid, members in ros[gid].items():
                tg[tid] += 1
                tw[tid] += 1 if win == tid else 0
                for p, champ in members:
                    pgames[p] += 1
                    pcount[p][champ] += 1
    return rows

def analyze(rows):
    n_all = len(rows)
    diff = [r for r in rows if r["d1"] != r["d2"]]
    def deeper_wins(r):
        return (r["win"] == r["t1"]) == (r["d1"] > r["d2"])
    def better_record_wins(r):
        return (r["win"] == r["t1"]) == (r["w1"] > r["w2"])
    def agg(sub, f):
        return wilson(sum(1 for r in sub if f(r)), len(sub))
    matched = [r for r in diff if abs(r["w1"] - r["w2"]) <= MATCH_BAND]
    early = [r for r in diff if r["g"] <= 3]
    late = [r for r in diff if r["g"] >= 4]
    depth_gap = [abs(r["d1"] - r["d2"]) for r in diff]
    return {
        "hypothesis": "At game 2+, the team with the deeper pool at its narrowest role wins more often.",
        "method": "Pools from earlier series only; locks from earlier games of the same series. Association, not proof of cause.",
        "gamesConsidered": n_all,
        "gamesWithDepthGap": len(diff),
        "medianDepthGap": sorted(depth_gap)[len(depth_gap) // 2] if depth_gap else None,
        "deeperPoolWins": agg(diff, deeper_wins),
        "strengthMatched": agg(matched, deeper_wins),
        "betterRecordBaseline": agg(diff, better_record_wins),
        "games2to3": agg(early, deeper_wins),
        "games4to5": agg(late, deeper_wins),
    }

def main(con=None, out="data/artifacts/backtest.json"):
    if con is None:
        import duckdb
        con = duckdb.connect("data/grid.duckdb", read_only=True)
    res = analyze(collect(con))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        json.dump(res, f, indent=1)
    for k, v in res.items():
        if k not in ("hypothesis", "method"):
            print(f"{k}: {v}")
    print("written to:", os.path.abspath(out))

if __name__ == "__main__":
    main()