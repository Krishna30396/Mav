"""MAV demo console server (DPR §10: "a simple web console plays the part of the concierge
and operations team, and building systems are simulated from that console").

Run:  python server.py        → open http://localhost:5700 on the laptop,
      and put http://<laptop-LAN-IP>:5700 into the app's Profile → Demo console.
Standard library only (Python 3.10+). World state is in memory; POST /api/reset re-seeds it.
Uploaded photos and people photos are kept on disk under console/data/.
API contract: mav-ios/docs/api-contract-v2.md
"""
import base64, copy, html, json, os, re, secrets, socket, threading, time, urllib.request, uuid
from datetime import datetime, timedelta, timezone
from email import policy
from email.parser import BytesParser
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlparse, parse_qs

PORT = int(os.environ.get("PORT", 5700))
HERE = Path(__file__).resolve().parent
DATA = HERE / "data"
MEDIA = DATA / "media"
ASSETS = HERE / "assets"
RES = HERE.parent / "MAV" / "Sources" / "MAV" / "Resources"
MEDIA.mkdir(parents=True, exist_ok=True)

LOCK = threading.RLock()
VERSION = [1]
LAST_SEEN = {}
STARTED = time.time()
IST = timezone(timedelta(hours=5, minutes=30))
MAX_BODY = 20 * 1024 * 1024
MAX_PHOTO = 15 * 1024 * 1024

# Response SLA in minutes: the technician must have ARRIVED (or the job be done) by the deadline.
SLA = {"Electrical": 120, "Plumbing": 120, "HVAC": 240, "Carpentry": 240,
       "Car care": 120, "Concierge": 60, "Amenity": 30, "Housekeeping": 120}
REPAIR_CATEGORIES = {"Electrical", "Plumbing", "HVAC", "Carpentry", "Lift", "Common area"}

# QR codes fixed in common areas: a resident scans one to report something there. The code carries only the spot id;
# where it is comes from here, so the console always knows the exact place.
QR_SPOTS = {
    "IRIS-T1-LIFT-A": {"community": "iris", "kind": "Lift", "place": "Tower 1 · Passenger lift A",
                       "short": "Lift A, Tower 1", "category": "Lift"},
    "IRIS-T1-F12": {"community": "iris", "kind": "Floor", "place": "Tower 1 · Floor 12 · Lift lobby and corridor",
                    "short": "Floor 12, Tower 1", "category": "Common area"},
}


def qr_payload(spot_id):
    return f"mav://report?spot={spot_id}&community={QR_SPOTS[spot_id]['community']}"
OPEN_FOR_SLA = {"raised", "assigned", "on_way"}          # still waiting for someone to arrive
SURFACES = {"wall", "floor", "ceiling", "window", "door", "glass", "railing", "skirting", "fixture"}
# Level 1 goes to the community's Residence Manager when the response SLA lapses; level 2 goes to the
# Head of Facilities if nobody has arrived after a further window (the SLA again, at most 60 min).
ESCALATION_L2_MAX_MIN = 60
TRANSITIONS = {
    "raised": {"assigned", "cancelled"},
    "assigned": {"on_way", "arrived", "done", "raised", "cancelled"},
    "on_way": {"arrived", "done", "cancelled"},
    "arrived": {"done", "cancelled"},
    "done": {"rated"},            # "assigned" only through /confirm {fixed:false}
    "rated": set(),
    "cancelled": set(),
}
STATUS_LABEL = {"raised": "Received", "assigned": "Assigned", "on_way": "On the way", "arrived": "Arrived",
                "done": "Done", "rated": "Done", "cancelled": "Cancelled"}
STAGES = ["received", "assigned", "on_way", "arrived", "done"]
STAGE_OF = {"raised": "received", "assigned": "assigned", "on_way": "on_way", "arrived": "arrived",
            "done": "done", "rated": "done", "cancelled": "cancelled"}
SETTINGS = {"demoSlaMinutes": None}


class ApiError(Exception):
    def __init__(self, code, msg):
        super().__init__(msg)
        self.code, self.msg = code, msg


CHANGED = threading.Condition()


def bump():
    VERSION[0] += 1
    with CHANGED:
        CHANGED.notify_all()        # wakes long-polls (/api/updates) and streams (/api/stream)


def now():
    return time.time()


def new_id(prefix):
    return f"{prefix}-{uuid.uuid4().hex[:8]}"


def initials(name):
    parts = [p for p in re.split(r"[\s\-]+", str(name or "")) if p and p[0].isalpha()]
    return ("".join(p[0] for p in parts[:2]) or "?").upper()


# ---------------------------------------------------------------- time labels (IST)

def ist(ts):
    return datetime.fromtimestamp(ts, IST)


def clock(ts, meridiem=True):
    d = ist(ts)
    h = d.hour % 12 or 12
    s = f"{h}:{d.minute:02d}"
    return f"{s} {'AM' if d.hour < 12 else 'PM'}" if meridiem else s


def day_label(ts):
    d, today = ist(ts).date(), ist(now()).date()
    if d == today:
        return "Today"
    if d == today + timedelta(days=1):
        return "Tomorrow"
    if d == today - timedelta(days=1):
        return "Yesterday"
    return f"{d:%a} {d.day} {d:%b}"


def when_label(ts):
    return f"{day_label(ts)} · {clock(ts)}"


def window_label(s, e):
    if ist(s).date() == ist(e).date():
        same = (ist(s).hour < 12) == (ist(e).hour < 12)
        return f"{day_label(s)} · {clock(s, not same)} – {clock(e)}"
    return f"{when_label(s)} – {when_label(e)}"


def date_label(ts):
    d = ist(ts)
    return f"{d.day} {d:%b}"


# ---------------------------------------------------------------- people (photos persisted)

PEOPLE_FILE = DATA / "people.json"
PEOPLE = {
    "meera": {"name": "Meera Iyer", "role": "Residence Manager", "kind": "manager", "community": "iris",
              "message": "Anything for your home, the Sky Island or your guests, ask me here."},
    "wave-desk": {"name": "Wave Concierge", "role": "Concierge desk", "kind": "manager", "community": "wave",
                  "message": "Book, ask or report anything here."},
    "ravi": {"name": "Ravi Kumar", "role": "Electrician", "kind": "technician", "categories": ["Electrical"]},
    "suresh": {"name": "Suresh Reddy", "role": "Plumber", "kind": "technician", "categories": ["Plumbing"]},
    "imran": {"name": "Imran Khan", "role": "HVAC technician", "kind": "technician", "categories": ["HVAC"]},
    "joseph": {"name": "Joseph D'Souza", "role": "Carpenter", "kind": "technician", "categories": ["Carpentry"]},
    "valet": {"name": "Valet team", "role": "Car care", "kind": "technician",
              "categories": ["Car care", "Concierge", "Housekeeping"]},
    "sanjay": {"name": "Sanjay Menon", "role": "Head of Facilities", "kind": "supervisor"},
}
# Technician roster: data/technicians.json (monograms only; real photos are uploaded on Team).
ROSTER_FILE = DATA / "technicians.json"
try:
    for _t in json.loads(ROSTER_FILE.read_text("utf-8")).get("technicians", []):
        if _t.get("id") and _t.get("name"):
            PEOPLE[_t["id"]] = {"name": _t["name"], "role": _t.get("role") or _t.get("trade") or "Technician",
                                "kind": "technician", "trade": _t.get("trade"), "phone": _t.get("phone"),
                                "categories": list(_t.get("categories") or [])}
except FileNotFoundError:
    pass
except Exception as _e:
    print(f"data/technicians.json not read: {_e}")
for _pid, _p in PEOPLE.items():
    _p.update(id=_pid, photoUrl=None, initials=initials(_p["name"]))
try:
    for _pid, _v in json.loads(PEOPLE_FILE.read_text("utf-8")).items():
        if _pid in PEOPLE and isinstance(_v, dict):
            url = _v.get("photoUrl")
            if url and (HERE / "data" / "media" / url.rsplit("/", 1)[-1]).is_file():
                PEOPLE[_pid]["photoUrl"] = url
except Exception:
    pass


def save_people():
    PEOPLE_FILE.write_text(json.dumps({k: {"photoUrl": v["photoUrl"]} for k, v in PEOPLE.items()}, indent=1), "utf-8")


def person(pid):
    p = PEOPLE.get(pid)
    if not p:
        return None
    v = {k: p[k] for k in ("id", "name", "role", "kind", "initials", "photoUrl")}
    if p["kind"] == "technician":
        v.update(trade=p.get("trade") or p["role"], phone=p.get("phone"), categories=p.get("categories") or [])
    return v


def manager_id(cid):
    return "meera" if cid == "iris" else "wave-desk"


def person_by_name(name):
    for pid, p in PEOPLE.items():
        if p["name"].lower() == str(name or "").strip().lower():
            return pid
    return None


def people_for(cid):
    mgr = manager_id(cid)
    m = person(mgr)
    m["message"] = PEOPLE[mgr]["message"]
    return {"manager": m,
            "technicians": [person(k) for k, p in PEOPLE.items() if p["kind"] == "technician"],
            "estateManager": person("sanjay"), "headOfFacilities": person("sanjay")}


# ---------------------------------------------------------------- sample content (clearly sample)

HOME_LABEL = {"iris": "Tower 1 · Flat D", "wave": "Tower 3 · Residence 1904"}
PROFILES = {
    "iris": {
        "sample": True,
        "resident": {"name": "Ananya Rao", "firstName": "Ananya", "role": "Owner",
                     "phoneMasked": "+91 98••• ••210", "initials": "AR"},
        "home": {"community": "iris", "label": "Tower 1 · Flat D", "tower": "Tower 1", "unit": "Flat D", "code": "T1-D",
                 "type": None, "address": "IRIS by Raghava, Raidurg, Hyderabad", "modelled": True},
        "family": [
            {"id": "f1", "name": "Rohan Rao", "relation": "Spouse", "initials": "RR", "photoUrl": None},
            {"id": "f2", "name": "Ira Rao", "relation": "Daughter", "initials": "IR", "photoUrl": None},
            {"id": "f3", "name": "Kamala Rao", "relation": "Mother-in-law", "initials": "KR", "photoUrl": None},
        ],
        "vehicles": [
            {"id": "v1", "make": "Mercedes-Benz", "model": "GLE 300d", "colour": "Obsidian black",
             "plate": "TS 07 •• 4821", "parking": "Basement B2 · Bay 14"},
            {"id": "v2", "make": "Hyundai", "model": "Ioniq 5", "colour": "Gravity gold",
             "plate": "TS 09 •• 3307", "parking": "Basement B2 · Bay 15 (EV charger)"},
        ],
    },
    "wave": {
        "sample": True,
        "resident": {"name": "Ananya Rao", "firstName": "Ananya", "role": "Owner",
                     "phoneMasked": "+91 98••• ••210", "initials": "AR"},
        "home": {"community": "wave", "label": "Tower 3 · Residence 1904", "tower": "Tower 3", "unit": "Residence 1904",
                 "code": "T3-1904", "type": "3 BHK · 1,660 sq ft", "address": "Wave by Raghava, Kollur, Hyderabad",
                 "modelled": False},
        "family": [
            {"id": "f1", "name": "Rohan Rao", "relation": "Spouse", "initials": "RR", "photoUrl": None},
            {"id": "f2", "name": "Ira Rao", "relation": "Daughter", "initials": "IR", "photoUrl": None},
        ],
        "vehicles": [
            {"id": "v1", "make": "Toyota", "model": "Innova Hycross", "colour": "Silver",
             "plate": "TS 08 •• 1190", "parking": "Basement 1 · Bay 212"},
        ],
    },
}

PROMISE_CATEGORIES = ["Your home", "Tower", "Community"]
CATEGORY_LABEL = {"iris": {"Your home": "Tower 1 · Flat D", "Tower": "Tower 1", "Community": "IRIS by Raghava"},
                  "wave": {"Your home": "Tower 3 · Residence 1904", "Tower": "Tower 3", "Community": "Wave by Raghava"}}


