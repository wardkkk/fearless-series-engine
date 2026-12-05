"""Infer each player's role per game (local-only; writes tables into data/grid.duckdb).

Step 1: a champion->possible-roles table (written from game knowledge, not from GRID data).
Step 2: per team-game, find assignments of the 5 champions to 5 distinct roles.
        Exactly one valid assignment -> resolved. Several -> pick the one that best matches
        the player's own role history. None -> unresolved.
Prints counts and champion names only.
"""
import collections, itertools

ROLES = ["TOP", "JGL", "MID", "BOT", "SUP"]
TABLE = """
Aatrox:TOP
Ahri:MID
Akali:MID/TOP
Alistar:SUP
Ambessa:TOP/JGL/MID
Amumu:JGL/SUP
Anivia:MID
Annie:MID/SUP
Aphelios:BOT
Ashe:BOT/SUP
Aurelion Sol:MID
Aurora:MID/TOP
Azir:MID
Bard:SUP
Blitzcrank:SUP
Brand:SUP/MID/JGL
Braum:SUP
Caitlyn:BOT
Camille:TOP/JGL
Cassiopeia:MID/TOP
Cho'Gath:TOP/MID
Corki:MID/BOT
Darius:TOP
Diana:MID/JGL
Dr. Mundo:TOP/JGL
Draven:BOT
Ekko:JGL/MID
Elise:JGL
Ezreal:BOT/MID
Fiddlesticks:JGL
Fiora:TOP
Galio:MID/SUP
Gangplank:TOP
Garen:TOP
Gnar:TOP
Gragas:JGL/TOP/SUP
Graves:JGL
Gwen:TOP
Hecarim:JGL
Hwei:MID/SUP/BOT
Illaoi:TOP
Irelia:TOP/MID
Ivern:JGL
Janna:SUP
Jarvan IV:JGL
Jax:TOP/JGL
Jayce:TOP/MID
Jhin:BOT
Jinx:BOT
K'Sante:TOP
Kai'Sa:BOT
Kalista:BOT
Karma:SUP/MID/TOP
Karthus:JGL/MID/BOT
Kassadin:MID
Kennen:TOP
Kha'Zix:JGL
Kindred:JGL
Kled:TOP
Kog'Maw:BOT
LeBlanc:MID
Lee Sin:JGL
Leona:SUP
Lillia:JGL/TOP
Lissandra:MID/TOP
Locke:?
Lucian:BOT/MID/SUP
Lulu:SUP/MID/TOP
Lux:SUP/MID
Malphite:TOP/SUP/MID
Malzahar:MID
Maokai:SUP/TOP/JGL
Mel:MID/SUP
Milio:SUP
Miss Fortune:BOT/SUP
Mordekaiser:TOP
Morgana:SUP/MID/JGL
Naafiri:MID/JGL
Nami:SUP
Nasus:TOP
Nautilus:SUP/JGL/TOP
Neeko:MID/SUP/JGL
Nidalee:JGL
Nilah:BOT
Nocturne:JGL
Olaf:TOP/JGL
Orianna:MID
Ornn:TOP
Pantheon:TOP/SUP/JGL/MID
Poppy:TOP/JGL/SUP
Pyke:SUP
Qiyana:MID/JGL
Quinn:TOP
Rakan:SUP
Rammus:JGL
Rek'Sai:JGL
Rell:SUP/JGL
Renata Glasc:SUP
Renekton:TOP
Riven:TOP
Rumble:TOP/MID/JGL
Ryze:MID/TOP
Sejuani:JGL/TOP
Senna:SUP/BOT
Seraphine:SUP/BOT/MID
Sett:TOP/SUP
Shen:TOP/SUP
Shyvana:JGL/TOP
Singed:TOP
Sion:TOP
Sivir:BOT
Skarner:JGL/TOP
Smolder:BOT/MID
Sona:SUP
Soraka:SUP
Swain:SUP/MID/TOP/BOT
Sylas:MID/JGL
Syndra:MID
Tahm Kench:SUP/TOP
Taliyah:MID/JGL
Talon:MID/JGL
Taric:SUP
Thresh:SUP
Tristana:BOT/MID
Trundle:JGL/TOP
Tryndamere:TOP
Twisted Fate:MID
Twitch:BOT/JGL
Udyr:JGL/TOP
Urgot:TOP
Varus:BOT/MID
Vayne:BOT/TOP
Veigar:MID/BOT/SUP
Vex:MID
Vi:JGL
Viego:JGL
Viktor:MID
Vladimir:TOP/MID
Volibear:TOP/JGL
Warwick:JGL/TOP
Wukong:TOP/JGL
Xayah:BOT
Xerath:MID/SUP
Xin Zhao:JGL
Yasuo:MID/BOT/TOP
Yone:MID/TOP
Yorick:TOP
Yunara:BOT
Yuumi:SUP
Zaahen:?
Zac:JGL/TOP/SUP
Zed:MID
Zeri:BOT
Ziggs:MID/BOT
Zilean:SUP/MID
Zoe:MID/SUP
Zyra:SUP/JGL
"""

