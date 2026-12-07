"""Snapshot of real FPL numbers for Laith's live page -> players.json.
Run before every live:  python3 laith/live/build_data.py
Source: official FPL API (bootstrap-static + fixtures). No third-party data."""
import re, json, os, unicodedata, urllib.request

API = "https://fantasy.premierleague.com/api"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "players.json")
POS = {1: "حارس", 2: "دفاع", 3: "وسط", 4: "هجوم"}

# Arabic names/spellings people type in comments (key = FPL web_name)
AR = {
 "Haaland": ["هالاند", "هالند", "هولاند", "هولند"], "De Cuyper": ["دي كاوبر", "ديكاوبر", "دي كايبر"], "Groß": ["غروس", "جروس", "قروس"],
 "Rogers": ["روجرز"], "Raya": ["رايا"], "Calafiori": ["كالافيوري"], "Tavernier": ["تافيرنير", "تافرنير"],
 "Wirtz": ["فيرتز", "ويرتز", "فيرتس"], "Evanilson": ["ايفانيلسون"], "N.Jackson": ["جاكسون"], "Gabriel": ["غابرييل", "جابرييل", "قابرييل"],
 "Isak": ["ايزاك", "ايساك"], "Verbruggen": ["فيربروغن", "فيربروخن"], "Van Hecke": ["فان هيكي", "فان هيك"],
 "Calvert-Lewin": ["كالفرت لوين", "كالفرت", "لوين"], "Barnes": ["بارنز", "بارنس"], "Konsa": ["كونسا"], "João Pedro": ["جواو بيدرو", "جاو بيدرو"],
 "Cherki": ["شيركي", "شرقي", "تشيركي"], "Gyökeres": ["غيوكيرس", "جيوكيريس", "يوكيريس", "غيوكريس", "جيوكرس", "يوكرس"], "B.Fernandes": ["برونو", "فيرنانديز", "فرنانديز"], "Palmer": ["بالمر", "پالمر"], "Gvardiol": ["غفارديول", "جفارديول", "قفارديول"],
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
 "Marmoush": ["مرموش", "عمر مرموش"], "Mazraoui": ["مزراوي"], "Kudus": ["قدوس", "كودوس"], "Saliba": ["صليبا", "ساليبا"],
 "Mac Allister": ["ماك اليستر", "ماكاليستر", "ماك الستر"], "Watkins": ["واتكنز", "واتكينز"], "Elanga": ["ايلانغا", "ايلانجا"], "Mateta": ["ماتيتا"],
 "Mainoo": ["ماينو"], "Amad": ["اماد", "اماد ديالو"], "Zubimendi": ["زوبيمندي"], "Eze": ["ايزي"], "Madueke": ["مادويكي"], "Tonali": ["تونالي"],
 "Merino": ["ميرينو"], "Wood": ["كريس وود"], "Mitoma": ["ميتوما"], "Welbeck": ["ويلبيك"], "Frimpong": ["فريمبونغ", "فريمبونج"], "Foden": ["فودن", "فودين"],
 "Richarlison": ["ريشارليسون"], "Solanke": ["سولانكي"], "Bruno G.": ["غيماريش", "برونو غيماريش", "جيماريش"], "Kerkez": ["كيركيز", "كيركز"],
 "Lacroix": ["لاكروا"], "Dalot": ["دالوت"], "Iwobi": ["ايوبي"], "Diop": ["ديوب"], "Ouattara": ["واتارا"],
}

# how Laith says the name: English, as fans say it (accent handled by the voice model)
SAY = {"B.Fernandes": "Bruno Fernandes", "Bruno G.": "Bruno Guimaraes", "Matheus N.": "Matheus Nunes", "Virgil": "Virgil van Dijk", "N.Jackson": "Nicolas Jackson", "A.Becker": "Alisson",
       "João Pedro": "Joao Pedro", "Pedro Porro": "Pedro Porro", "Enzo": "Enzo Fernandez", "E.Le Fée": "Le Fee"}

def spoken(p):
    w = p["web_name"]
    if w in SAY:
        return SAY[w]
    w = re.sub(r"^(?:[A-Z]\.\s*)+", "", w)          # "M.Sangaré", "P.M.Sarr", "G. Pickford" -> surname
    w = re.sub(r"\.(?:Jr|[A-Z])$", "", w).strip()     # "Kroupi.Jr", "Tóth.A", "Jocelin.T"
    w = latin(w.replace("ß", "ss").replace("ø", "o").replace("Ø", "O").replace("ı", "i"))
    return re.sub(r"(^|[\s\-'])([a-z])", lambda m: m.group(1) + m.group(2).upper(), w.lower())  # O'Reilly, Rak-Sakyi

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
        players.append({
            "id": p["id"], "en": p["web_name"], "ar": (AR.get(p["web_name"]) or [None])[0], "say": spoken(p),
            "alias": AR.get(p["web_name"], []) + sorted({latin(p["web_name"]), latin(p["second_name"]), latin(p["web_name"]).split(".")[-1]}),
            "first": latin(p["first_name"]), "code": p["code"],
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