def _cert(cid, pid, slug, title):
    f = f"{cid}-{pid}-{slug}"
    return {"type": "certificate", "title": title, "url": f"/assets/certificates/{f}.png",
            "pdfUrl": f"/assets/certificates/{f}.pdf", "asset": None, "sample": True}


def _photo(asset, title):
    return {"type": "photo", "title": title, "url": f"/assets/brochure/{asset}.jpg", "pdfUrl": None,
            "asset": asset, "sample": True}


LEDGER = {
    "iris": [
        {"id": "p4", "category": "Your home", "title": "Air-conditioning in every room",
         "detail": "Units commissioned and tested in all rooms of Flat D.", "deliveredOn": "21 Nov 2026",
         "signedOffBy": "MEP Lead", "evidenceSummary": "Commissioning certificate, owner-signed",
         "heroAsset": "brochure-residence-bedroom",
         "evidence": [_cert("iris", "p4", "ac-commissioning", "Commissioning certificate: air-conditioning"),
                      _photo("brochure-residence-bedroom", "Bedroom, as handed over")]},
        {"id": "p5", "category": "Your home", "title": "Specified flooring and fittings",
         "detail": "Flooring, sanitaryware and fittings match the specification schedule.", "deliveredOn": "21 Nov 2026",
         "signedOffBy": "Handover Engineer", "evidenceSummary": "Specification checklist with brand and model numbers",
         "heroAsset": None,
         "evidence": [_cert("iris", "p5", "spec-checklist", "Specification checklist: Flat D")]},
        {"id": "p2", "category": "Tower", "title": "Four homes per floor",
         "detail": "On each of the 45 floors.", "deliveredOn": "30 Sep 2026",
         "signedOffBy": "Chief Architect", "evidenceSummary": "As-built floor plates",
         "heroAsset": "brochure-towers-twin",
         "evidence": [_cert("iris", "p2", "floor-plate", "As-built floor plate: typical floor"),
                      _photo("brochure-towers-twin", "The towers at dusk")]},
        {"id": "p3", "category": "Tower", "title": "Double-height arrival lobby",
         "detail": "Concierge desk and lounge at the ground floor.", "deliveredOn": "18 Oct 2026",
         "signedOffBy": "Interiors Lead", "evidenceSummary": "Photographs and snag closure",
         "heroAsset": "brochure-tower-lobby-copper",
         "evidence": [_cert("iris", "p3", "snag-closure", "Snag closure report: Tower 1 lobby"),
                      _photo("brochure-tower-lobby-copper", "Arrival lobby"),
                      _photo("iris-tower-lobby", "Lobby lounge")]},
        {"id": "p1", "category": "Community", "title": "Sky Island linking all three towers",
         "detail": "Landscaped level with water garden, forest walk and social pods.", "deliveredOn": "12 Oct 2026",
         "signedOffBy": "Project Director", "evidenceSummary": "Occupancy certificate and site photographs",
         "heroAsset": "iris-sky-island-water-garden",
         "evidence": [_cert("iris", "p1", "occupancy", "Occupancy certificate: Sky Island level"),
                      _photo("iris-sky-island-water-garden", "Water garden, as completed"),
                      _photo("iris-sky-island-aerial", "The Sky Island from above")]},
        {"id": "p6", "category": "Community", "title": "100% power backup",
         "detail": "Backup for homes and common areas.", "deliveredOn": "5 Nov 2026",
         "signedOffBy": "Facility Head", "evidenceSummary": "DG load-test report",
         "heroAsset": None,
         "evidence": [_cert("iris", "p6", "dg-load-test", "DG load-test report")]},
    ],
    "wave": [
        {"id": "w3", "category": "Your home", "title": "3 BHK, 1,660 sq ft carpet as sold",
         "detail": "Measured at handover against the agreement.", "deliveredOn": "20 Nov 2026",
         "signedOffBy": "Handover Engineer", "evidenceSummary": "Measurement sheet, owner-signed",
         "heroAsset": None,
         "evidence": [_cert("wave", "w3", "measurement", "Measurement sheet: Residence 1904")]},
        {"id": "w1", "category": "Tower", "title": "Sky Bridge on the 19th floor",
         "detail": "Linking the towers, open to all residents.", "deliveredOn": "14 Oct 2026",
         "signedOffBy": "Project Director", "evidenceSummary": "Completion certificate and site photographs",
         "heroAsset": "wave-towers-hero",
         "evidence": [_cert("wave", "w1", "completion", "Completion certificate: Sky Bridge"),
                      _photo("wave-towers-skybridge", "The Sky Bridge"),
                      _photo("wave-towers-hero", "The towers")]},
        {"id": "w2", "category": "Community", "title": "Rooftop pool and café",
         "detail": "Pool, deck and poolside café on the clubhouse roof.", "deliveredOn": "2 Nov 2026",
         "signedOffBy": "MEP Lead", "evidenceSummary": "Commissioning report",
         "heroAsset": "wave-rooftop",
         "evidence": [_cert("wave", "w2", "commissioning", "Commissioning report: rooftop pool"),
                      _photo("wave-rooftop", "Rooftop pool and deck")]},
    ],
}
for _cid, _items in LEDGER.items():
    for _it in _items:
        _it["status"] = "delivered"
        _it["categoryLabel"] = CATEGORY_LABEL[_cid][_it["category"]]
        _it["heroUrl"] = f"/assets/brochure/{_it['heroAsset']}.jpg" if _it["heroAsset"] else None
        for _n, _e in enumerate(_it["evidence"], 1):
            _e["id"] = f"{_it['id']}-e{_n}"


def seed_notices(cid):
    t = now()
    if cid == "iris":
        rows = [("Water tank cleaning, Tower 1", "Water supply pauses on Thursday from 2 to 3 PM while the overhead tanks are cleaned.", t - 3 * 3600),
                ("Lift servicing on Saturday", "Lift 3 is serviced from 10 AM to noon. The other lifts run as usual.", t - 26 * 3600)]
    else:
        rows = [("Rooftop pool cleaning", "The rooftop pool is closed on Monday from 7 to 11 AM for routine cleaning.", t - 2 * 3600),
                ("Visitor parking", "Visitor parking moves to Basement 1 this week while the podium is resurfaced.", t - 30 * 3600)]
    return [{"id": new_id("N"), "title": a, "body": b, "ts": ts, "sample": True} for a, b, ts in rows]


# ---------------------------------------------------------------- Sky Island live feed (Open-Meteo, no key)

GEO = {"iris": (17.418, 78.338), "wave": (17.436, 78.226)}
FEED = {cid: {"provider": "Open-Meteo", "ok": False, "fetchedTs": None, "attemptTs": None, "error": None,
              "lat": GEO[cid][0], "lon": GEO[cid][1], "data": None} for cid in GEO}
WMO = {0: "Clear", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Fog",
       51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle", 56: "Freezing drizzle", 57: "Freezing drizzle",
       61: "Light rain", 63: "Rain", 65: "Heavy rain", 66: "Freezing rain", 67: "Freezing rain",
       71: "Light snow", 73: "Snow", 75: "Heavy snow", 77: "Snow grains", 80: "Light showers", 81: "Showers",
       82: "Heavy showers", 85: "Snow showers", 86: "Snow showers", 95: "Thunderstorm", 96: "Thunderstorm with hail",
       99: "Thunderstorm with hail"}


def fresh_sky(cid):
    base = ({"status": "open", "windKmh": 12, "tempC": 24, "aqi": 48, "note": "Calm and clear. All decks open.",
             "capacityNow": 18, "capacityMax": 60}
            if cid == "iris" else
            {"status": "open", "windKmh": 9, "tempC": 25, "aqi": 61, "note": "Pool deck open till 10 PM.",
             "capacityNow": 42, "capacityMax": 120})
    base.update({"conditions": None, "weatherCode": None, "gustKmh": None, "humidity": None, "isDay": None,
                 "sunriseTs": None, "sunriseLabel": None, "sunsetLabel": None,
                 "openUntil": "11 PM" if cid == "iris" else "10 PM",
                 "mode": "live", "source": "console", "updatedTs": now(), "feed": None})
    return base


def wind_status(w):
    return "closed" if w > 40 else "caution" if w > 25 else "open"


def live_note(cid, status, cond, temp):
    if status == "closed":
        return "Closed for high wind. We'll reopen as soon as it's safe."
    if status == "caution":
        return "Windy: the outer decks are closed, the inner garden is open." if cid == "iris" \
            else "Windy: the pool deck is closed, the café is open."
    return f"{cond or 'Calm'}, {temp}°. " + ("All decks open." if cid == "iris" else "The pool deck is open.")


def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "mav-poc-console/2"})
    with urllib.request.urlopen(req, timeout=8) as r:
        return json.loads(r.read().decode("utf-8"))


def fetch_weather(cid):
    lat, lon = GEO[cid]
    FEED[cid]["attemptTs"] = now()
    try:
        wx = fetch_json(f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}"
                        "&current=temperature_2m,relative_humidity_2m,is_day,weather_code,wind_speed_10m,wind_gusts_10m"
                        "&daily=sunrise,sunset&forecast_days=2&timezone=Asia%2FKolkata&timeformat=unixtime&wind_speed_unit=kmh")
        cur = wx["current"]
        data = {"tempC": int(round(cur["temperature_2m"])), "windKmh": int(round(cur["wind_speed_10m"])),
                "gustKmh": int(round(cur.get("wind_gusts_10m") or 0)), "humidity": cur.get("relative_humidity_2m"),
                "isDay": bool(cur.get("is_day")), "weatherCode": cur.get("weather_code"),
                "conditions": WMO.get(cur.get("weather_code"), "Clear"), "obsTs": float(cur.get("time") or now()),
                "sunrises": wx.get("daily", {}).get("sunrise") or [], "sunsets": wx.get("daily", {}).get("sunset") or []}
        try:
            aq = fetch_json(f"https://air-quality-api.open-meteo.com/v1/air-quality?latitude={lat}&longitude={lon}"
                            "&current=us_aqi&timezone=Asia%2FKolkata")
            if aq.get("current", {}).get("us_aqi") is not None:
                data["aqi"] = int(round(aq["current"]["us_aqi"]))
        except Exception:
            pass
        with LOCK:
            FEED[cid].update(ok=True, fetchedTs=now(), error=None, data=data)
            apply_feed(cid)
            bump()
    except Exception as e:
        with LOCK:
            FEED[cid].update(ok=False, error=f"{type(e).__name__}: {e}"[:200])
            apply_feed(cid)
            bump()


def apply_feed(cid):
    """Copy the latest feed values into the world's sky (caller holds LOCK)."""
    sky, f = WORLDS[cid]["sky"], FEED[cid]
    d = f["data"]
    sky["feed"] = {k: f[k] for k in ("provider", "ok", "fetchedTs", "error", "lat", "lon")}
    if not d:
        sky["source"] = "console"
        return
    fresh = f["ok"] and f["fetchedTs"] and now() - f["fetchedTs"] < 15 * 60
    sky.update(tempC=d["tempC"], conditions=d["conditions"], weatherCode=d["weatherCode"],
               humidity=d["humidity"], isDay=d["isDay"], gustKmh=d["gustKmh"])
    if "aqi" in d:
        sky["aqi"] = d["aqi"]
    t = now()
    nxt = [s for s in d["sunrises"] if s > t - 30 * 60]
    if nxt:
        sky["sunriseTs"], sky["sunriseLabel"] = float(nxt[0]), clock(nxt[0])
    sets = [s for s in d["sunsets"] if ist(s).date() == ist(t).date()]
    if sets:
        sky["sunsetLabel"] = clock(sets[0])
    if sky["mode"] == "live":
        sky["windKmh"] = d["windKmh"]
        sky["status"] = wind_status(d["windKmh"])
        sky["note"] = live_note(cid, sky["status"], d["conditions"], d["tempC"])
        sky["source"] = "live" if fresh else "cached"
        sky["updatedTs"] = d["obsTs"] if fresh else f["fetchedTs"]
    else:
        sky["source"] = "console"


