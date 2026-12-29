"""Local web server for Fund Finder. Listens on this computer only."""
import json
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import amfi

PORT = 8765
FILES = {"/": ("index.html", "text/html"), "/calc.js": ("calc.js", "text/javascript"),
         "/screen.js": ("screen.js", "text/javascript"), "/build.js": ("build.js", "text/javascript"),
         "/meta.json": ("meta.json", "application/json"), "/funds.json": ("funds.json", "application/json")}
state = {"running": False, "done": 0, "total": 1, "message": "", "error": None}
lock = threading.Lock()


def run_refresh():
    try:
        amfi.refresh(lambda d, t, m: state.update(done=d, total=t, message=m))
    except Exception as e:  # shown on screen; the previous dataset stays in place
        state["error"] = str(e)
    finally:
        state["running"] = False


class Handler(BaseHTTPRequestHandler):
    def send(self, code, body, ctype="application/json"):
        if not isinstance(body, bytes):
            body = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def local(self):
        ok = self.headers.get("Host", "") in (f"127.0.0.1:{PORT}", f"localhost:{PORT}")
        if not ok:
            self.send(403, {"error": "Local access only"})
        return ok

    def do_GET(self):
        if not self.local():
            return
        path = self.path.split("?")[0]
        if path in FILES:
            name, ctype = FILES[path]
            f = amfi.WEB / name
            self.send(200, f.read_bytes(), ctype) if f.exists() else self.send(404, {"error": "No data yet"})
        elif path == "/api/status":
            self.send(200, state)
        else:
            self.send(404, {"error": "Not found"})

    def do_POST(self):
        if not self.local():
            return
        # The custom header stops other websites from triggering a download.
        if self.path != "/api/refresh" or self.headers.get("X-Fund-Finder") != "1":
            return self.send(404, {"error": "Not found"})
        with lock:
            if not state["running"]:
                state.update(running=True, done=0, total=1, message="Starting", error=None)
                threading.Thread(target=run_refresh, daemon=True).start()
        self.send(202, state)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    url = f"http://127.0.0.1:{PORT}/"
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError:
        print("Fund Finder is already running. Opening it in your browser.")
        webbrowser.open(url)
        raise SystemExit
    print(f"Fund Finder is running at {url}\nKeep this window open. Press Control+C to stop.")
    webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
