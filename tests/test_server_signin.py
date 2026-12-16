"""End to end test of server sign in: backend plus the built page with CONFIG.apiBase set.

Run from the repository root:  CHROME_PATH=/path/to/chrome python tests/test_server_signin.py
"""
import functools
import http.server
import os
import pathlib
import subprocess
import sys
import tempfile
import threading
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
API_PORT, WEB_PORT = 8765, 8766


def main():
    tmp = pathlib.Path(tempfile.mkdtemp())
    html = (ROOT / "index.html").read_text(encoding="utf-8").replace("apiBase: ''", "apiBase: 'http://127.0.0.1:%d'" % API_PORT)
    (tmp / "site.html").write_text(html, encoding="utf-8")
    env = dict(os.environ, ECM_ADMIN_EMAIL="admin@zema.test", ECM_ADMIN_PASSWORD="Choose!AStrong1",
               ECM_DB=str(tmp / "e2e.db"), ECM_PORT=str(API_PORT))
    server = subprocess.Popen([sys.executable, "-m", "ecm_backend.server"], cwd=str(ROOT / "backend"), env=env,
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(tmp))
    web = http.server.ThreadingHTTPServer(("127.0.0.1", WEB_PORT), handler)
    threading.Thread(target=web.serve_forever, daemon=True).start()
    failures = 0
    try:
        with sync_playwright() as p:
            opts = {"headless": True, "args": ["--no-sandbox"]}
            if os.environ.get("CHROME_PATH"):
                opts["executable_path"] = os.environ["CHROME_PATH"]
            browser = p.chromium.launch(**opts)
            page = browser.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto("http://127.0.0.1:%d/site.html" % WEB_PORT)
            page.wait_for_timeout(1500)

            def check(name, ok):
                nonlocal failures
                print(("PASS " if ok else "FAIL ") + name)
                failures += 0 if ok else 1

            page.fill("input[name=email]", "admin@zema.test")
            page.fill("input[name=password]", "Wrong!Pass1")
            page.click("form[data-kind=signin] button[type=submit]")
            page.wait_for_timeout(800)
            check("wrong password is refused by the server", "not correct" in page.inner_text("#aerr"))
            page.fill("input[name=password]", "Choose!AStrong1")
            page.click("form[data-kind=signin] button[type=submit]")
            page.wait_for_timeout(1500)
            check("server sign in opens the application", page.locator("body.signed-out").count() == 0)
            check("token kept for this tab only", bool(page.evaluate("sessionStorage.getItem('ecm-api-token')")))
            check("no browser errors", not errors)
            browser.close()
    finally:
        server.terminate()
        web.shutdown()
    print("%d failure(s)" % failures)
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