# ---------------------------------------------------------------- worlds

def fresh_world(cid):
    return {"chat": [], "tickets": [], "guest": None, "sky": fresh_sky(cid), "bookings": [],
            "notices": seed_notices(cid), "invites": [], "queries": [], "gateLog": []}


WORLDS = {"iris": fresh_world("iris"), "wave": fresh_world("wave")}


def world(cid):
    if cid not in WORLDS:
        raise ApiError(400, "community must be 'iris' or 'wave'")
    return WORLDS[cid]


def find_ticket(tid):
    for cid, w in WORLDS.items():
        for t in w["tickets"]:
            if t["id"] == tid:
                return cid, t
    raise ApiError(404, "no such ticket")


def find_in(key, oid):
    for cid, w in WORLDS.items():
        for x in w[key]:
            if x["id"] == oid:
                return cid, x
    raise ApiError(404, f"no such {key[:-1]}")


def chat_add(w, frm, text, **extra):
    m = {"id": new_id("m"), "from": frm, "text": text, "ts": now(), "kind": "text",
         "ticketID": None, "bookingId": None, "promiseId": None, "queryId": None}
    m.update(extra)
    w["chat"].append(m)
    return m


REQUEST_WORDS = [("Plumbing", r"leak|tap|drain|water|flush|pipe|shower|basin|sink|geyser|toilet"),
                 ("Electrical", r"light|switch|socket|power|bulb|fan|wiring|electric|plug|tripp?"),
                 ("HVAC", r"\bac\b|a/c|air.?con|cooling|heating|thermostat|vent"),
                 ("Carpentry", r"door|hinge|cupboard|wardrobe|drawer|shelf|handle|lock|window|cabinet"),
                 ("Car care", r"\bcar\b|wash|valet|parking"),
                 ("Housekeeping", r"clean|housekeep|laundry|linen|dust")]


def guess_category(text):
    low = str(text or "").lower()
    for cat, rx in REQUEST_WORDS:
        if re.search(rx, low):
            return cat
    return "Concierge"


def request_title(text):
    first = re.split(r"(?<=[.!?])\s+|\n", str(text or "").strip())[0].strip().rstrip(".!?")
    first = re.sub(r"^(hi|hello|hey|dear)\b[^,]*,\s*", "", first, flags=re.I)
    first = re.sub(r"^(could|can|would) (you|someone|somebody)( please)? ", "", first, flags=re.I)
    first = re.sub(r"^please ", "", first, flags=re.I)
    first = first[:1].upper() + first[1:]
    return (first[:77] + "…") if len(first) > 78 else (first or "Request")


# ---------------------------------------------------------------- photos

def sniff(data):
    if data[:3] == b"\xff\xd8\xff":
        return "jpg", "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png", "image/png"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "gif", "image/gif"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp", "image/webp"
    if data[4:8] == b"ftyp" and data[8:12] in (b"heic", b"heix", b"hevc", b"heif", b"mif1", b"msf1"):
        return "heic", "image/heic"
    return None, None


def decode_b64(s):
    s = str(s or "").strip()
    if s.startswith("data:"):
        s = s.split(",", 1)[-1]
    try:
        return base64.b64decode(s + "=" * (-len(s) % 4), validate=False)
    except Exception:
        raise ApiError(400, "photo is not valid base64")


def save_photo(data, base=""):
    if not data:
        raise ApiError(400, "empty image")
    if len(data) > MAX_PHOTO:
        raise ApiError(413, "image is larger than 15 MB")
    ext, mime = sniff(data)
    if not ext:
        raise ApiError(400, "not an image (JPEG, PNG, HEIC, WebP or GIF expected)")
    pid = new_id("p")
    (MEDIA / f"{pid}.{ext}").write_bytes(data)
    url = f"/media/{pid}.{ext}"
    return {"id": pid, "url": url, "absoluteUrl": base + url, "mime": mime, "bytes": len(data)}


def media_url_ok(url):
    if url is None:
        return None
    url = str(url)
    m = re.fullmatch(r"(?:https?://[^/]+)?(/media/[A-Za-z0-9_.-]+)", url)
    if not m or not (MEDIA / m.group(1).rsplit("/", 1)[-1]).is_file():
        raise ApiError(400, "photoUrl must be a /media/… URL returned by /api/photos")
    return m.group(1)


# ---------------------------------------------------------------- tickets

def tl(t, status, label, by=None):
    t["timeline"].append({"status": status, "label": label, "ts": now(), "by": by})


def set_tech(t, b):
    pid = b.get("techId") or person_by_name(b.get("tech"))
    if pid and pid in PEOPLE:
        t["techId"], t["tech"], t["techRole"] = pid, PEOPLE[pid]["name"], b.get("techRole") or PEOPLE[pid]["role"]
    elif b.get("tech"):
        t["techId"], t["tech"], t["techRole"] = None, str(b["tech"])[:80], str(b.get("techRole") or "")[:80] or None
    elif "techId" in b:
        raise ApiError(400, "unknown techId")


def create_ticket(w, cid, b, tid=None):
    title = str(b.get("title") or "").strip()[:160]
    if not title:
        raise ApiError(400, "title is required")
    cat = str(b.get("category") or ("Electrical" if b.get("source", "3d") == "3d" else "Concierge"))[:40]
    source = str(b.get("source") or "3d")[:20]
    kind = b.get("kind") or ("repair" if source == "3d" or cat in REPAIR_CATEGORIES else "service")
    if kind not in ("repair", "service"):
        raise ApiError(400, "kind must be 'repair' or 'service'")
    fx = b.get("fixture")
    if fx is not None:
        if not isinstance(fx, dict):
            raise ApiError(400, "fixture must be an object {id, label, room}")
        fx = {"id": str(fx.get("id") or "fixture")[:60], "label": str(fx.get("label") or fx.get("name") or "Fitting")[:80],
              "room": str(fx.get("room") or "")[:60] or None}
    room = b.get("room")
    if room is not None:
        if isinstance(room, str):
            room = {"id": re.sub(r"[^a-z0-9]+", "-", room.lower()).strip("-")[:40] or "room", "name": room[:60]}
        elif isinstance(room, dict):
            room = {"id": str(room.get("id") or room.get("name") or "room")[:40], "name": str(room.get("name") or room.get("id") or "Room")[:60]}
        else:
            raise ApiError(400, "room must be {id, name} or a name")
    elif fx and fx["room"]:
        room = {"id": re.sub(r"[^a-z0-9]+", "-", fx["room"].lower()).strip("-")[:40], "name": fx["room"]}
    surface = b.get("surface")
    if surface is not None:
        surface = str(surface).strip().lower()
        if surface not in SURFACES:
            raise ApiError(400, "surface must be one of " + ", ".join(sorted(SURFACES)))
    point = b.get("point")
    if point is not None:
        try:
            point = {k: round(float(point[k]), 3) for k in ("x", "y", "z")}
        except Exception:
            raise ApiError(400, "point must be {x, y, z} numbers")
    location = str(b.get("location") or b.get("place") or "").strip()[:160]
    qr = None
    if b.get("qr"):
        sid = str((b["qr"] or {}).get("spot") if isinstance(b["qr"], dict) else b["qr"]).upper()
        spot = QR_SPOTS.get(sid)
        if not spot:
            raise ApiError(400, "unknown QR spot")
        qr = {"spot": sid, "kind": spot["kind"], "place": spot["place"], "short": spot["short"], "scannedTs": now()}
        location, source = spot["place"], "qr"
        if not b.get("category"):
            cat = spot["category"]
        kind = "repair"
    if not location and room:
        location = f"{room['name']} · {HOME_LABEL[cid]}"
    photo = None
    if b.get("photo"):
        photo = save_photo(decode_b64(b["photo"]))["url"]
    elif b.get("photoUrl"):
        photo = media_url_ok(b["photoUrl"])
    created = now()
    sla_min = b.get("slaMinutes")
    if sla_min is not None:
        try:
            sla_min = float(sla_min)
        except Exception:
            raise ApiError(400, "slaMinutes must be a number")
        if not 0.5 <= sla_min <= 24 * 60:
            raise ApiError(400, "slaMinutes must be 0.5–1440")
    sla_min = sla_min or SETTINGS["demoSlaMinutes"] or SLA.get(cat, 240 if kind == "repair" else 60)
    sched = b.get("scheduledTs")
    if sched is not None and not isinstance(sched, (int, float)):
        raise ApiError(400, "scheduledTs must be epoch seconds")
    # a scheduled service (car wash tomorrow 7 AM) is due SLA minutes after its slot, not after it was booked
    start = max(created, float(sched)) if sched and not SETTINGS["demoSlaMinutes"] else created
    res = PROFILES[cid]["resident"]
    t = {"id": tid or new_id("T"), "kind": kind, "title": title, "location": location, "fixture": fx,
         "room": room, "surface": surface, "point": point,
         "resident": {"name": str(b.get("reporter") or res["name"])[:80], "home": HOME_LABEL[cid]}, "qr": qr,
         "category": cat, "status": "raised", "source": source, "note": (str(b.get("note") or "").strip()[:1000] or None),
         "photoUrl": photo, "tech": None, "techRole": None, "techId": None, "etaTs": None,
         "createdTs": created, "slaDueTs": start + sla_min * 60, "slaMinutes": int(round((start - created) / 60 + sla_min)),
         "slaBasis": "demo" if (b.get("slaMinutes") is not None or SETTINGS["demoSlaMinutes"]) else "category",
         "timeline": [], "completion": None, "confirmation": None, "rating": None, "ratingComment": None,
         "reopenCount": 0, "escalation": None, "scheduledTs": float(sched) if sched else None,
         "whenText": str(b.get("when") or "")[:60] or None, "messageId": b.get("messageId")}
    tl(t, "raised", f"Reported by QR at {qr['short']}" if qr else "Request received",
       t["resident"]["name"] if source in ("3d", "plan", "qr") else "Console")
    if photo:
        tl(t, "photo", "Photo added", PROFILES[cid]["resident"]["name"])
    if b.get("techId") or b.get("tech"):
        set_tech(t, b)
        t["status"] = "assigned"
        tl(t, "assigned", f"Assigned to {t['tech']}", "Console")
        if b.get("etaMinutes") not in (None, ""):
            t["etaTs"] = now() + float(b["etaMinutes"]) * 60
    w["tickets"].append(t)
    return t


def change_status(cid, t, new, by="Console", rating=None, comment=None):
    old = t["status"]
    if new == old:
        return
    if new not in TRANSITIONS:
        raise ApiError(400, f"unknown status '{new}'")
    if new not in TRANSITIONS.get(old, set()):
        raise ApiError(409, f"cannot go from {old} to {new}")
    if new == "assigned" and not t["tech"]:
        raise ApiError(409, "assign a technician first (techId)")
    if new == "rated":
        try:
            rating = int(rating)
        except Exception:
            raise ApiError(400, "rating 1–5 is required")
        if not 1 <= rating <= 5:
            raise ApiError(400, "rating must be 1–5")
        t["rating"], t["ratingComment"] = rating, (str(comment).strip()[:500] or None) if comment else None
        if not t["confirmation"]:
            t["confirmation"] = {"fixed": True, "ts": now(), "note": None}
    t["status"] = new
    tech = t["tech"] or "The team"
    label = {"assigned": f"Assigned to {tech}", "on_way": f"{tech} is on the way", "arrived": f"{tech} has arrived",
             "done": ("Marked fixed" if t["kind"] == "repair" else "Done"), "rated": f"Rated {rating} of 5",
             "raised": "Back in the queue", "cancelled": "Cancelled"}[new]
    if new == "done" and t["completion"] and t["completion"].get("photoUrl"):
        label += " · photo recorded"
    tl(t, new, label, by)
    if new == "done" and t["kind"] == "service":
        chat_add(WORLDS[cid], "system", f"Done: {t['title']}", kind="ticket", ticketID=t["id"])


