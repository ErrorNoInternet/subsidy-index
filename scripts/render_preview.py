#!/usr/bin/env python3
"""Render the link preview image from the live page.

Serves the repository locally, opens preview.html in headless Chromium and
writes preview.png (1200x630) to the repository root.

Usage:
  render_preview.py
"""

import functools
import http.server
import os
import subprocess
import tempfile
import threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "preview.png")


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    handler = functools.partial(Handler, directory=ROOT)
    with (
        http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server,
        tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile,
    ):
        threading.Thread(target=server.serve_forever, daemon=True).start()
        subprocess.run(
            [
                "chromium",
                "--headless=new",
                "--hide-scrollbars",
                "--force-prefers-reduced-motion",
                "--blink-settings=preferredColorScheme=0",
                "--force-device-scale-factor=1.5",
                "--window-size=800,420",
                "--virtual-time-budget=5000",
                f"--user-data-dir={profile}",
                f"--screenshot={OUT}",
                f"http://127.0.0.1:{server.server_port}/scripts/preview.html",
            ],
            check=True,
            stderr=subprocess.DEVNULL,
            timeout=60,
        )
        server.shutdown()
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
