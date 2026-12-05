"""Print the STRUCTURE (key names, event type labels, counts) of one GRID series file.
Never prints data values, so the output is safe to share."""
import sys, json, collections

path = sys.argv[1]
if path.endswith(".zst"):
    import zstandard, io
    raw = open(path, "rb")
    stream = io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(raw), encoding="utf-8")
else:
    stream = open(path, encoding="utf-8")

def shape(x, depth=0):
    if isinstance(x, dict):
        return {k: (shape(v, depth + 1) if depth < 2 else type(v).__name__) for k, v in x.items()}
    if isinstance(x, list):
        return [shape(x[0], depth + 1)] if x else []
    return type(x).__name__

def find(x, key, path=""):
    if isinstance(x, dict):
        if key in x:
            return path + "/" + key, x[key]
        for k, v in x.items():
            r = find(v, key, path + "/" + k)
            if r: return r
    elif isinstance(x, list):
        for i, v in enumerate(x[:3]):
            r = find(v, key, path + f"[{i}]")
            if r: return r
    return None

lines, types, first_shape, draft = 0, collections.Counter(), None, None
for line in stream:
    line = line.strip()
    if not line: continue
    obj = json.loads(line)
    lines += 1
    if first_shape is None: first_shape = shape(obj)
    evs = obj.get("events") if isinstance(obj, dict) else None
    if isinstance(evs, list):
        for e in evs:
            if isinstance(e, dict): types[e.get("type")] += 1
    elif isinstance(obj, dict):
        types[obj.get("type")] += 1
    if draft is None:
        draft = find(obj, "draftActions")

print("lines:", lines)
print("first line shape:", json.dumps(first_shape, indent=1)[:2500])
print("\nevent types (top 40):")
for t, n in types.most_common(40): print(f"  {n:6d}  {t}")
print("\ndraftActions found at:", draft[0] if draft else None)
if draft and isinstance(draft[1], list) and draft[1]:
    print("draftActions count:", len(draft[1]))
    print("one draftAction shape:", json.dumps(shape(draft[1][0]), indent=1))