def escalate(cid, t, level, t_now, reason):
    to_id = manager_id(cid) if level == 1 else "sanjay"
    to = PEOPLE[to_id]
    window = min(t["slaDueTs"] - t["createdTs"], ESCALATION_L2_MAX_MIN * 60)
    t["escalation"] = {"level": level, "ts": t_now, "reason": reason, "toId": to_id,
                       "nextTs": (t_now + max(30.0, window)) if level == 1 else None}
    t.setdefault("escalations", []).append({"level": level, "ts": t_now, "toId": to_id, "reason": reason})
    tl(t, "escalated", f"Escalated to {to['name']} · {to['role']}", "MAV")


def check_slas():
    """Server-side escalation job (every 2 s). Response SLA = someone has arrived (or it is done).
    Lapsed and still waiting → level 1 (Residence Manager). Still waiting after a further window → level 2
    (Head of Facilities). Each step is recorded once, as a timeline event."""
    changed = False
    t_now = now()
    for cid, w in WORLDS.items():
        for t in w["tickets"]:
            if t["status"] not in OPEN_FOR_SLA:
                continue
            esc = t["escalation"]
            if not esc and t_now >= t["slaDueTs"]:
                escalate(cid, t, 1, t_now, "Response time passed")
                changed = True
            elif esc and esc["level"] == 1 and esc.get("nextTs") and t_now >= esc["nextTs"]:
                escalate(cid, t, 2, t_now, "Still nobody on site")
                changed = True
        for i in w["invites"]:
            if i["status"] == "invited" and t_now > i["windowEndTs"]:
                i["status"] = "expired"
                changed = True
    if changed:
        bump()


def view_ticket(t):
    v = dict(t)
    v["statusLabel"] = STATUS_LABEL.get(t["status"], t["status"])
    v["stage"] = STAGE_OF.get(t["status"], t["status"])
    v["stages"] = [{"id": st, "label": STATUS_LABEL[{"received": "raised"}.get(st, st)],
                    "reached": (st in STAGES and v["stage"] in STAGES and STAGES.index(st) <= STAGES.index(v["stage"]))}
                   for st in STAGES]
    if t["techId"] and t["techId"] in PEOPLE:
        v["technician"] = person(t["techId"])
    elif t["tech"]:
        v["technician"] = {"id": None, "name": t["tech"], "role": t["techRole"], "kind": "technician",
                           "initials": initials(t["tech"]), "photoUrl": None}
    else:
        v["technician"] = None
    v["slaMinutes"] = max(0, int(round((t["slaDueTs"] - t["createdTs"]) / 60)))
    t_now = now()
    open_wait = t["status"] in OPEN_FOR_SLA
    if t["escalation"]:
        e = t["escalation"]
        to = person(e["toId"])
        v["escalation"] = {"level": e["level"], "ts": e["ts"], "reason": e["reason"], "to": to,
                           "next": ({"ts": e["nextTs"], "to": person("sanjay")} if e.get("nextTs") and open_wait else None)}
        v["escalatedTo"] = f"{to['name']} · {to['role']}"
        v["escalations"] = [dict(x, to=person(x["toId"])) for x in t.get("escalations") or []]
    else:
        v["escalatedTo"] = None
        v["escalations"] = []
    v["escalated"] = bool(t["escalation"])
    v["escalationLevel"] = t["escalation"]["level"] if t["escalation"] else 0
    responded = next((e["ts"] for e in t["timeline"] if e["status"] in ("arrived", "done")), None)
    v["respondedTs"] = responded
    if open_wait:
        left = t["slaDueTs"] - t_now
        span = max(60.0, t["slaDueTs"] - t["createdTs"])
        v["slaState"] = "lapsed" if left <= 0 else "due_soon" if left < 0.25 * span else "ok"
        v["slaSecondsLeft"] = round(left)
    elif responded is not None:
        v["slaState"] = "met" if responded <= t["slaDueTs"] else "missed"
        v["slaSecondsLeft"] = None
    else:
        v["slaState"] = None
        v["slaSecondsLeft"] = None
    v["when"] = t["whenText"] or (when_label(t["scheduledTs"]) if t["scheduledTs"] else None)
    v.pop("whenText", None)
    return v


# ---------------------------------------------------------------- bookings, invites, plans, promises

def view_booking(b):
    v = dict(b)
    if b.get("startTs") and not b.get("whenFixed"):
        v["when"] = when_label(b["startTs"])
    v.pop("whenFixed", None)
    return v


def booking_line(b, verb):
    vb = view_booking(b)
    return f"Booking {verb}: {b['title']}" + (f" · {vb['when']}" if vb.get("when") else "")


def invite_code(w):
    alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
    used = {i["code"] for i in w["invites"]}
    while True:
        c = "".join(secrets.choice(alphabet) for _ in range(6))
        if c not in used:
            return c


def view_invite(i, base):
    v = dict(i)
    v["link"] = f"/invite/{i['id']}"
    v["url"] = base + v["link"]
    return v


def plans(cid, w):
    items = []
    for b in w["bookings"]:
        if b.get("startTs") and b.get("status") != "cancelled":
            items.append({"id": b["id"], "type": "booking", "title": b["title"], "startTs": b["startTs"],
                          "timeLabel": clock(b["startTs"]), "place": b.get("place", ""), "icon": b.get("icon", "sparkles"),
                          "status": b.get("status", "confirmed")})
    for i in w["invites"]:
        if i["status"] in ("invited", "arrived", "approved"):
            items.append({"id": i["id"], "type": "visit", "title": f"{i['name']} visiting", "startTs": i["windowStartTs"],
                          "timeLabel": window_label(i["windowStartTs"], i["windowEndTs"]).split(" · ", 1)[-1],
                          "place": HOME_LABEL[cid], "icon": "person.2", "status": i["status"]})
    for t in w["tickets"]:
        if t["kind"] == "service" and t["scheduledTs"] and t["status"] != "cancelled":
            items.append({"id": t["id"], "type": "service", "title": t["title"], "startTs": t["scheduledTs"],
                          "timeLabel": clock(t["scheduledTs"]), "place": t["location"],
                          "icon": "car" if t["category"] == "Car care" or "car" in t["title"].lower() else "sparkles",
                          "status": t["status"]})
    today = ist(now()).date()
    items.sort(key=lambda x: x["startTs"])
    tod = [x for x in items if ist(x["startTs"]).date() == today]
    up = [x for x in items if today < ist(x["startTs"]).date() <= today + timedelta(days=7)]
    return tod, up


def view_promises(cid, w):
    out = []
    for it in LEDGER[cid]:
        v = copy.deepcopy(it)
        qs = [q for q in w["queries"] if q["promiseId"] == it["id"]]
        opn = sum(1 for q in qs if q["status"] == "open")
        v["queryState"] = None if not qs else "open" if opn else "answered"
        v["openQueries"] = opn
        out.append(v)
    return out


def view_world(cid, base):
    w = WORLDS[cid]
    tod, up = plans(cid, w)
    return {
        "version": VERSION[0], "serverTime": now(), "community": cid,
        "chat": w["chat"],
        "tickets": [view_ticket(t) for t in w["tickets"]],
        "guest": w["guest"],
        "gateLog": sorted(w["gateLog"], key=lambda g: -g["ts"])[:20],
        "sky": w["sky"],
        "bookings": [view_booking(b) for b in w["bookings"]],
        "notices": [dict(n, dateLabel=date_label(n["ts"])) for n in sorted(w["notices"], key=lambda n: -n["ts"])],
        "invites": [view_invite(i, base) for i in sorted(w["invites"], key=lambda i: -i["createdTs"])],
        "plansToday": tod, "plansUpcoming": up,
        "promises": view_promises(cid, w), "promiseCategories": PROMISE_CATEGORIES,
        "queries": sorted(w["queries"], key=lambda q: -q["ts"]),
        "people": people_for(cid),
        "profile": PROFILES[cid],
        "settings": dict(SETTINGS),
    }


# ---------------------------------------------------------------- QR code (byte mode, ECC M), for the guest pass

_ECC_M = [None, (10, 1), (16, 1), (26, 1), (18, 2), (24, 2), (16, 4), (18, 4), (22, 4), (22, 5), (26, 5)]


def _gf_mul(x, y):
    z = 0
    for i in reversed(range(8)):
        z = (z << 1) ^ ((z >> 7) * 0x11D)
        z ^= ((y >> i) & 1) * x
    return z


def _rs_divisor(deg):
    res = [0] * (deg - 1) + [1]
    root = 1
    for _ in range(deg):
        for j in range(deg):
            res[j] = _gf_mul(res[j], root)
            if j + 1 < deg:
                res[j] ^= res[j + 1]
        root = _gf_mul(root, 2)
    return res


def _rs_remainder(data, div):
    res = [0] * len(div)
    for b in data:
        f = b ^ res.pop(0)
        res.append(0)
        for i, c in enumerate(div):
            res[i] ^= _gf_mul(c, f)
    return res


def _raw_modules(ver):
    r = (16 * ver + 128) * ver + 64
    if ver >= 2:
        na = ver // 7 + 2
        r -= (25 * na - 10) * na - 55
        if ver >= 7:
            r -= 36
    return r


def _align_pos(ver, size):
    if ver == 1:
        return []
    na = ver // 7 + 2
    step = (ver * 4 + na * 2 + 1) // (na * 2 - 2) * 2
    return list(reversed([size - 7 - i * step for i in range(na - 1)] + [6]))


