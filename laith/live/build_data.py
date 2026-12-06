"""Snapshot of real FPL numbers for Laith's live page -> players.json.
Run before every live:  python3 laith/live/build_data.py
Source: official FPL API (bootstrap-static + fixtures). No third-party data."""
import json, os, unicodedata, urllib.request

API = "https://fantasy.premierleague.com/api"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "players.json")
POS = {1: "حارس", 2: "دفاع", 3: "وسط", 4: "هجوم"}

# Arabic names/spellings people type in comments (key = FPL web_name)
AR = {
 "Haaland": ["هالاند", "هولاند"], "De Cuyper": ["دي كاوبر", "ديكاوبر", "دي كايبر"], "Groß": ["غروس", "جروس", "قروس"],
 "Rogers": ["روجرز"], "Raya": ["رايا"], "Calafiori": ["كالافيوري"], "Tavernier": ["تافيرنير", "تافرنير"],
 "Wirtz": ["فيرتز", "ويرتز", "فيرتس"], "Evanilson": ["ايفانيلسون"], "N.Jackson": ["جاكسون"], "Gabriel": ["غابرييل", "جابرييل", "قابرييل"],
 "Isak": ["ايزاك", "ايساك"], "Verbruggen": ["فيربروغن", "فيربروخن"], "Van Hecke": ["فان هيكي", "فان هيك"],
 "Calvert-Lewin": ["كالفرت لوين", "كالفرت", "لوين"], "Barnes": ["بارنز", "بارنس"], "Konsa": ["كونسا"], "João Pedro": ["جواو بيدرو", "جاو بيدرو"],
 "Cherki": ["شيركي", "شرقي"], "B.Fernandes": ["برونو", "فيرنانديز", "فرنانديز"], "Palmer": ["بالمر"], "Gvardiol": ["غفارديول", "جفارديول", "قفارديول"],
 "Kinsky": ["كينسكي"], "Szoboszlai": ["سوبوسلاي", "سوبوسلاى", "سوبو"], "Virgil": ["فان دايك", "فيرجيل"], "Vuskovic": ["فوسكوفيتش", "فوشكوفيتش"],
 "Ødegaard": ["اوديغارد", "اوديجارد", "اوديقارد"], "Gibbs-White": ["جيبس وايت", "جبس وايت", "قبس وايت", "جيبس", "جبس"],
 "Muharemović": ["موهاريموفيتش"], "Mbeumo": ["مبيومو", "مبومو"], "Rice": ["رايس"], "Guéhi": ["غيهي", "جيهي"], "Tarkowski": ["تاركوفسكي"],
 "Pickford": ["بيكفورد"], "Cunha": ["كونيا", "كونها"], "Havertz": ["هافيرتز", "هافرتز"], "A.Becker": ["اليسون", "بيكر"],
 "Donnarumma": ["دوناروما"], "Semenyo": ["سيمينيو", "سمينيو"], "Gakpo": ["غاكبو", "جاكبو", "قاكبو"], "Saka": ["ساكا"], "Wissa": ["ويسا"],
 "Pedro Porro": ["بورو"], "Van de Ven": ["فان دي فين"], "Doku": ["دوكو"], "Enzo": ["انزو"], "Barcola": ["باركولا"], "McGinn": ["ماكجين", "ماكقين"],
 "Robertson": ["روبرتسون"], "Mitchell": ["ميتشل"], "White": ["بن وايت"], "Dewsbury-Hall": ["ديوسبري هول", "ديوسبري"], "Schade": ["شادي"],
 "Kelleher": ["كيليهر"], "Hall": ["لويس هول"], "Murillo": ["موريلو"], "Muñoz": ["مونيوز"], "Leno": ["لينو"], "Okafor": ["اوكافور"],
 "Manzambi": ["مانزامبي"], "Ndiaye": ["انداي"], "Mykolenko": ["ميكولينكو"], "Hume": ["هيوم"], "Anderson": ["اندرسون"], "Gomez": ["غوميز", "جوميز"],
 "Trafford": ["ترافورد"], "Belloumi": ["بلومي"], "McBurnie": ["ماكبيرني"], "Branthwaite": ["برانثويت"], "Neto": ["نيتو"], "Thiago": ["تياغو", "تياجو"],
}

def get(path):
    req = urllib.request.Request(f"{API}/{path}", headers={"User-Agent": "laith-live"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)

def latin(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c)).lower()

def main():
    boot, fixtures = get("bootstrap-static/"), get("fixtures/?future=1")
    teams = {t["id"]: t["short_name"] for t in boot["teams"]}
    nxt = next(e for e in boot["events"] if e["is_next"])
    upcoming = {}
    for f in sorted(fixtures, key=lambda f: (f["event"] or 99, f["kickoff_time"] or "")):
        if not f["event"]:
            continue
        upcoming.setdefault(f["team_h"], []).append({"opp": teams[f["team_a"]], "home": True, "fdr": f["team_h_difficulty"], "gw": f["event"]})
        upcoming.setdefault(f["team_a"], []).append({"opp": teams[f["team_h"]], "home": False, "fdr": f["team_a_difficulty"], "gw": f["event"]})
    players = []
    for p in boot["elements"]:
        if p["minutes"] == 0 and float(p["selected_by_percent"]) < 1 and p["web_name"] not in AR:
            continue
        players.append({
            "id": p["id"], "en": p["web_name"], "ar": (AR.get(p["web_name"]) or [None])[0],
            "alias": AR.get(p["web_name"], []) + sorted({latin(p["web_name"]), latin(p["second_name"])}),
            "team": teams[p["team"]], "pos": POS[p["element_type"]], "price": p["now_cost"] / 10,
            "form": float(p["form"]), "pts": p["total_points"], "g": p["goals_scored"], "a": p["assists"],
            "cs": p["clean_sheets"], "mins": p["minutes"], "xp": float(p["ep_next"] or 0),
            "own": float(p["selected_by_percent"]), "status": p["status"], "news": p["news"],
            "next": upcoming.get(p["team"], [])[:3],
        })
    snap = {"gw": nxt["id"], "deadline": nxt["deadline_time"], "source": "fantasy.premierleague.com", "players": players}
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(snap, f, ensure_ascii=False, separators=(",", ":"))
    print(f"GW{nxt['id']}: {len(players)} players, {sum(1 for p in players if p['ar'])} with Arabic names -> {OUT}")

if __name__ == "__main__":
    main()
