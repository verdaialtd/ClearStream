"""Checks the published values batch, spill replay, gap scorecard and action queue."""
import pathlib, sys
from playwright.sync_api import sync_playwright
URL = (pathlib.Path(__file__).resolve().parent.parent / "index.html").as_uri()
fails = []
def check(name, ok):
    print(("PASS " if ok else "FAIL ") + name)
    if not ok: fails.append(name)
def login(pg, email):
    pg.fill("#af input[name=email]", email); pg.fill("#af input[name=password]", "Demo!2026x"); pg.click("#af button[type=submit]"); pg.wait_for_timeout(1200)
    c = pg.locator("#modal-bg.open #modal-body [data-cancel]")
    if c.count(): c.click()
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"]); pg = b.new_page(viewport={"width": 1300, "height": 900}); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(800); login(pg, "inspector@demo.local")
    pg.click("#tabs button[data-tab=replay]"); pg.wait_for_timeout(500); t = pg.inner_text("#main")
    check("replay shows published table", "Chambishi Stream" in t and "79.950" in t and "Table 1" in t)
    check("replay flags warning before breach", "Early warning raised" in t and "Limit breach raised" in t)
    check("replay states dummy readings", "dummy reconstruction" in t)
    with pg.expect_download() as d: pg.click("#pub-csv")
    check("batch csv downloads", d.value.suggested_filename.endswith(".csv"))
    pg.click("#tabs button[data-tab=gaps]"); pg.wait_for_timeout(500); t = pg.inner_text("#main")
    check("gap scorecard lists mines", "Demo Mine C" in t and "Gap status" in t)
    check("action queue present", "Flag for action queue" in t)
    pg.click("#signout-btn"); pg.wait_for_timeout(500); login(pg, "operator.c@demo.local")
    check("operator sees replay and gaps tabs", pg.locator("#tabs button[data-tab=replay]").count() == 1 and pg.locator("#tabs button[data-tab=gaps]").count() == 1)
    check("no script errors", not errs)
    if errs: print(errs[:3])
    b.close()
sys.exit(1 if fails else 0)
