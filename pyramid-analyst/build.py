"""notes.txt (page|chapter|fact|tags) -> notes.json, one record per line."""
import json
rows = []
for line in open("notes.txt", encoding="utf-8"):
    p, ch, fact, tags = line.rstrip("\n").split("|")
    rows.append({"p": int(p), "c": 0 if ch == "تمهيد" else int(ch), "f": fact, "t": tags})
rows.sort(key=lambda r: r["p"])
open("notes.json", "w", encoding="utf-8").write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n]\n")
print(len(rows), "notes")
