"""MAV demo console server (DPR §10: "a simple web console plays the part of the concierge
and operations team, and building systems are simulated from that console").

Run:  python server.py        → open http://localhost:5700 on the laptop,
      and put http://<laptop-LAN-IP>:5700 into the app's Profile → Demo console.
Standard library only. State is in memory; POST /api/reset clears it.
"""
import json, os, socket, threading, time, uuid
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlparse, parse_qs

PORT = int(os.environ.get("PORT", 5700))
HERE = Path(__file__).parent
LOCK = threading.Lock()
VERSION = [1]
LAST_SEEN = {}

SLA = {"Electrical": 240, "Plumbing": 240, "HVAC": 360, "Carpentry": 720, "Concierge": 60, "Amenity": 30}


def fresh_world(cid):
    sky = ({"status": "open", "windKmh": 12, "tempC": 24, "aqi": 48, "note": "Calm and clear. Sunrise at 6:21 AM.",
            "capacityNow": 18, "capacityMax": 60}
           if cid == "iris" else
           {"status": "open", "windKmh": 9, "tempC": 25, "aqi": 61, "note": "Pool deck open till 10 PM.",
            "capacityNow": 42, "capacityMax": 120})
    return {"chat": [], "tickets": [], "guest": None, "sky": sky, "bookings": [], "notices": []}


WORLDS = {"iris": fresh_world("iris"), "wave": fresh_world("wave")}


def bump():
    VERSION[0] += 1


def now():
    return time.time()


def new_id(prefix):
    return f"{prefix}-{uuid.uuid4().hex[:8]}"


