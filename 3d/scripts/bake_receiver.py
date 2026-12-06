# Tiny local receiver for the lightmap pilot: the page POSTs files here (CORS open, localhost only).
#   python bake_receiver.py <out_dir> [port]      POST /<filename>  -> <out_dir>/<filename>
import sys, os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
OUT = os.path.abspath(sys.argv[1]); PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 5791
os.makedirs(OUT, exist_ok=True)
class H(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', '*')
    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()
    def do_POST(self):
        name = os.path.basename(self.path.strip('/')) or 'upload.bin'
        n = int(self.headers.get('Content-Length', 0)); data = b''
        while len(data) < n: data += self.rfile.read(min(1 << 22, n - len(data)))
        open(os.path.join(OUT, name), 'wb').write(data)
        print('saved', name, len(data), flush=True)
        self.send_response(200); self._cors(); self.end_headers(); self.wfile.write(b'ok')
    def log_message(self, *a): pass
ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