def qr_matrix(text):
    data = text.encode("utf-8")
    for ver in range(1, 11):
        ecc, nb = _ECC_M[ver]
        cap = _raw_modules(ver) // 8 - ecc * nb
        ccbits = 8 if ver < 10 else 16
        if 4 + ccbits + 8 * len(data) <= cap * 8:
            break
    else:
        raise ValueError("text too long for QR")
    bits = []
    def put(val, n):
        bits.extend((val >> i) & 1 for i in reversed(range(n)))
    put(4, 4); put(len(data), ccbits)
    for byte in data:
        put(byte, 8)
    put(0, min(4, cap * 8 - len(bits)))
    put(0, (-len(bits)) % 8)
    cw = [int("".join(map(str, bits[i:i + 8])), 2) for i in range(0, len(bits), 8)]
    pad = 0xEC
    while len(cw) < cap:
        cw.append(pad); pad ^= 0xEC ^ 0x11
    raw = _raw_modules(ver) // 8
    nshort = nb - raw % nb
    shortlen = raw // nb
    div = _rs_divisor(ecc)
    blocks, k = [], 0
    for i in range(nb):
        dat = cw[k:k + shortlen - ecc + (0 if i < nshort else 1)]
        k += len(dat)
        e = _rs_remainder(dat, div)
        if i < nshort:
            dat = dat + [0]
        blocks.append(dat + e)
    final = []
    for i in range(len(blocks[0])):
        for j, blk in enumerate(blocks):
            if i != shortlen - ecc or j >= nshort:
                final.append(blk[i])
    size = ver * 4 + 17
    mod = [[False] * size for _ in range(size)]
    fn = [[False] * size for _ in range(size)]

    def setf(x, y, dark):
        mod[y][x] = dark; fn[y][x] = True

    for i in range(size):
        setf(6, i, i % 2 == 0); setf(i, 6, i % 2 == 0)
    for cx, cy in ((3, 3), (size - 4, 3), (3, size - 4)):
        for dy in range(-4, 5):
            for dx in range(-4, 5):
                x, y = cx + dx, cy + dy
                if 0 <= x < size and 0 <= y < size:
                    setf(x, y, max(abs(dx), abs(dy)) not in (2, 4))
    ap = _align_pos(ver, size)
    for i, a in enumerate(ap):
        for j, b in enumerate(ap):
            if (i == 0 and j == 0) or (i == 0 and j == len(ap) - 1) or (i == len(ap) - 1 and j == 0):
                continue
            for dy in range(-2, 3):
                for dx in range(-2, 3):
                    setf(a + dx, b + dy, max(abs(dx), abs(dy)) != 1)

    def draw_format(mask):
        d = (0 << 3) | mask          # ECC level M = 0b00
        rem = d
        for _ in range(10):
            rem = (rem << 1) ^ ((rem >> 9) * 0x537)
        fb = ((d << 10) | rem) ^ 0x5412
        g = lambda i: (fb >> i) & 1 == 1
        for i in range(6):
            setf(8, i, g(i))
        setf(8, 7, g(6)); setf(8, 8, g(7)); setf(7, 8, g(8))
        for i in range(9, 15):
            setf(14 - i, 8, g(i))
        for i in range(8):
            setf(size - 1 - i, 8, g(i))
        for i in range(8, 15):
            setf(8, size - 15 + i, g(i))
        setf(8, size - 8, True)

    draw_format(0)
    if ver >= 7:
        rem = ver
        for _ in range(12):
            rem = (rem << 1) ^ ((rem >> 11) * 0x1F25)
        vb = (ver << 12) | rem
        for i in range(18):
            bit = (vb >> i) & 1 == 1
            a, b = size - 11 + i % 3, i // 3
            setf(a, b, bit); setf(b, a, bit)
    i = 0
    right = size - 1
    while right >= 1:
        if right == 6:
            right = 5
        for vert in range(size):
            for j in range(2):
                x = right - j
                up = ((right + 1) & 2) == 0
                y = size - 1 - vert if up else vert
                if not fn[y][x] and i < len(final) * 8:
                    mod[y][x] = (final[i >> 3] >> (7 - (i & 7))) & 1 == 1
                    i += 1
        right -= 2
    masks = [lambda x, y: (x + y) % 2 == 0, lambda x, y: y % 2 == 0, lambda x, y: x % 3 == 0,
             lambda x, y: (x + y) % 3 == 0, lambda x, y: (x // 3 + y // 2) % 2 == 0,
             lambda x, y: x * y % 2 + x * y % 3 == 0, lambda x, y: (x * y % 2 + x * y % 3) % 2 == 0,
             lambda x, y: ((x + y) % 2 + x * y % 3) % 2 == 0]

    def apply(m):
        f = masks[m]
        for y in range(size):
            for x in range(size):
                if not fn[y][x] and f(x, y):
                    mod[y][x] = not mod[y][x]

    def penalty():
        p = 0
        for rows in (mod, [list(c) for c in zip(*mod)]):
            for row in rows:
                run, prev = 0, None
                for c in row:
                    if c == prev:
                        run += 1
                    else:
                        if run >= 5:
                            p += run - 2
                        run, prev = 1, c
                if run >= 5:
                    p += run - 2
        for y in range(size - 1):
            for x in range(size - 1):
                if mod[y][x] == mod[y][x + 1] == mod[y + 1][x] == mod[y + 1][x + 1]:
                    p += 3
        dark = sum(sum(r) for r in mod)
        p += abs(dark * 20 - size * size * 10) // (size * size) * 10
        return p

    best, best_p = 0, None
    for m in range(8):
        apply(m); draw_format(m)
        pen = penalty()
        if best_p is None or pen < best_p:
            best, best_p = m, pen
        apply(m)
    apply(best); draw_format(best)
    return mod


def qr_svg(text, fg="#0C120A", bg="#EFE9DA"):
    m = qr_matrix(text)
    n, q = len(m), 4
    path = "".join(f"M{x + q},{y + q}h1v1h-1z" for y in range(n) for x in range(n) if m[y][x])
    s = n + 2 * q
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {s} {s}" shape-rendering="crispEdges">'
            f'<rect width="{s}" height="{s}" fill="{bg}"/><path d="{path}" fill="{fg}"/></svg>')


# ---------------------------------------------------------------- printable QR signs for common areas

def qr_sheet():
    cards = "".join(f'''<section><p class="k">IRIS · {html.escape(sp['kind'])}</p><h1>{html.escape(sp['short'])}</h1>
<div class="qr"><img src="/qr/{sid}.svg" alt="QR for {html.escape(sp['short'])}"></div>
<p class="l">Something not right here?<br>Scan with the MAV app to report it.</p><p class="id">{sid}</p></section>'''
                    for sid, sp in QR_SPOTS.items())
    return f'''<!doctype html><meta charset=utf-8><title>IRIS · QR signs</title><style>
body {{ margin: 0; background: #0C120A; font-family: -apple-system, "Segoe UI", sans-serif; display: flex; gap: 40px; padding: 40px; flex-wrap: wrap; justify-content: center; }}
section {{ width: 360px; padding: 34px 30px 26px; border-radius: 28px; background: #1A2015; color: #EFE9DA; text-align: center; border: 1px solid #3A4430; }}
.k {{ letter-spacing: .22em; font-size: 12px; color: #CDB99D; margin: 0 0 8px; }}
h1 {{ font: 500 30px/1.1 Georgia, serif; margin: 0 0 22px; }}
.qr {{ background: #fff; border-radius: 20px; padding: 14px; }} .qr img {{ display: block; width: 100%; }}
.l {{ font-size: 15px; line-height: 1.45; color: #D6D2C4; margin: 20px 0 10px; }} .id {{ font-size: 11px; letter-spacing: .12em; color: #8A8B7C; margin: 0; }}
@media print {{ body {{ background: #fff; }} section {{ break-inside: avoid; }} }}
</style>{cards}'''


# ---------------------------------------------------------------- guest pass page

PASS_THEME = {
    "iris": {"bg0": "#0C120A", "bg1": "#1A2015", "haze": "#2A3322", "ink": "#EFE9DA", "soft": "#BDBBAC",
             "acc": "#CDB99D", "logo": "/assets/brochure/iris-logo-white.png", "name": "IRIS by Raghava",
             "glow": "rgba(214,182,120,.16)", "hazeA": "rgba(42,51,34,.6)", "qrfg": "#0C120A", "qrbg": "#EFE9DA"},
    "wave": {"bg0": "#0A171C", "bg1": "#163039", "haze": "#23505C", "ink": "#F3EDE4", "soft": "#A9B9BD",
             "acc": "#C49846", "logo": "/assets/brochure/wave-logo-gold.png", "name": "Wave by Raghava",
             "glow": "rgba(196,152,70,.14)", "hazeA": "rgba(35,80,92,.5)", "qrfg": "#0F242C", "qrbg": "#F3EDE4"},
}