def find_ticket(tid):
    for cid, w in WORLDS.items():
        for t in w["tickets"]:
            if t["id"] == tid:
                return cid, t
    return None, None


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def _send(self, code, body, ctype="application/json"):
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if not n:
            return {}
        raw = self.rfile.read(n) or b"{}"
        for enc in ("utf-8", "cp1252"):
            try:
                return json.loads(raw.decode(enc))
            except Exception:
                continue
        return {}

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()

    def do_GET(self):
        u = urlparse(self.path)
        if u.path.startswith("/3d/"):
            # static files for the 3D flat viewer (mav-ios/3d), so phones on the LAN can open it
            import mimetypes
            base = (HERE.parent / "3d").resolve()
            f = (base / u.path[4:].lstrip("/")).resolve()
            if base not in f.parents or not f.is_file():
                return self._send(404, {"error": "not found"})
            ctype = {".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json",
                     ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".hdr": "application/octet-stream",
                     ".css": "text/css", ".html": "text/html; charset=utf-8"}.get(f.suffix.lower()) \
                or mimetypes.guess_type(f.name)[0] or "application/octet-stream"
            return self._send(200, f.read_bytes(), ctype)
        if u.path in ("/", "/console", "/index.html"):
            return self._send(200, (HERE / "console.html").read_bytes(), "text/html; charset=utf-8")
        if u.path == "/api/state":
            cid = parse_qs(u.query).get("community", ["iris"])[0]
            LAST_SEEN.update({"ip": self.client_address[0], "ts": now(), "community": cid})
            with LOCK:
                w = WORLDS.get(cid) or WORLDS["iris"]
                return self._send(200, {"version": VERSION[0], **w})
        if u.path == "/api/console":
            with LOCK:
                return self._send(200, {"version": VERSION[0], "worlds": WORLDS, "ips": lan_ips(), "port": PORT,
                                        "phone": LAST_SEEN})
        self._send(404, {"error": "not found"})

    def do_POST(self):
        u = urlparse(self.path)
        if u.path == "/api/save-capture":
            # local QA only: the 3D viewer posts a PNG frame, saved under mav-ios/3d/build/compare
            name = "".join(ch for ch in parse_qs(u.query).get("name", ["frame"])[0] if ch.isalnum() or ch in "-_")
            n = int(self.headers.get("Content-Length") or 0)
            out = HERE.parent / "3d" / "build" / "compare" / f"{name}.png"
            out.write_bytes(self.rfile.read(n))
            return self._send(200, {"ok": True, "bytes": n})
        b = self._body()
        with LOCK:
            cid = b.get("community", "iris")
            w = WORLDS.get(cid) or WORLDS["iris"]

            if u.path == "/api/chat":
                w["chat"].append({"id": new_id("m"), "from": b.get("from", "resident"),
                                  "text": str(b.get("text", ""))[:2000], "ts": now()})
            elif u.path == "/api/request":
                # Console turns a chat request into an accountable ticket (+ a plan on Home)
                b.setdefault("title", "Request")
                t = {"id": new_id("T"), "title": b["title"], "location": b.get("place", ""),
                     "category": b.get("category", "Concierge"), "status": "assigned",
                     "tech": b.get("tech"), "techRole": b.get("techRole"), "etaTs": None,
                     "slaMinutes": SLA.get(b.get("category", "Concierge"), 60), "createdTs": now(),
                     "source": "chat", "note": None, "rating": None}
                w["tickets"].append(t)
                w["bookings"].append({"id": t["id"], "title": b["title"], "when": b.get("when", ""),
                                      "place": b.get("place", ""), "icon": b.get("icon", "sparkles")})
                w["chat"].append({"id": new_id("m"), "from": "system", "ts": now(), "ticketID": t["id"],
                                  "text": f"Request created: {b['title']} · {b.get('when', '')}"})
            elif u.path == "/api/tickets":
                cat = b.get("category", "Electrical")
                w["tickets"].append({"id": new_id("T"), "title": b.get("title", "Request"),
                                     "location": b.get("location", ""), "category": cat, "status": "raised",
                                     "tech": None, "techRole": None, "etaTs": None,
                                     "slaMinutes": SLA.get(cat, 240), "createdTs": now(),
                                     "source": b.get("source", "3d"), "note": b.get("note") or None, "rating": None})
            elif u.path.startswith("/api/tickets/"):
                _, t = find_ticket(u.path.rsplit("/", 1)[-1])
                if not t:
                    return self._send(404, {"error": "no ticket"})
                for k in ("status", "tech", "techRole", "rating"):
                    if k in b:
                        t[k] = b[k]
                if "etaMinutes" in b:
                    t["etaTs"] = now() + float(b["etaMinutes"]) * 60
            elif u.path == "/api/guest":
                w["guest"] = {"id": new_id("G"), "name": b.get("name", "Guest"),
                              "detail": b.get("detail", "Walk-in at Gate 2 · photo verified"),
                              "status": "waiting", "ts": now()}
            elif u.path == "/api/guest/decision":
                for ww in WORLDS.values():
                    g = ww["guest"]
                    if g and g["id"] == b.get("id"):
                        g["status"] = b.get("decision", "approved")
            elif u.path == "/api/guest/clear":
                w["guest"] = None
            elif u.path == "/api/notice":
                w["notices"].append({"id": new_id("N"), "title": b.get("title", "Notice"),
                                     "body": b.get("body", ""), "ts": now()})
            elif u.path == "/api/sky":
                w["sky"].update({k: v for k, v in b.items() if k != "community"})
            elif u.path == "/api/reset":
                WORLDS["iris"], WORLDS["wave"] = fresh_world("iris"), fresh_world("wave")
            else:
                return self._send(404, {"error": "not found"})
            bump()
            return self._send(200, {"ok": True, "version": VERSION[0]})


def lan_ips():
    """The address the iPhone should use: the interface that carries the default route
    (Wi-Fi), not the virtual WSL / Hyper-V adapters."""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return [ip]
    except Exception:
        return []


if __name__ == "__main__":
    print(f"MAV console on http://localhost:{PORT}")
    for ip in lan_ips():
        print(f"  iPhone > Profile > Demo console: http://{ip}:{PORT}")
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
