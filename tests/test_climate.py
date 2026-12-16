"""Browser tests for the climate screen, readings import and WHO benchmark.
Run from the repository root: python tests/test_climate.py
"""
import asyncio, os, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "index.html").as_uri()
PW = "Demo!2026x"

async def main():
    failures = []
    def check(n, ok):
        print(("PASS " if ok else "FAIL ") + n)
        if not ok: failures.append(n)
    async with async_playwright() as p:
        opts = {"args": ["--no-sandbox"]}
        if os.environ.get("CHROME_PATH"): opts["executable_path"] = os.environ["CHROME_PATH"]
        b = await p.chromium.launch(**opts)
        pg = await (await b.new_context(viewport={"width": 1400, "height": 1000})).new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        await pg.goto(URL); await pg.wait_for_timeout(1200)
        await pg.fill("#af input[name=email]", "operator.c@demo.local")
        await pg.fill("#af input[name=password]", PW)
        await pg.click("#af button[type=submit]"); await pg.wait_for_timeout(1500)
        c = pg.locator("#modal-bg.open #modal-body [data-cancel]")
        if await c.count(): await c.click()
        await pg.click("#tabs button[data-tab=climate]")
        t = await pg.inner_text("#main")
        check("climate screen has alert rule table", "Rainfall linked alert rule" in t)
        check("climate screen has risk index", "Climate risk index per mine" in t)
        check("climate screen has resilience score", "Catchment resilience score" in t)
        check("climate screen says demonstration values", "demonstration values" in t)
        await pg.click("#tabs button[data-tab=readings]")
        await pg.fill("#rd-manual input[name=v_ph]", "7.4")
        await pg.fill("#rd-manual input[name=v_ec]", "820")
        await pg.click("#rd-manual button[type=submit]"); await pg.wait_for_timeout(500)
        t = await pg.inner_text("#main")
        check("manual reading stored and analysed", "2 readings stored" in t and "Licence limit" in t)
        csv = "date,mine,point,parameter,value,source\n" + "\n".join(
            f"2026-11-{d:02d},c,str,ph,{7.0+0.05*d:.2f},handheld\n2026-11-{d:02d},c,str,ph,{7.0+0.05*d+0.1:.2f},laboratory" for d in range(1, 11)) + "\n2026-11-05,c,str,cu,2.5,laboratory\nbad row,,,,,\n"
        await pg.fill("#rd-paste textarea", csv)
        await pg.click("#rd-paste button[type=submit]"); await pg.wait_for_timeout(600)
        t = await pg.inner_text("#main")
        check("pasted csv imported", "readings stored" in t)
        check("copper over WHO value flagged", "1 of 1" in t and "health based" in t)
        check("paired comparison shown", "Field reading against laboratory result" in t and "Pairs" in t)
        check("chart drawn", await pg.locator(".rdchart").count() == 1)
        check("baseline check shown", "Simple baseline check" in t)
        await pg.click("#tabs button[data-tab=limits]")
        check("limit register shows WHO table", "WHO drinking water guideline values" in await pg.inner_text("#main"))
        await pg.click("#tabs button[data-tab=impact]")
        t = await pg.inner_text("#main")
        check("impact dashboard shows figures", "Impact dashboard" in t and "Warning before breach" in t and "Median time to close" in t)
        check("impact dashboard counts readings", "Entered or imported readings" in t)
        await pg.click("#tabs button[data-tab=alerts]")
        t = await pg.inner_text("#main")
        check("community alerts is design only", "Design only" in t and "No message is sent" in t and "USSD" in t)
        check("alert messages fit the message length shown", "of 160" in t or "two messages" in t)
        await pg.click("#tabs button[data-tab=modelcard]")
        t = await pg.inner_text("#main")
        check("model card lists components", "Rainfall linked alert rule" in t and "Intended use and limits" in t)
        async with pg.expect_download() as dl:
            await pg.click("[data-evidence]")
        d = await dl.value
        path = await d.path()
        html = open(path, encoding="utf-8").read()
        check("evidence pack downloads with WHO table", "ClearStream evidence pack" in html and "WHO guideline value" in html)
        await pg.route("https://api.open-meteo.com/**", lambda r: r.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body='{"daily":{"precipitation_sum":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,30,25,20]}}'))
        await pg.click("#tabs button[data-tab=climate]")
        await pg.check("#rain-live"); await pg.wait_for_timeout(1500)
        t = await pg.inner_text("#main")
        check("live rainfall switch uses the feed", "Live rainfall from Open-Meteo" in t and "75 mm" in t)
        check("no script errors", not errs)
        if errs: print(errs[:3])
        await b.close()
    print("FAILED: " + ", ".join(failures) if failures else "All checks passed")
    raise SystemExit(1 if failures else 0)
asyncio.run(main())
