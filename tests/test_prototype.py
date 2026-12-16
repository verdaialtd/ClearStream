"""Browser tests for index.html, using Playwright for Python.

Setup (once):
    pip install -r requirements-dev.txt
    python -m playwright install chromium
Run from the repository root:
    python tests/test_prototype.py
Set CHROME_PATH to use an installed Chrome instead of the downloaded browser.
"""
import asyncio
import os
import pathlib
import tempfile

from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "index.html").as_uri()
PW = "Demo!2026x"


async def main():
    tmp = pathlib.Path(tempfile.mkdtemp())
    sheet = tmp / "field-sheet.pdf"
    sheet.write_bytes(b"%PDF-1.4 test field sheet")
    async with async_playwright() as p:
        opts = {"args": ["--no-sandbox"]}
        if os.environ.get("CHROME_PATH"):
            opts["executable_path"] = os.environ["CHROME_PATH"]
        browser = await p.chromium.launch(**opts)
        ctx = await browser.new_context(viewport={"width": 1280, "height": 900}, permissions=["geolocation"],
                                        geolocation={"latitude": -12.5502, "longitude": 28.2441})
        pg = await ctx.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e) + " " + str(getattr(e, "stack", ""))[:400]))
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        await pg.goto(URL)
        await pg.wait_for_timeout(1500)

        async def sign_in(email, pw=PW):
            await pg.fill("#af input[name=email]", email)
            await pg.fill("#af input[name=password]", pw)
            await pg.click("#af button[type=submit]")
            await pg.wait_for_timeout(800)

        async def close_prompt():
            if await pg.locator("#modal-bg.open").count():
                await pg.click("#modal-body [data-cancel]")

        async def check(name, ok):
            print(("PASS " if ok else "FAIL ") + name)
            if not ok:
                failures.append(name)

        failures = []
        # public status page, no account needed
        await pg.click("#signed-out button[data-auth=public]")
        await check("public status page lists mines", "Public compliance status" in await pg.inner_text("#main"))
        await pg.click("#main button[data-auth=signin]")

        # sign in errors and success
        await sign_in("operator.c@demo.local", "wrong")
        await check("wrong password refused", "not correct" in (await pg.inner_text("#aerr")).lower())
        await sign_in("operator.c@demo.local")
        await check("operator signed in", await pg.is_visible("#signout-btn"))

        # field result with breach and attached file
        await pg.click("#tabs button[data-tab=lab]")
        await pg.click("button[data-open=lab]")
        await pg.select_option("#res-mode", "Field")
        await check("field form hides laboratory parameters", not await pg.is_visible("#mf input[name=v_cu]"))
        await pg.fill("#mf input[name=sampleId]", "FS-T1")
        await pg.fill("#mf input[name=instrument]", "MP-09")
        await pg.fill("#mf input[name=v_ph]", "4.8")
        await pg.set_input_files("#mf input[name=file]", str(sheet))
        await pg.click("#mf button[type=submit]")
        await pg.wait_for_timeout(500)
        text = await pg.inner_text("#main")
        await check("field result saved with file and breach", "FS-T1" in text and "field-sheet.pdf" in text and "Breach" in text)

        # laboratory result
        await pg.click("button[data-open=lab]")
        await pg.fill("#mf input[name=sampleId]", "LAB-T1")
        await pg.fill("#mf input[name=lab]", "Test laboratory")
        await pg.fill("#mf input[name=v_cu]", "2.5")
        await pg.click("#mf button[type=submit]")
        await pg.wait_for_timeout(400)
        await check("laboratory breach creates action", "LAB-T1" in await pg.inner_text("#main"))

        # field mode with GPS, then the offline queue
        await pg.click("#tabs button[data-tab=field]")
        await pg.click("#gps-btn")
        await pg.wait_for_timeout(800)
        await pg.fill("#mf input[name=instrument]", "MP-02")
        await pg.fill("#mf input[name=sampleId]", "FM-1")
        await pg.fill("#mf input[name=v_ph]", "4.9")
        await pg.click("#mf button[type=submit]")
        await pg.wait_for_timeout(500)
        await pg.check("#field-offline")
        await pg.fill("#mf input[name=instrument]", "MP-02")
        await pg.fill("#mf input[name=sampleId]", "FM-2")
        await pg.fill("#mf input[name=v_ec]", "700")
        await pg.click("#mf button[type=submit]")
        await pg.wait_for_timeout(400)
        await pg.uncheck("#field-offline")
        await pg.wait_for_timeout(400)
        await pg.click("#tabs button[data-tab=lab]")
        text = await pg.inner_text("#main")
        await check("field mode records position and sends the queue", "At the point" in text and "Sent from queue" in text)

        # alerts outbox and monthly report
        await pg.click("#tabs button[data-tab=outbox]")
        await check("breach alert in the outbox", "Limit breach" in await pg.inner_text("#main"))
        await pg.click("#tabs button[data-tab=monthly]")
        await pg.click("#mr-submit")
        await pg.wait_for_timeout(1000)
        await check("monthly report submitted and frozen", "Monthly monitoring report" in await pg.inner_text("#main"))

        # AI insights
        await pg.click("#tabs button[data-tab=ai]")
        text = await pg.inner_text("#main")
        await check("AI insights shown with indicative label", "Surrogate estimates from live probes" in text and "Indicative only" in text)

        # inspector records a ZEMA result
        await close_prompt()
        await pg.click("#signout-btn")
        await pg.wait_for_timeout(300)
        await sign_in("inspector@demo.local")
        await pg.click("#tabs button[data-tab=lab]")
        await pg.click("button[data-open=lab]")
        await pg.select_option("#mf select[name=op]", "a")
        await pg.fill("#mf input[name=sampleId]", "ZEMA-T1")
        await pg.fill("#mf input[name=lab]", "ZEMA laboratory")
        await pg.fill("#mf input[name=v_pb]", "0.9")
        await pg.click("#mf button[type=submit]")
        await pg.wait_for_timeout(500)
        await check("inspector result recorded by ZEMA", "Recorded by ZEMA" in await pg.inner_text("#main"))

        # report summary helper
        await pg.click("#tabs button[data-tab=docs]")
        await pg.click("button[data-summary] >> nth=0")
        await check("report summary helper opens", "Suggested review focus" in await pg.inner_text("#modal-body"))

        # new operator onboarding: sign up, admin completes checklist, approves
        eis = tmp / "eis.pdf"
        eis.write_bytes(b"%PDF-1.4 test eis")
        await close_prompt()
        await pg.click("#signout-btn")
        await pg.wait_for_timeout(300)
        await pg.click(".auth-tabs button[data-auth=signup]")
        await pg.fill("#af input[name=name]", "Grace Mwale")
        await pg.fill("#af input[name=email]", "grace@kansoko.test")
        await pg.fill("#af input[name=org]", "Kansoko Copper Ltd")
        await pg.select_option("#su-opsel", "__new")
        await pg.fill("#af input[name=siteName]", "Kansoko Mine")
        await pg.fill("#af input[name=town]", "Chililabombwe")
        await pg.fill("#af input[name=lat]", "-12.37")
        await pg.fill("#af input[name=lon]", "27.83")
        await pg.fill("#af input[name=password]", "Strong#Pass1")
        await pg.click("#af button[type=submit]")
        await pg.wait_for_timeout(1200)
        await pg.click("button[data-token]")
        await pg.wait_for_timeout(500)
        await sign_in("admin@demo.local")
        await check("admin sees onboarding prompt", "awaiting onboarding" in await pg.inner_text("#modal-body"))
        await pg.click("#modal-body button[data-go=onboarding]")
        await pg.click('button[data-onb^="eis:"]')
        await pg.fill("#mf input[name=ref]", "EIS/2026/014")
        await pg.fill("#mf input[name=approved]", "2026-10-02")
        await pg.set_input_files("#mf input[name=file]", str(eis))
        await pg.click("#mf button[type=submit]")
        await pg.wait_for_timeout(500)
        await pg.click('button[data-onb^="limits:"]')
        await pg.fill("#mf input[name=mx_cu]", "0.5")
        await pg.check("#mf input[name=confirm]")
        await pg.click("#mf button[type=submit]")
        await pg.click('button[data-onb^="licence:"]')
        await pg.fill("#mf input[name=no]", "ZEMA/EDL/2026/031")
        await pg.fill("#mf input[name=expiry]", "2029-11-30")
        await pg.click("#mf button[type=submit]")
        await pg.click('button[data-onb^="schedule:"]')
        await pg.click("#mf button[type=submit]")
        await pg.click("button[data-onbapprove]")
        await pg.wait_for_timeout(400)
        await pg.click("#tabs button[data-tab=overview]")
        await check("new mine on the overview after approval", "Kansoko Mine" in await pg.inner_text("#main"))
        await close_prompt()
        await pg.click("#signout-btn")
        await pg.wait_for_timeout(300)

        # sensor: operator registers, ZEMA approves, operator connects, site twin shows it
        cal = tmp / "calibration.pdf"
        cal.write_bytes(b"%PDF-1.4 test calibration")
        await sign_in("grace@kansoko.test", "Strong#Pass1")
        await pg.click("#modal-body button[data-go=sensors]")
        await pg.click("button[data-open=device]")
        for name, value in (("make", "Aqua"), ("model", "Sonde 600"), ("serial", "SN-1")):
            await pg.fill("#mf input[name=%s]" % name, value)
        for pm in ("ph", "ec", "turb"):
            await pg.check("#mf input[name=pm_%s]" % pm)
        await pg.set_input_files("#mf input[name=file]", str(cal))
        await pg.click("#mf button[type=submit]")
        await pg.wait_for_timeout(500)
        await close_prompt()
        await pg.click("#signout-btn")
        await sign_in("inspector@demo.local")
        await pg.click("#modal-body button[data-go=sensors]")
        await pg.click("button[data-devapprove]")
        await close_prompt()
        await pg.click("#signout-btn")
        await sign_in("grace@kansoko.test", "Strong#Pass1")
        await pg.click("#modal-body button[data-go=sensors]")
        await pg.click("button[data-devtest]")
        await pg.wait_for_timeout(4000)
        await pg.click("#tabs button[data-tab=twin]")
        text = await pg.inner_text("#main")
        await check("site twin shows live outlet and satellite view", "FEO-01" in text and await pg.locator("iframe").count() == 1)

        print(errors[:3]); await check("no browser errors", not errors)
        await browser.close()
    print("\n%d failure(s)" % len(failures))
    raise SystemExit(1 if failures else 0)


if __name__ == "__main__":
    asyncio.run(main())
