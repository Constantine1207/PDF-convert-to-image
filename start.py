"""Serve the built converter on a private loopback port using Python 3."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser

root = Path(__file__).resolve().parent / "dist"
if not (root / "index.html").is_file():
    raise SystemExit("Build the site first: npm ci && npm run build")

class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript", ".wasm": "application/wasm"}

with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(root))) as server:
    url = f"http://127.0.0.1:{server.server_port}/"
    print(f"PDF Image Studio: {url}\nPress Ctrl+C to stop.", flush=True)
    webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
