"""Browser tests for the lively view: river strip, map, rings, ticker, night view, tour, SDGs.
Run from the repository root: python tests/test_lively.py
"""
import asyncio
import os
import pathlib

from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "index.html").as_uri()
PW = "Demo!2026x"


async def main():
    failures = []

    def check(name, ok):
        print(("PASS " if ok else "FAIL ") + name)
        if not ok:
            failures.append(name)

    async with async_playwright() as p:
        opts = {"args": ["--no-sandbox"]}
        if os.environ.get("CHROME_PATH"):
            opts["executable_path"] = os.environ["CHROME_PATH"]
        browser = await p.chromium.launch(**opts)
        ctx = await browser.new_context(viewport={"width": 1280, "height": 900})
        pg = await ctx.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        await pg.goto(URL)
        await pg.wait_for_timeout(1200)

        async def sign_in(email):
            await pg.fill("#af input[name=email]", email)
            await pg.fill("#af input[name=password]", PW)
            await pg.click("#af button[type=submit]")
            await pg.wait_for_timeout(1500)

        check("sign in page shows SDG chips", await pg.locator(".sdg-chips span").count() == 5)
        check("sign in page lists no demonstration accounts", "Demonstration accounts" not in await pg.inner_text("#main"))
        check("river strip hidden before sign in", not await pg.is_visible("#river"))

        await sign_in("inspector@demo.local")
        close = pg.locator("#modal-bg.open #modal-body [data-cancel]")
        if await close.count():
            await close.click()
        check("river strip visible after sign in", await pg.is_visible("#river"))
        check("river strip shows pH reading", "pH" in await pg.inner_text("#river"))
        check("alert ticker present", await pg.locator("#river .rtrack").count() == 1)
        check("inspector lands on the map", await pg.locator("#tabs button.active").inner_text() == "Map")
        check("map shows four mines", await pg.locator(".map .mine").count() == 4)
        await pg.click(".map .mine[data-map-op=a]")
        await pg.wait_for_timeout(300)
        check("map side panel switches mine", "Demo Mine A" in await pg.inner_text("#main"))
        check("map panel has status rings", await pg.locator("#main .ring").count() >= 3)
        await pg.click("[data-focus-op=a]")
        await pg.wait_for_timeout(300)
        check("focus button opens overview", await pg.locator("#tabs button.active").inner_text() == "Overview")

        await pg.click("#tabs button[data-tab=sdg]")
        check("sdg screen lists eight goals", await pg.locator(".sdgcard").count() == 8)
        check("sdg screen shows SDG 6 metric", "Live readings within licence limits" in await pg.inner_text("#main"))

        await pg.click("#theme-btn")
        check("night view applies", await pg.get_attribute("html", "data-theme") == "dark")
        check("theme button label flips", await pg.inner_text("#theme-btn") == "Day view")
        await pg.click("#theme-btn")
        check("day view restores", await pg.get_attribute("html", "data-theme") == "light")

        await pg.click("#tour-btn")
        check("tour opens at step 1", "Step 1 of 5" in await pg.inner_text("#tour-card"))
        await pg.click("#tour-card [data-tour='1']")
        check("tour next moves to step 2", "Step 2 of 5" in await pg.inner_text("#tour-card"))
        await pg.keyboard.press("Escape")
        check("escape closes the tour", await pg.locator("#tour-card").count() == 0)

        await pg.click("#signout-btn")
        await pg.wait_for_timeout(500)
        await sign_in("operator.c@demo.local")
        if await close.count():
            await close.click()
        check("operator lands on live dashboard", await pg.locator("#tabs button.active").inner_text() == "Live dashboard")
        check("dashboard has four status rings", await pg.locator("#main .ring").count() == 4)
        check("river strip follows the operator mine", "Demo Mine C" in await pg.inner_text("#river"))
        await pg.click("#tabs button[data-tab=sdg]")
        check("operator sees sdg screen", await pg.locator(".sdgcard").count() == 8)
        check("no browser errors", not errors)
        if errors:
            print(errors[:5])
        await browser.close()
    print("%d failure(s)" % len(failures))
    raise SystemExit(1 if failures else 0)


asyncio.run(main())