def html_esc(s):
    return (str(s or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;"))


def invite_page(cid, inv):
    th = PASS_THEME[cid]
    prof = PROFILES[cid]
    host_first = inv["host"].split(" ")[0]
    status_line = {
        "invited": f"Show this pass at the gate. The concierge will let {host_first} know you've arrived.",
        "arrived": f"You're at the gate. {host_first} has been told.",
        "approved": f"Welcome. {host_first} has let you in, and the lift is waiting in the lobby.",
        "declined": f"{host_first} isn't able to receive you just now. The concierge will help you.",
        "cancelled": "This invitation has been withdrawn.",
        "expired": "This invitation has passed its time. Ask your host for a new one.",
    }.get(inv["status"], "")
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="{th['bg0']}">
<title>Your invitation · {html_esc(th['name'])}</title>
<style>
@font-face {{ font-family: "Cormorant"; src: url("/assets/fonts/CormorantGaramond-Light.ttf") format("truetype"); font-weight: 300; }}
:root {{ --bg0:{th['bg0']}; --bg1:{th['bg1']}; --haze:{th['haze']}; --ink:{th['ink']}; --soft:{th['soft']}; --acc:{th['acc']}; }}
* {{ box-sizing: border-box; margin: 0; }}
html, body {{ min-height: 100%; }}
body {{ background: var(--bg0); color: var(--ink); font: 15px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif;
  -webkit-font-smoothing: antialiased; display: flex; justify-content: center; padding: max(28px, env(safe-area-inset-top)) 18px 40px; }}
body::before {{ content: ""; position: fixed; inset: 0; z-index: -1;
  background: radial-gradient(120% 70% at 78% -10%, {th['glow']}, transparent 60%),
              radial-gradient(90% 60% at 0% 100%, {th['hazeA']}, transparent 70%),
              linear-gradient(170deg, var(--bg0) 0%, var(--bg1) 100%); }}
.pass {{ width: 100%; max-width: 420px; }}
.logo {{ display: block; height: 34px; margin: 6px auto 26px; opacity: .92; }}
.card {{ position: relative; border-radius: 28px; padding: 30px 26px 26px;
  background: linear-gradient(160deg, rgba(255,255,255,.075), rgba(255,255,255,.025));
  border: 1px solid rgba(239,233,218,.14); box-shadow: 0 1px 0 rgba(255,255,255,.08) inset, 0 30px 60px -30px rgba(0,0,0,.65);
  -webkit-backdrop-filter: blur(22px) saturate(1.2); backdrop-filter: blur(22px) saturate(1.2); }}
.over {{ font-size: 11px; letter-spacing: .22em; text-transform: uppercase; color: var(--acc); }}
h1 {{ font-family: "Cormorant", "Cormorant Garamond", Georgia, serif; font-weight: 300; font-size: 44px; line-height: 1.05;
  letter-spacing: .005em; margin: 14px 0 6px; }}
.from {{ color: var(--soft); }}
.rows {{ margin: 24px 0 4px; border-top: 1px solid rgba(239,233,218,.12); }}
.row {{ display: flex; gap: 16px; padding: 13px 0; border-bottom: 1px solid rgba(239,233,218,.12); }}
.row span {{ flex: 0 0 64px; font-size: 11px; letter-spacing: .18em; text-transform: uppercase; color: var(--soft); padding-top: 3px; }}
.row b {{ font-weight: 400; }}
.qr {{ margin: 26px auto 0; width: 208px; padding: 10px; border-radius: 22px; background: {th['qrbg']};
  box-shadow: 0 18px 40px -24px rgba(0,0,0,.7); }}
.qr img {{ display: block; width: 100%; height: auto; border-radius: 12px; }}
.code {{ text-align: center; margin-top: 16px; font-size: 13px; letter-spacing: .34em; color: var(--ink); }}
.code small {{ display: block; font-size: 10px; letter-spacing: .22em; color: var(--soft); margin-bottom: 4px; text-transform: uppercase; }}
.status {{ margin-top: 22px; text-align: center; color: var(--soft); font-size: 14px; }}
.status.done {{ color: var(--acc); }}
.void .qr, .void .code {{ opacity: .28; filter: grayscale(1); }}
footer {{ text-align: center; color: var(--soft); opacity: .7; font-size: 11px; letter-spacing: .16em; text-transform: uppercase; margin-top: 26px; }}
</style></head>
<body><main class="pass">
<img class="logo" src="{th['logo']}" alt="{html_esc(th['name'])}">
<section class="card {'void' if inv['status'] in ('cancelled', 'expired', 'declined') else ''}" id="card">
  <div class="over">Guest pass</div>
  <h1>{html_esc(inv['name'])}</h1>
  <p class="from">An invitation from {html_esc(inv['host'])}</p>
  <div class="rows">
    <div class="row"><span>When</span><b>{html_esc(inv['windowLabel'])}</b></div>
    <div class="row"><span>Where</span><b>{html_esc(inv['hostHome'])}<br>{html_esc(prof['home']['address'])}</b></div>
    {f'<div class="row"><span>Note</span><b>{html_esc(inv["note"])}</b></div>' if inv.get('note') else ''}
  </div>
  <div class="qr"><img src="/invite/{inv['id']}/qr.svg" alt="Pass QR code"></div>
  <div class="code"><small>Pass code</small>{html_esc(inv['codeDisplay'])}</div>
  <p class="status {'done' if inv['status'] == 'approved' else ''}" id="status">{html_esc(status_line)}</p>
</section>
<footer>MAV · {html_esc(th['name'])}</footer>
</main>
<script>
const lines = {json.dumps({k: v for k, v in {
    "invited": f"Show this pass at the gate. The concierge will let {host_first} know you've arrived.",
    "arrived": f"You're at the gate. {host_first} has been told.",
    "approved": f"Welcome. {host_first} has let you in, and the lift is waiting in the lobby.",
    "declined": f"{host_first} isn't able to receive you just now. The concierge will help you.",
    "cancelled": "This invitation has been withdrawn.",
    "expired": "This invitation has passed its time. Ask your host for a new one."}.items()})};
let last = {json.dumps(inv['status'])};
setInterval(async () => {{
  try {{
    const r = await fetch('/api/invites/{inv['id']}', {{cache: 'no-store'}}); if (!r.ok) return;
    const s = (await r.json()).invite.status; if (s === last) return; last = s;
    const el = document.getElementById('status'); el.textContent = lines[s] || ''; el.classList.toggle('done', s === 'approved');
    document.getElementById('card').classList.toggle('void', ['cancelled','expired','declined'].includes(s));
  }} catch (e) {{}}
}}, 4000);
</script>
</body></html>"""


# ---------------------------------------------------------------- HTTP

def lan_ips(_cache={"ts": 0, "ips": []}):
    """The address the iPhone should use: the interface that carries the default route
    (Wi-Fi), not the virtual WSL / Hyper-V adapters."""
    if now() - _cache["ts"] < 30:
        return _cache["ips"]
    ips = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ips = [s.getsockname()[0]]
        s.close()
    except Exception:
        pass
    _cache.update(ts=now(), ips=ips)
    return ips


STATIC_TYPES = {".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json",
                ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".hdr": "application/octet-stream",
                ".css": "text/css", ".html": "text/html; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg",
                ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".heic": "image/heic",
                ".pdf": "application/pdf", ".ttf": "font/ttf", ".svg": "image/svg+xml"}


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        pass

    def _send(self, code, body, ctype="application/json", cache=False):
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "public, max-age=3600" if cache else "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _file(self, f):
        import mimetypes
        ctype = STATIC_TYPES.get(f.suffix.lower()) or mimetypes.guess_type(f.name)[0] or "application/octet-stream"
        return self._send(200, f.read_bytes(), ctype, cache=True)

    def base(self):
        host = self.headers.get("Host") or ""
        hn = host.rsplit(":", 1)[0] if not host.startswith("[") else host.split("]")[0] + "]"
        if host and hn not in ("localhost", "127.0.0.1", "[::1]", "0.0.0.0"):
            return "http://" + host
        ips = lan_ips()
        return f"http://{ips[0]}:{PORT}" if ips else f"http://localhost:{PORT}"

    def _raw(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > MAX_BODY:
            self.close_connection = True
            raise ApiError(413, "body larger than 20 MB")
        return self.rfile.read(n) if n > 0 else b""

    @staticmethod
    def _json(raw):
        if not raw.strip():
            return {}
        for enc in ("utf-8", "cp1252"):
            try:
                v = json.loads(raw.decode(enc))
                break
            except Exception:
                continue
        else:
            raise ApiError(400, "body is not valid JSON")
        if not isinstance(v, dict):
            raise ApiError(400, "JSON body must be an object")
        return v

    def _image_from_request(self, raw, b):
        """Image bytes from multipart, a raw image body, or JSON {data|photo: base64}."""
        ctype = self.headers.get("Content-Type", "")
        if ctype.startswith("multipart/form-data"):
            msg = BytesParser(policy=policy.HTTP).parsebytes(
                b"Content-Type: " + ctype.encode() + b"\r\nMIME-Version: 1.0\r\n\r\n" + raw)
            fields, data = {}, None
            for part in msg.iter_parts():
                name = part.get_param("name", header="content-disposition")
                payload = part.get_payload(decode=True) or b""
                if part.get_filename() is not None or sniff(payload)[0]:
                    data = data or payload
                elif name:
                    fields[name] = payload.decode("utf-8", "replace")
            return data, fields
        if ctype.startswith("image/") or ctype.startswith("application/octet-stream"):
            return raw, {}
        src = b.get("data") or b.get("photo")
        return (decode_b64(src) if src else None), b

    def _stream(self, cid):
        """Server-Sent Events: one `update` event (same body as /api/updates) now and on every change,
        a `: ping` comment every 15 s. The connection stays open until the client goes away."""
        self.close_connection = True
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Connection", "close")
        self.end_headers()
        seen = -1
        try:
            while True:
                with CHANGED:
                    if VERSION[0] == seen:
                        CHANGED.wait(15)
                if VERSION[0] == seen:
                    self.wfile.write(b": ping\n\n")
                else:
                    with LOCK:
                        body = updates_view(cid, seen)
                    seen = body["version"]
                    LAST_SEEN.update({"ip": self.client_address[0], "ts": now(), "community": cid})
                    self.wfile.write(b"event: update\nid: " + str(seen).encode() + b"\ndata: " + json.dumps(body).encode() + b"\n\n")
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            return

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        try:
            self._get()
        except ApiError as e:
            self._send(e.code, {"ok": False, "error": e.msg})
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as e:
            self._send(500, {"ok": False, "error": f"{type(e).__name__}: {e}"})

    def do_POST(self):
        try:
            self._post()
        except ApiError as e:
            self._send(e.code, {"ok": False, "error": e.msg})
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as e:
            self._send(500, {"ok": False, "error": f"{type(e).__name__}: {e}"})

    def _get(self):
        u = urlparse(self.path)
        p = u.path
        q = parse_qs(u.query)
        cid = q.get("community", ["iris"])[0]
        if p.startswith("/3d/"):
            # static files for the 3D flat viewer (mav-ios/3d), so phones on the LAN can open it
            base = (HERE.parent / "3d").resolve()
            f = (base / p[4:].lstrip("/")).resolve()
            if base not in f.parents or not f.is_file():
                raise ApiError(404, "not found")
            return self._file(f)
        if p in ("/", "/console", "/console.html", "/index.html"):
            return self._send(200, (HERE / "console.html").read_bytes(), "text/html; charset=utf-8")
        m = re.fullmatch(r"/media/([A-Za-z0-9_-]+\.(?:jpg|png|gif|webp|heic))", p)
        if m and (MEDIA / m.group(1)).is_file():
            return self._file(MEDIA / m.group(1))
        m = re.fullmatch(r"/assets/brochure/([a-z0-9-]+\.(?:jpg|png))", p)
        if m and (RES / m.group(1)).is_file():
            return self._file(RES / m.group(1))
        m = re.fullmatch(r"/assets/certificates/([a-z0-9-]+\.(?:png|pdf))", p)
        if m and (ASSETS / "certificates" / m.group(1)).is_file():
            return self._file(ASSETS / "certificates" / m.group(1))
        m = re.fullmatch(r"/assets/fonts/([A-Za-z0-9-]+\.ttf)", p)
        if m and (RES / "Fonts" / m.group(1)).is_file():
            return self._file(RES / "Fonts" / m.group(1))
        m = re.fullmatch(r"/qr/([A-Za-z0-9-]+)\.svg", p)
        if m and m.group(1).upper() in QR_SPOTS:
            return self._send(200, qr_svg(qr_payload(m.group(1).upper()), "#0C120A", "#FFFFFF").encode(), "image/svg+xml")
        if p in ("/qr", "/qr/"):
            return self._send(200, qr_sheet().encode(), "text/html; charset=utf-8")
        m = re.fullmatch(r"/invite/([A-Za-z0-9-]+)(/qr\.svg)?/?", p)
        if m:
            with LOCK:
                try:
                    icid, inv = find_in("invites", m.group(1))
                except ApiError:
                    return self._send(404, b"<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'>"
                                      b"<body style='background:#0C120A;color:#EFE9DA;font:16px -apple-system,sans-serif;padding:48px 24px'>"
                                      b"This invitation could not be found. Ask your host for a new link.</body>",
                                      "text/html; charset=utf-8")
                inv = view_invite(inv, self.base())
            if m.group(2):
                th = PASS_THEME[icid]
                return self._send(200, qr_svg(inv["url"], th["qrfg"], th["qrbg"]).encode(), "image/svg+xml")
            return self._send(200, invite_page(icid, inv).encode(), "text/html; charset=utf-8")

        if p == "/api/health":
            with LOCK:
                body = {"ok": True, "version": VERSION[0], "uptimeS": int(now() - STARTED), "serverTime": now(),
                        "port": PORT, "ips": lan_ips(), "dataDir": str(DATA),
                        "weather": {c: {k: f[k] for k in ("provider", "ok", "fetchedTs", "error")} for c, f in FEED.items()}}
            return self._send(200, body)
        if p.startswith("/api/") and p != "/api/console" and p != "/api/people":
            world(cid)
        base = self.base()
        if p == "/api/state":
            LAST_SEEN.update({"ip": self.client_address[0], "ts": now(), "community": cid})
            with LOCK:
                data = json.dumps(view_world(cid, base)).encode()
            return self._send(200, data)
        if p == "/api/console":
            with LOCK:
                data = json.dumps({"version": VERSION[0], "serverTime": now(),
                                   "worlds": {c: view_world(c, base) for c in WORLDS},
                                   "ips": lan_ips(), "port": PORT, "phone": LAST_SEEN,
                                   "people": [person(k) for k in PEOPLE], "settings": SETTINGS,
                                   "weather": {c: {k: f[k] for k in ("ok", "fetchedTs", "error")} for c, f in FEED.items()}}).encode()
            return self._send(200, data)
        if p == "/api/updates":
            # long-poll: answers as soon as anything changes after `since`, or after `wait` seconds
            try:
                since = int(q.get("since", ["-1"])[0])
                wait = max(0.0, min(30.0, float(q.get("wait", ["25"])[0])))
            except ValueError:
                raise ApiError(400, "since must be an integer version, wait a number of seconds")
            deadline = now() + wait
            with CHANGED:
                while VERSION[0] <= since and now() < deadline:
                    CHANGED.wait(max(0.05, deadline - now()))
            LAST_SEEN.update({"ip": self.client_address[0], "ts": now(), "community": cid})
            with LOCK:
                data = json.dumps(updates_view(cid, since)).encode()
            return self._send(200, data)
        if p == "/api/stream":
            return self._stream(cid)
        with LOCK:
            v = VERSION[0]
            if p == "/api/tickets":
                ts = [view_ticket(t) for t in WORLDS[cid]["tickets"]]
                st = q.get("status", [None])[0]
                if st == "open":
                    ts = [t for t in ts if t["status"] in ("raised", "assigned", "on_way", "arrived")]
                return self._send(200, {"ok": True, "version": v, "serverTime": now(), "tickets": ts})
            m = re.fullmatch(r"/api/tickets/([A-Za-z0-9-]+)", p)
            if m:
                _, t = find_ticket(m.group(1))
                return self._send(200, {"ok": True, "version": v, "serverTime": now(), "ticket": view_ticket(t)})
            if p == "/api/technicians":
                return self._send(200, {"ok": True, "version": v,
                                        "technicians": [person(k) for k, x in PEOPLE.items() if x["kind"] == "technician"],
                                        "slaMinutes": SLA, "settings": dict(SETTINGS)})
            if p == "/api/guest":
                return self._send(200, {"ok": True, "version": v, "guest": WORLDS[cid]["guest"],
                                        "gateLog": sorted(WORLDS[cid]["gateLog"], key=lambda g: -g["ts"])[:20]})
            if p == "/api/people":
                return self._send(200, {"ok": True, "version": v, "people": [person(k) for k in PEOPLE]})
            if p == "/api/profile":
                return self._send(200, {"ok": True, "version": v, "profile": PROFILES[cid]})
            w = WORLDS[cid]
            if p == "/api/notices":
                return self._send(200, {"ok": True, "version": v, "notices": view_world(cid, base)["notices"]})
            if p == "/api/invites":
                return self._send(200, {"ok": True, "version": v,
                                        "invites": [view_invite(i, base) for i in w["invites"]]})
            m = re.fullmatch(r"/api/invites/([A-Za-z0-9-]+)", p)
            if m:
                _, inv = find_in("invites", m.group(1))
                return self._send(200, {"ok": True, "version": v, "invite": view_invite(inv, base)})
            if p == "/api/promises":
                return self._send(200, {"ok": True, "version": v, "promises": view_promises(cid, w),
                                        "promiseCategories": PROMISE_CATEGORIES, "queries": w["queries"]})
            if p == "/api/sky":
                return self._send(200, {"ok": True, "version": v, "sky": w["sky"]})
        raise ApiError(404, "not found")

    def _post(self):
        u = urlparse(self.path)
        p = u.path
        if p == "/api/save-capture":
            # local QA only: the 3D viewer posts a PNG frame, saved under mav-ios/3d/build/compare
            name = "".join(ch for ch in parse_qs(u.query).get("name", ["frame"])[0] if ch.isalnum() or ch in "-_")
            raw = self._raw()
            out = HERE.parent / "3d" / "build" / "compare" / f"{name}.png"
            out.write_bytes(raw)
            return self._send(200, {"ok": True, "bytes": len(raw)})
        raw = self._raw()
        ctype = self.headers.get("Content-Type", "")
        is_json = not (ctype.startswith("multipart/") or ctype.startswith("image/") or ctype.startswith("application/octet-stream"))
        b = self._json(raw) if is_json else {}
        base = self.base()
        if p == "/api/sky/refresh":
            for c in GEO:
                threading.Thread(target=fetch_weather, args=(c,), daemon=True).start()
            return self._send(200, {"ok": True, "version": VERSION[0]})
        with LOCK:
            cid = b.get("community") or parse_qs(u.query).get("community", ["iris"])[0]
            w = world(cid)
            out = self._route(p, b, raw, cid, w, base)
            bump()
            out = dict(ok=True, version=VERSION[0], **(out or {}))
            data = json.dumps(out).encode()
        return self._send(200, data)

    def _route(self, p, b, raw, cid, w, base):
        res_name = PROFILES[cid]["resident"]["name"]

        # ---- chat (3.2)
        if p == "/api/chat":
            text = str(b.get("text") or "").strip()
            if not text:
                raise ApiError(400, "text is required")
            frm = b.get("from", "resident")
            if frm not in ("resident", "manager", "system"):
                raise ApiError(400, "from must be resident, manager or system")
            return {"message": chat_add(w, frm, text[:2000])}

        # ---- photos
        if p == "/api/photos":
            data, _ = self._image_from_request(raw, b)
            return {"photo": save_photo(data, base)}

        # ---- tickets (3.4) and service tickets (3.2)
        if p == "/api/tickets":
            t = create_ticket(w, cid, b)
            if t["source"] == "qr":
                chat_add(w, "system", f"Report received: {t['title']} · {t['qr']['short']}", kind="ticket", ticketID=t["id"])
            elif t["kind"] == "service" or t["source"] == "chat":
                vt = view_ticket(t)
                line = f"Request created: {t['title']}" + (f" · {vt['when']}" if vt["when"] else "") \
                    + (f" · {t['tech']}" if t["tech"] else "")
                chat_add(w, "system", line, kind="ticket", ticketID=t["id"])
            return {"ticket": view_ticket(t)}
        m = re.fullmatch(r"/api/chat/([A-Za-z0-9-]+)/request", p)
        if m:                     # C6: a resident's message becomes a request, one click on the console
            hit = next(((c, x) for c, ww in WORLDS.items() for x in ww["chat"] if x["id"] == m.group(1)), None)
            if not hit:
                raise ApiError(404, "no such message")
            mcid, msg = hit
            if msg["from"] != "resident":
                raise ApiError(409, "only a resident's message can become a request")
            if msg.get("requestTicketId"):
                _, t = find_ticket(msg["requestTicketId"])
                return {"ticket": view_ticket(t), "message": msg, "existing": True}
            text = msg["text"]
            cat = b.get("category") or guess_category(text)
            title = str(b.get("title") or "").strip() or request_title(text)
            body = {"title": title, "category": cat, "source": "chat", "note": text, "messageId": msg["id"],
                    "kind": b.get("kind") or ("repair" if cat in REPAIR_CATEGORIES else "service"),
                    "location": b.get("location") or HOME_LABEL[mcid]}
            for k in ("techId", "slaMinutes", "room", "surface"):
                if b.get(k) is not None:
                    body[k] = b[k]
            t = create_ticket(WORLDS[mcid], mcid, body)
            msg["requestTicketId"] = t["id"]
            chat_add(WORLDS[mcid], "system", f"Request created: {t['title']}" + (f" · {t['tech']}" if t["tech"] else ""),
                     kind="ticket", ticketID=t["id"])
            return {"ticket": view_ticket(t), "message": msg}
        m = re.fullmatch(r"/api/tickets/([A-Za-z0-9-]+)(?:/(photo|assign|complete|confirm|rate|sla|advance|status))?", p)
        if m:
            tcid, t = find_ticket(m.group(1))
            action = m.group(2)
            if action is None:          # v1 patch
                if "tech" in b or "techId" in b:
                    set_tech(t, b)
                if "etaMinutes" in b and b["etaMinutes"] not in (None, ""):
                    t["etaTs"] = now() + float(b["etaMinutes"]) * 60
                if b.get("completionPhotoUrl"):
                    t["completion"] = {"photoUrl": media_url_ok(b["completionPhotoUrl"]), "note": None, "ts": now(), "by": t["tech"]}
                if b.get("photoUrl"):
                    t["photoUrl"] = media_url_ok(b["photoUrl"])
                if "status" in b:
                    if b["status"] == "done" and not t["completion"]:
                        t["completion"] = {"photoUrl": None, "note": None, "ts": now(), "by": t["tech"]}
                    change_status(tcid, t, str(b["status"]), "Console" if b["status"] != "rated" else res_name,
                                  rating=b.get("rating"), comment=b.get("comment"))
                elif "rating" in b and t["status"] == "done":
                    change_status(tcid, t, "rated", res_name, rating=b["rating"])
            elif action == "photo":
                if b.get("photoUrl") and is_json_only(b):
                    t["photoUrl"] = media_url_ok(b["photoUrl"])
                else:
                    data, _ = self._image_from_request(raw, b)
                    t["photoUrl"] = save_photo(data, base)["url"]
                tl(t, "photo", "Photo added", res_name)
            elif action == "assign":
                if not (b.get("techId") or b.get("tech")):
                    raise ApiError(400, "techId is required")
                set_tech(t, b)
                if b.get("etaMinutes") not in (None, ""):
                    t["etaTs"] = now() + float(b["etaMinutes"]) * 60
                if t["status"] == "raised":
                    change_status(tcid, t, "assigned", "Console")
                else:
                    tl(t, "assigned", f"Assigned to {t['tech']}", "Console")
            elif action == "complete":
                if t["status"] not in ("assigned", "on_way", "arrived"):
                    raise ApiError(409, f"cannot complete a ticket that is {t['status']}")
                ctype = self.headers.get("Content-Type", "")
                photo, note = None, None
                if ctype.startswith("multipart/") or ctype.startswith("image/") or b.get("photo") or b.get("data"):
                    data, fields = self._image_from_request(raw, b)
                    note = (fields or {}).get("note")
                    if data:
                        photo = save_photo(data, base)["url"]
                elif b.get("photoUrl"):
                    photo = media_url_ok(b["photoUrl"])
                note = str(note or b.get("note") or "").strip()[:500] or None
                t["completion"] = {"photoUrl": photo, "note": note, "ts": now(), "by": t["tech"]}
                change_status(tcid, t, "done", t["tech"] or "Console")
            elif action == "confirm":
                if t["status"] != "done":
                    raise ApiError(409, "only a ticket marked fixed can be confirmed")
                if not isinstance(b.get("fixed"), bool):
                    raise ApiError(400, "fixed must be true or false")
                note = str(b.get("note") or "").strip()[:500] or None
                if b["fixed"]:
                    t["confirmation"] = {"fixed": True, "ts": now(), "note": note}
                    tl(t, "confirmed", "Confirmed fixed", res_name)
                else:
                    t["confirmation"] = None
                    t["completion"] = None
                    t["etaTs"] = None          # the old ETA has passed; the console sets a new one when it reassigns
                    t["reopenCount"] += 1
                    t["status"] = "assigned" if t["tech"] else "raised"
                    tl(t, "reopened", "Reopened: not fixed" + (f" · “{note}”" if note else ""), res_name)
            elif action in ("advance", "status"):
                new = str(b.get("status") or "") if action == "status" else \
                    {"raised": "assigned", "assigned": "on_way", "on_way": "arrived", "arrived": "done"}.get(t["status"])
                if not new:
                    raise ApiError(409, f"nothing comes after {t['status']}")
                if new == "done":
                    if t["status"] not in ("assigned", "on_way", "arrived"):
                        raise ApiError(409, f"cannot complete a ticket that is {t['status']}")
                    if not t["completion"]:
                        t["completion"] = {"photoUrl": None, "note": None, "ts": now(), "by": t["tech"]}
                change_status(tcid, t, new, t["tech"] if new == "done" and t["tech"] else "Console")
            elif action == "rate":
                if t["status"] != "done":
                    raise ApiError(409, "only a ticket marked fixed can be rated")
                change_status(tcid, t, "rated", res_name, rating=b.get("rating"), comment=b.get("comment"))
            elif action == "sla":
                if b.get("expireNow"):
                    # first press: the response time lapses now (level 1); pressed again: level 2 now
                    if t["escalation"] and t["escalation"].get("nextTs"):
                        t["escalation"]["nextTs"] = now()
                    else:
                        t["slaDueTs"] = min(t["slaDueTs"], now())
                else:
                    try:
                        mins = float(b.get("minutes"))
                    except Exception:
                        raise ApiError(400, "minutes (number) or expireNow:true is required")
                    if not 0 <= mins <= 24 * 60:
                        raise ApiError(400, "minutes must be 0–1440")
                    t["slaDueTs"] = now() + mins * 60
                    t["slaMinutes"] = int(round((t["slaDueTs"] - t["createdTs"]) / 60))
                    t["slaBasis"] = "demo"
                    if t["slaDueTs"] > now():
                        t["escalation"] = None
                        t["escalations"] = []
                    tl(t, "sla", f"Response time set: due {clock(t['slaDueTs'])}", "Console")
                check_slas()
            return {"ticket": view_ticket(t)}
        if p == "/api/sla-demo":
            mins = b.get("minutes")
            if mins is not None:
                try:
                    mins = float(mins)
                except Exception:
                    raise ApiError(400, "minutes must be a number or null")
                if not 0.5 <= mins <= 24 * 60:
                    raise ApiError(400, "minutes must be 0.5–1440")
                mins = int(mins) if mins == int(mins) else mins
            SETTINGS["demoSlaMinutes"] = mins
            return {"settings": dict(SETTINGS)}

        # ---- bookings (3.2)
        if p == "/api/bookings":
            title = str(b.get("title") or "").strip()[:160]
            if not title:
                raise ApiError(400, "title is required")
            st = b.get("status", "confirmed")
            if st not in ("requested", "confirmed"):
                raise ApiError(400, "status must be requested or confirmed")
            start = b.get("startTs")
            if start is not None and not isinstance(start, (int, float)):
                raise ApiError(400, "startTs must be epoch seconds")
            bk = {"id": new_id("B"), "title": title, "when": str(b.get("when") or "")[:60],
                  "place": str(b.get("place") or "")[:120], "icon": str(b.get("icon") or "sparkles")[:40],
                  "status": st, "startTs": float(start) if start else None,
                  "guests": int(b["guests"]) if str(b.get("guests") or "").isdigit() else None,
                  "note": str(b.get("note") or "").strip()[:300] or None, "createdTs": now(),
                  "source": str(b.get("source") or "chat")[:20], "messageId": b.get("messageId"),
                  "whenFixed": bool(b.get("when")) and not start}
            w["bookings"].append(bk)
            chat_add(w, "system", booking_line(bk, st), kind="booking", bookingId=bk["id"])
            return {"booking": view_booking(bk)}
        m = re.fullmatch(r"/api/bookings/([A-Za-z0-9-]+)", p)
        if m:
            bcid, bk = find_in("bookings", m.group(1))
            old = bk.get("status", "confirmed")
            for k in ("title", "place", "icon", "note"):
                if k in b:
                    bk[k] = str(b[k] or "")[:160]
            if "startTs" in b:
                if not isinstance(b["startTs"], (int, float)):
                    raise ApiError(400, "startTs must be epoch seconds")
                bk["startTs"], bk["whenFixed"] = float(b["startTs"]), False
            if b.get("when"):
                bk["when"], bk["whenFixed"] = str(b["when"])[:60], not bk.get("startTs")
            if "guests" in b:
                bk["guests"] = int(b["guests"]) if str(b["guests"] or "").isdigit() else None
            if "status" in b:
                if b["status"] not in ("requested", "confirmed", "cancelled"):
                    raise ApiError(400, "status must be requested, confirmed or cancelled")
                bk["status"] = b["status"]
                if b["status"] != old:
                    chat_add(WORLDS[bcid], "system", booking_line(bk, b["status"]), kind="booking", bookingId=bk["id"])
            return {"booking": view_booking(bk)}
        if p == "/api/request":   # v1, deprecated: ticket + booking with a shared id
            if not str(b.get("title") or "").strip():
                b["title"] = "Request"
            b.setdefault("category", "Concierge")
            t = create_ticket(w, cid, dict(b, source="chat", kind="service", location=b.get("place", "")))
            if not t["tech"]:
                t["status"] = "assigned"
            w["bookings"].append({"id": t["id"], "title": t["title"], "when": str(b.get("when") or ""),
                                  "place": str(b.get("place") or ""), "icon": b.get("icon", "sparkles"),
                                  "status": "confirmed", "startTs": None, "guests": None, "note": None,
                                  "createdTs": now(), "source": "chat", "messageId": None, "whenFixed": True})
            chat_add(w, "system", f"Request created: {t['title']} · {b.get('when', '')}", kind="ticket", ticketID=t["id"])
            return {"ticket": view_ticket(t)}

        # ---- guests and invites (3.3)
        if p == "/api/invites":
            name = str(b.get("name") or "").strip()[:80]
            if not name:
                raise ApiError(400, "name is required")
            t0 = now()
            try:
                start = float(b["startTs"]) if b.get("startTs") is not None else t0 + float(b.get("startInMinutes") or 0) * 60
                end = float(b["endTs"]) if b.get("endTs") is not None else start + float(b.get("durationMinutes") or 180) * 60
            except Exception:
                raise ApiError(400, "startTs/endTs must be epoch seconds")
            if end <= start:
                raise ApiError(400, "endTs must be after startTs")
            code = invite_code(w)
            inv = {"id": new_id("I"), "name": name, "host": str(b.get("host") or res_name)[:80],
                   "hostHome": HOME_LABEL[cid], "windowStartTs": start, "windowEndTs": end,
                   "windowLabel": str(b.get("windowLabel") or "")[:80] or window_label(start, end),
                   "note": str(b.get("note") or "").strip()[:200] or None,
                   "code": code, "codeDisplay": f"{code[:3]} {code[3:]}", "status": "invited",
                   "createdTs": t0, "arrivedTs": None, "decidedTs": None, "gateEventId": None}
            w["invites"].append(inv)
            return {"invite": view_invite(inv, base)}
        m = re.fullmatch(r"/api/invites/([A-Za-z0-9-]+)/(arrive|cancel)", p)
        if m:
            icid, inv = find_in("invites", m.group(1))
            if m.group(2) == "cancel":
                if inv["status"] in ("arrived", "approved"):
                    raise ApiError(409, f"the guest has already {inv['status']}")
                inv["status"] = "cancelled"
            else:
                if inv["status"] == "cancelled":
                    raise ApiError(409, "this invite was cancelled")
                gate_event(icid, inv)
            return {"invite": view_invite(inv, base), "guest": WORLDS[icid]["guest"]}
        if p == "/api/guest":     # v1 gate event (walk-in), or an invited guest with inviteId
            if b.get("inviteId"):
                icid, inv = find_in("invites", str(b["inviteId"]))
                if inv["status"] == "cancelled":
                    raise ApiError(409, "this invite was cancelled")
                return {"guest": gate_event(icid, inv, b.get("detail"))}
            name = str(b.get("name") or "").strip()[:80] or "Guest"
            w["guest"] = {"id": new_id("G"), "name": name,
                          "detail": str(b.get("detail") or "Walk-in at Gate 2 · photo verified")[:160],
                          "status": "waiting", "ts": now(), "inviteId": None, "host": None,
                          "windowLabel": None, "decidedTs": None, "decidedBy": None}
            w["gateLog"].append(w["guest"])
            return {"guest": w["guest"]}
        if p == "/api/guest/decision":
            dec = b.get("decision", "approved")
            if dec not in ("approved", "declined"):
                raise ApiError(400, "decision must be approved or declined")
            gid, iid = b.get("id"), b.get("inviteId")
            hit = None
            for c, ww in WORLDS.items():
                g = ww["guest"]
                if g and ((gid and g["id"] == gid) or (iid and g.get("inviteId") == iid)):
                    hit = (c, g)
            if not hit:
                for c, ww in WORLDS.items():
                    for inv in ww["invites"]:
                        if (iid and inv["id"] == iid) or (gid and inv.get("gateEventId") == gid):
                            inv.update(status=dec, decidedTs=now())
                            return {"invite": view_invite(inv, base)}
                raise ApiError(404, "no guest with that id")
            c, g = hit
            g.update(status=dec, decidedTs=now(), decidedBy=str(b.get("by") or "resident")[:20])
            if g.get("inviteId"):
                for inv in WORLDS[c]["invites"]:
                    if inv["id"] == g["inviteId"]:
                        inv.update(status=dec, decidedTs=now())
            return {"guest": g}
        if p == "/api/guest/clear":
            w["guest"] = None
            return {}

        # ---- Promise Ledger (3.5)
        m = re.fullmatch(r"/api/promises/([A-Za-z0-9-]+)/query", p)
        if m or p == "/api/promise-query":
            pid = m.group(1) if m else str(b.get("promiseId") or "")
            item = next((x for x in LEDGER[cid] if x["id"] == pid), None)
            if not item:
                raise ApiError(404, "no such promise in this community")
            text = str(b.get("text") or "").strip()
            if not text:
                raise ApiError(400, "text is required")
            qy = {"id": new_id("Q"), "promiseId": pid, "promiseTitle": item["title"], "text": text[:1000],
                  "from": "resident", "status": "open", "ts": now(), "answer": None, "answeredTs": None, "answeredBy": None}
            w["queries"].append(qy)
            return {"query": qy}
        m = re.fullmatch(r"/api/queries/([A-Za-z0-9-]+)/answer", p)
        if m:
            qcid, qy = find_in("queries", m.group(1))
            ans = str(b.get("answer") or "").strip()
            if not ans:
                raise ApiError(400, "answer is required")
            by = people_for(qcid)["manager"]["name"]
            qy.update(status="answered", answer=ans[:2000], answeredTs=now(), answeredBy=by)
            chat_add(WORLDS[qcid], "manager", f"About “{qy['promiseTitle']}”: {ans[:2000]}", kind="promise",
                     promiseId=qy["promiseId"], queryId=qy["id"])
            return {"query": qy}

        # ---- notices and Sky Island (3.1)
        if p in ("/api/notices", "/api/notice"):
            title = str(b.get("title") or "").strip()[:120]
            if not title:
                raise ApiError(400, "title is required")
            n = {"id": new_id("N"), "title": title, "body": str(b.get("body") or "").strip()[:1000], "ts": now(), "sample": False}
            w["notices"].append(n)
            return {"notice": dict(n, dateLabel=date_label(n["ts"]))}
        m = re.fullmatch(r"/api/notices/([A-Za-z0-9-]+)/delete", p)
        if m:
            ncid, n = find_in("notices", m.group(1))
            WORLDS[ncid]["notices"].remove(n)
            return {}
        if p == "/api/sky":
            sky = w["sky"]
            if b.get("mode") == "live":
                sky["mode"] = "live"
                apply_feed(cid)
            for k in ("windKmh", "tempC", "aqi", "capacityNow", "capacityMax"):
                if k in b:
                    try:
                        sky[k] = int(round(float(b[k])))
                    except Exception:
                        raise ApiError(400, f"{k} must be a number")
            if "status" in b:
                if b["status"] not in ("open", "caution", "closed"):
                    raise ApiError(400, "status must be open, caution or closed")
                sky["status"] = b["status"]
            if "note" in b:
                sky["note"] = str(b["note"] or "")[:200]
            if any(k in b for k in ("windKmh", "status", "note")) and b.get("mode") != "live":
                sky["mode"], sky["source"], sky["updatedTs"] = "manual", "console", now()
            return {"sky": sky}

        # ---- people photos (3.1, 3.4)
        m = re.fullmatch(r"/api/people/([A-Za-z0-9-]+)(/photo)?", p)
        if m:
            pid = m.group(1)
            if pid not in PEOPLE:
                raise ApiError(404, "no such person")
            if m.group(2):
                data, _ = self._image_from_request(raw, b)
                PEOPLE[pid]["photoUrl"] = save_photo(data, base)["url"]
            elif "photoUrl" in b:
                PEOPLE[pid]["photoUrl"] = media_url_ok(b["photoUrl"])
            save_people()
            return {"person": person(pid)}

        if p == "/api/reset":
            for c in WORLDS:
                WORLDS[c] = fresh_world(c)
                apply_feed(c)
            return {}
        raise ApiError(404, "not found")


def updates_view(cid, since):
    """What the app needs to stay live: its tickets, the guest at the gate, the newest chat lines."""
    w = WORLDS[cid]
    return {"ok": True, "version": VERSION[0], "since": since, "changed": VERSION[0] > since,
            "serverTime": now(), "community": cid,
            "tickets": [view_ticket(t) for t in w["tickets"]],
            "guest": w["guest"],
            "chat": w["chat"][-30:]}


def is_json_only(b):
    return not (b.get("data") or b.get("photo"))


def gate_event(cid, inv, detail=None):
    w = WORLDS[cid]
    first = inv["host"].split(" ")[0]
    g = {"id": new_id("G"), "name": inv["name"],
         "detail": str(detail or f"Invited by {first} · Gate 2")[:160],
         "status": "waiting", "ts": now(), "inviteId": inv["id"], "host": inv["host"],
         "windowLabel": inv["windowLabel"], "decidedTs": None, "decidedBy": None}
    w["guest"] = g
    w["gateLog"].append(g)
    inv.update(status="arrived", arrivedTs=now(), gateEventId=g["id"], decidedTs=None)
    return g


def background():
    """SLA escalation every 2 s; the Sky Island feed every 10 min (retry after 2 min on failure)."""
    while True:
        try:
            with LOCK:
                check_slas()
            for cid, f in FEED.items():
                last = f["attemptTs"] or 0
                wait = 600 if f["ok"] else 120
                if now() - last >= wait:
                    f["attemptTs"] = now()
                    threading.Thread(target=fetch_weather, args=(cid,), daemon=True).start()
        except Exception:
            pass
        time.sleep(2)


if __name__ == "__main__":
    ThreadingHTTPServer.daemon_threads = True
    srv = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    threading.Thread(target=background, daemon=True).start()
    print(f"MAV console on http://localhost:{PORT}")
    for ip in lan_ips():
        print(f"  iPhone > Profile > Demo console: http://{ip}:{PORT}")
    srv.serve_forever()
