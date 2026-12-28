"""Local preview server for the design studies. Holds many connections at once and never serves a stale file."""
import functools, http.server, os, urllib.parse
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Handler(http.server.SimpleHTTPRequestHandler):
    # Only the app and the studies are served: no hidden files, no folder listings.
    def send_head(self):
        parts = [p for p in urllib.parse.unquote(urllib.parse.urlsplit(self.path).path).split('/') if p]
        if not parts:
            self.send_response(302); self.send_header('Location', '/studies/index.html'); self.send_header('Content-Length', '0'); self.end_headers(); return None
        if parts[0] not in ('app', 'studies') or any(p.startswith('.') for p in parts):
            self.send_error(404); return None
        return super().send_head()
    def list_directory(self, path):
        self.send_error(404); return None
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()
    def log_message(self, *a): pass
class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 256
Server(('127.0.0.1', 4180), functools.partial(Handler, directory=ROOT)).serve_forever()
