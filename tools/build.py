"""Build index.html from the files in src/ and assets/.

The prototype is delivered as one self contained HTML file so that it can be
opened from disk or served by GitHub Pages without a server. This script pastes
the style sheet, the scripts and the images (as base64) into src/shell.html.

Usage, from the repository root:
    python tools/build.py              writes index.html
    python tools/build.py --check      fails if index.html is out of date
"""
import base64
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
ASSETS = ROOT / "assets"
OUT = ROOT / "index.html"


def read(name):
    return (SRC / name).read_text(encoding="utf-8")


def b64(name):
    return base64.b64encode((ASSETS / name).read_bytes()).decode("ascii")


def build():
    html = read("shell.html")
    html = (html.replace("/*STYLE*/", read("style.css"))
                .replace("/*UNZA*/", b64("unza-logo.png"))
                .replace("/*VERDAIA*/", b64("verdaia-logo.png"))
                .replace("/*HERO*/", b64("sign-in-background.jpg")))
    # app.js holds markers where the sign-in, deletion, AI, onboarding and extras modules are pasted
    app = (read("app.js").replace("/*AUTH*/", read("auth.js"))
                         .replace("/*BIN*/", read("bin.js"))
                         .replace("/*AI*/", read("ai.js"))
                         .replace("/*ONBOARD*/", read("onboard.js"))
                         .replace("/*EXTRAS*/", read("extras.js"))
                         .replace("/*LIVELY*/", read("lively.js"))
                         .replace("/*CLIMATE*/", read("climate.js"))
                         .replace("/*MORE*/", read("more.js"))
                         .replace("/*CASE*/", read("casestudy.js"))
                         .replace("/*READINGS*/", read("readings.js"))
                         .replace("/*IMPACT*/", read("impact.js")))
    html = html.replace("/*DATA*/", read("data.js")).replace("/*APP*/", app)
    for marker in ("/*STYLE*/", "/*DATA*/", "/*APP*/", "/*AUTH*/", "/*BIN*/", "/*AI*/", "/*ONBOARD*/", "/*EXTRAS*/", "/*LIVELY*/", "/*CLIMATE*/", "/*READINGS*/", "/*IMPACT*/", "/*MORE*/", "/*CASE*/"):
        if marker in html:
            sys.exit("Build failed: marker " + marker + " was not replaced")
    return html


def main():
    html = build()
    if "--check" in sys.argv:
        current = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
        if current != html:
            sys.exit("index.html is out of date. Run: python tools/build.py")
        print("index.html is up to date")
        return
    OUT.write_text(html, encoding="utf-8")
    print("Wrote", OUT.name, len(html), "characters")


if __name__ == "__main__":
    main()
