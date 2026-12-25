"""notes.txt (Wilson) + cano.txt (Cano), page|chapter|fact|tags -> notes.json, one record per line."""
import json
CANO = {"مدخل": 19, "خاتمة": 24}
rows = []
for name in ("notes.txt", "cano.txt"):
    part = []
    for line in open(name, encoding="utf-8"):
        p, ch, fact, tags = line.rstrip("\n").split("|")
        if name == "cano.txt":
            c, tags = CANO.get(ch) or 19 + int(ch), tags + " كانو"
        else:
            c = 0 if ch == "تمهيد" else int(ch)
        part.append({"p": int(p), "c": c, "f": fact, "t": tags})
    rows += sorted(part, key=lambda r: r["p"])
open("notes.json", "w", encoding="utf-8").write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n]\n")
print(len(rows), "notes")