ALLOWED = {}
for _line in TABLE.strip().splitlines():
    _name, _roles = _line.rsplit(":", 1)
    ALLOWED[_name] = set(ROLES) if _roles == "?" else set(_roles.split("/"))  # "?" = unknown champion

def valid_assignments(champs):
    """All ways to give the 5 champions 5 distinct roles, each inside the champion's allowed set."""
    out = []
    for perm in itertools.permutations(ROLES):
        if all(perm[i] in ALLOWED.get(c, set(ROLES)) for i, c in enumerate(champs)):
            out.append(perm)
    return out

def best_by_prior(players, options, prior):
    """Pick the option whose roles best match each player's own history. None if tied."""
    scored = []
    for perm in options:
        s = sum(prior[p].get(perm[i], 0) for i, p in enumerate(players))
        scored.append((s, perm))
    scored.sort(reverse=True)
    if len(scored) > 1 and scored[0][0] == scored[1][0]:
        return None
    return scored[0][1]

def main():
    import duckdb
    con = duckdb.connect("data/grid.duckdb")
    rows = con.execute("""
        SELECT r.game_id, r.team_id, r.player_id, r.character_name
        FROM rosters r JOIN games g ON g.game_id = r.game_id
        WHERE g.session_valid = 'True' AND r.character_name IS NOT NULL
    """).fetchall()

    groups = collections.defaultdict(list)
    for gid, tid, pid, cname in rows:
        groups[(gid, tid)].append((pid, cname))

    missing = sorted({c for g in groups.values() for _, c in g if c not in ALLOWED})
    stats = collections.Counter()
    prior = collections.defaultdict(collections.Counter)
    result, pending = {}, []

    for key, members in groups.items():
        if len(members) != 5:
            stats["skipped_not_5_players"] += 1
            continue
        players = [p for p, _ in members]
        champs = [c for _, c in members]
        options = valid_assignments(champs)
        if len(options) == 1:
            result[key] = (players, champs, options[0], "unique")
            for p, r in zip(players, options[0]):
                prior[p][r] += 1
            stats["unique"] += 1
        elif len(options) == 0:
            stats["no_valid_assignment"] += 1
        else:
            pending.append((key, players, champs, options))

    for key, players, champs, options in pending:
        pick = best_by_prior(players, options, prior)
        if pick is None:
            stats["ambiguous_unresolved"] += 1
        else:
            result[key] = (players, champs, pick, "player_history")
            stats["resolved_by_player_history"] += 1

    con.execute("""CREATE OR REPLACE TABLE roster_role (game_id VARCHAR, team_id VARCHAR,
                   player_id VARCHAR, character_name VARCHAR, role VARCHAR, method VARCHAR)""")
    out = []
    for (gid, tid), (players, champs, perm, method) in result.items():
        for p, c, r in zip(players, champs, perm):
            out.append((gid, tid, p, c, r, method))
    con.executemany("INSERT INTO roster_role VALUES (?,?,?,?,?,?)", out)

    print("team-games considered:", len(groups))
    for k, v in sorted(stats.items()):
        print(f"  {k}: {v}")
    print("champion names in rosters but not in the role table:", missing)
    print("rows per role (should be roughly equal):",
          con.execute("SELECT role, COUNT(*) FROM roster_role GROUP BY 1 ORDER BY 1").fetchall())
    con.close()

if __name__ == "__main__":
    main()