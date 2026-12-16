"""Browser tests for inspection priority, freeboard forecast, acknowledgement timers, monthly return export,
open data page, public river page and installable app files.
Run from the repository root: python tests/test_more.py
"""
import asyncio, json, os, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "index.html").as_uri()
PW = "Demo!2026x"

async def login(pg, email):
    await pg.fill("#af input[name=email]", email); await pg.fill("#af input[name=password]", PW)
    await pg.click("#af button[type=submit]"); await pg.wait_for_timeout(1500)
    c = pg.locator("#modal-bg.open #modal-body [data-cancel]")
    if await c.count(): await c.click()

async def main():
    failures = []
    def check(n, ok):
        print(("PASS " if ok else "FAIL ") + n)
        if not ok: failures.append(n)
    async with async_playwright() as p:
        opts = {"args": ["--no-sandbox"]}
        if os.environ.get("CHROME_PATH"): opts["executable_path"] = os.environ["CHROME_PATH"]
        b = await p.chromium.launch(**opts)
        ctx = await b.new_context(viewport={"width": 1400, "height": 1000}, accept_downloads=True)
        pg = await ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        await pg.goto(URL); await pg.wait_for_timeout(1200)
        await login(pg, "inspector@demo.local")
        await pg.click("#tabs button[data-tab=priority]")
        t = await pg.inner_text("#main")
        check("priority ranks mines", "Inspection priority" in t and "of 100" in t and "Rank" in t)
        async with pg.expect_download() as d:
            await pg.click("#pr-csv")
        dl = await d.value
        txt = pathlib.Path(await dl.path()).read_text()
        check("priority csv exported", txt.startswith("Rank,Mine,Score") and "Demo Mine" in txt)
        await pg.click("#tabs button[data-tab=freeboard]")
        t = await pg.inner_text("#main")
        check("freeboard forecast shown", "Dam freeboard forecast" in t and "Lowest in 7 days" in t and "Demonstration water balance" in t)
        await pg.fill("#fb-rise", "0.05"); await pg.dispatch_event("#fb-rise", "change"); await pg.wait_for_timeout(300)
        t = await pg.inner_text("#main")
        check("heavier rise forecasts a crossing", "Below limit on day" in t)
        await pg.click("#tabs button[data-tab=timers]")
        t = await pg.inner_text("#main")
        check("timers screen", "Acknowledgement timers" in t and "Waiting to be acknowledged" in t and "Nothing is sent" in t)
        await pg.click("#tabs button[data-tab=zemareturn]")
        t = await pg.inner_text("#main")
        check("return screen", "Monthly return export" in t and "official return template" in t)
        async with pg.expect_download() as d:
            await pg.click("[data-ret-html=a]")
        dl = await d.value
        html = pathlib.Path(await dl.path()).read_text()
        check("return html has sections", "Continuous monitoring" in html and "Licence conditions" in html and "Operator to confirm" in html)
        async with pg.expect_download() as d:
            await pg.click("[data-ret-csv=a]")
        dl = await d.value
        check("return csv", pathlib.Path(await dl.path()).read_text().startswith("Point,Parameter"))
        await pg.click("#tabs button[data-tab=opendata]")
        t = await pg.inner_text("#main")
        check("open data page", "/api/v1/Datastreams" in t and "Satellite turbidity check" in t and "Design only" in t and "Install on a phone" in t)
        async with pg.expect_download() as d:
            await pg.click("#od-std")
        dl = await d.value
        std = json.loads(pathlib.Path(await dl.path()).read_text())
        check("data standard json", std["version"] == "0.1" and len(std["points"]) == 3)
        await pg.click("#tabs button[data-tab=publicpage]")
        t = await pg.inner_text("#main")
        check("public page preview", "Public river page" in t and "no raw readings" in t.lower())
        await pg.goto(URL + "#public"); await pg.wait_for_timeout(1500)
        check("public page opens without sign in", await pg.locator("#pubwrap").count() == 1 and "ClearStream river status" in await pg.inner_text("#pubwrap"))
        await pg.click("#pub-close"); await pg.wait_for_timeout(300)
        check("public page closes", await pg.locator("#pubwrap").count() == 0)
        await pg.click("#signout-btn"); await pg.wait_for_timeout(600)
        await login(pg, "operator.c@demo.local")
        tabs = await pg.inner_text("#tabs")
        check("operator has the shared tools", "Freeboard forecast" in tabs and "Acknowledgement timers" in tabs and "Open data and API" in tabs and "Inspection priority" not in tabs)
        manifest = json.loads((ROOT / "manifest.webmanifest").read_text())
        check("manifest and service worker files", manifest["display"] == "standalone" and (ROOT / "sw.js").exists() and (ROOT / "icon-192.png").exists() and (ROOT / "icon-512.png").exists())
        errs = [e for e in errs if "favicon" not in e and "manifest" not in e.lower() and "ERR_FILE" not in e and "Failed to load resource" not in e]
        check("no script errors", not errs)
        if errs: print(errs[:3])
        await b.close()
    print("%d failure(s)" % len(failures))
    raise SystemExit(1 if failures else 0)

asyncio.run(main())
