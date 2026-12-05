"""Structure-only look at draft events, plus games-per-file survey. Prints no data values."""
import sys, json, io, glob, collections

def lines(path):
    if path.endswith(".zst"):
        import zstandard
        f = open(path, "rb")
        s = io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(f), encoding="utf-8")
    else:
        s = open(path, encoding="utf-8")
    for l in s:
        l = l.strip()
        if l:
            yield json.loads(l)

def shape(x, d=0, maxd=6):
    if isinstance(x, dict):
        return {k: (shape(v, d + 1, maxd) if d < maxd else type(v).__name__) for k, v in x.items()}
    if isinstance(x, list):
        return [shape(x[0], d + 1, maxd)] if x else []
    return type(x).__name__

def events(path):
    for obj in lines(path):
        for e in obj.get("events", []):
            if isinstance(e, dict):
                yield e

path, folder = sys.argv[1], sys.argv[2]

first = next(lines(path))
try:
    da = first["events"][0]["target"]["state"]["draftActions"]
    print("draftActions in first snapshot:", type(da).__name__, "len", len(da))
except Exception as ex:
    print("draftActions path failed:", repr(ex))

shown = set()
for e in events(path):
    t = e.get("type")
    if t in ("team-picked-character", "team-banned-character", "series-started-game") and t not in shown:
        shown.add(t)
        print("\n==", t)
        print(json.dumps(shape(e), indent=1)[:2500])

print("\nSurvey of first 40 files: games / picks / bans per file")
files = sorted(glob.glob(folder + "/*.zst"))[:40]
dist = collections.Counter()
for fp in files:
    c = collections.Counter()
    for e in events(fp):
        t = e.get("type")
        if t in ("series-started-game", "team-picked-character", "team-banned-character"):
            c[t] += 1
    key = (c["series-started-game"], c["team-picked-character"], c["team-banned-character"])
    dist[key] += 1
for (g, p, b), n in sorted(dist.items()):
    print(f"  games={g} picks={p} bans={b}  -> {n} files")