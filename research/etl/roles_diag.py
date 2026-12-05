"""Find which champions break the role table. Prints champion names and counts only."""
import collections
import roles

def culprits(champs):
    """For a team-game with no valid assignment: which single champion, if allowed any role,
    makes it solvable, and which role it then takes (when unique)."""
    found = []
    for i, c in enumerate(champs):
        saved = roles.ALLOWED.get(c)
        roles.ALLOWED[c] = set(roles.ROLES)
        opts = roles.valid_assignments(champs)
        if saved is None:
            del roles.ALLOWED[c]
        else:
            roles.ALLOWED[c] = saved
        if opts:
            found.append((c, sorted({o[i] for o in opts})))
    return found

def main():
    import duckdb
    con = duckdb.connect("data/grid.duckdb", read_only=True)
    rows = con.execute("""
        SELECT r.game_id, r.team_id, r.character_name
        FROM rosters r JOIN games g ON g.game_id = r.game_id
        WHERE g.session_valid = 'True' AND r.character_name IS NOT NULL
    """).fetchall()
    groups = collections.defaultdict(list)
    for gid, tid, c in rows:
        groups[(gid, tid)].append(c)

    credit, single = collections.Counter(), collections.Counter()
    bad = 0
    for champs in groups.values():
        if len(champs) != 5 or roles.valid_assignments(champs):
            continue
        bad += 1
        cs = culprits(champs)
        for c, rs in cs:
            credit[c] += 1
        if len(cs) == 1 and len(cs[0][1]) == 1:
            single[(cs[0][0], cs[0][1][0])] += 1
    print("failing team-games:", bad)
    print("\nchampions that, if relaxed, would fix a failure (top 20):")
    for c, n in credit.most_common(20):
        print(f"  {n:4d}  {c}")
    print("\nclear fixes: (champion, role it actually played) (top 20):")
    for (c, r), n in single.most_common(20):
        print(f"  {n:4d}  {c} -> {r}")

if __name__ == "__main__":
    main()