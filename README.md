# ClearStream, Zambia

> **ClearStream public demonstration, prepared for the RICH Hub Climate AI Innovation expression of interest (EOI).** Live demo: https://verdaialtd.github.io/ClearStreamRICH2027/ . Demo logins and a reviewer test script are in `DEMO-LOGIN.md`. All data are dummy demonstration values. The full source repository is private and is shared with reviewers on request.

Prototype version 0.2.1, November 2026.

Developed by Verdaia Consulting Ltd, in collaboration with the University of Zambia, School of Engineering, Department of Civil and Environmental Engineering.

ClearStream is a real time compliance monitoring, early warning and reporting platform for mining effluent and tailings. It has an operator view and a regulator (ZEMA inspector) view of the same records. All data, limits and model coefficients are demonstration values.

## Lively view and sustainability

The live river strip, the inspector map, status rings, the alert ticker, the day and night view, the guided tour and the Sustainability and SDGs screen are in `src/lively.js`. Tests are in `tests/test_lively.py`. Demonstration login details are in `DEMO-LOGIN.md`.

The Climate risk screen (rainfall linked alert rule, climate risk index, catchment resilience score) is in `src/climate.js`. The My readings screen (type, paste or upload real readings, analysis, field against laboratory pairs, WHO drinking water guideline benchmark) is in `src/readings.js`. Both are tested in `tests/test_climate.py`. Readings stay in the browser until the backend is connected.

The Impact dashboard, Community alerts design, and Model card and evidence pack (with a downloadable evidence page) are in `src/impact.js`. A switch on the Climate risk screen can use live rainfall from Open-Meteo when online.

The Inspection priority (ZEMA view), Dam freeboard forecast, Acknowledgement timers, Monthly return export, Open data and API, and Public river page screens are in `src/more.js`, tested in `tests/test_more.py`. The public page also opens on its own at the address ending `#public`. The backend adds a read only open sensor API shaped like OGC SensorThings at `/api/v1` (Things, Datastreams, Observations), described in `backend/README.md`. `manifest.webmanifest`, `sw.js` and the two icon files make the app installable on a phone and available without signal. The satellite turbidity check is a design only and nothing is connected.

## Licence

| Material | Licence |
|---|---|
| Source code in this repository | Apache License 2.0, see `LICENSE` and `NOTICE` |
| Data, model cards and documents | CC BY 4.0, see `DATA-LICENCE.md` |
| Hosted ClearStream service, device keys and server settings | Not part of this repository |

## Logo

Three logo options are in `assets/` as SVG files (`clearstream-logo-*.svg` with the name, `clearstream-mark-*.svg` for the mark alone). The header uses the waves mark, option b.

## What is in this repository

| Path | What it is |
|---|---|
| `index.html` | The built prototype. One file that opens in any browser and is what GitHub Pages serves |
| `src/` | Source of the prototype (see below). Edit these, not `index.html` |
| `assets/` | Logos and the sign-in background image |
| `tools/build.py` | Python script that builds `index.html` from `src/` and `assets/` |
| `tests/test_prototype.py` | Browser tests for `index.html` (Playwright for Python) |
| `backend/` | Python backend starter for version 0.3: shared database, accounts, probe readings, results, actions and AI endpoints |
| `.github/workflows/checks.yml` | Runs the build check and all tests on every push |

### Source files in `src/`

| File | Purpose |
|---|---|
| `shell.html` | Page layout with markers where styles, scripts and images are pasted |
| `style.css` | Colours, layout and print styles |
| `data.js` | Settings (`CONFIG`), mines, monitoring points, parameters and limits, sample records |
| `app.js` | Main application: storage, live simulator, actions, screens, forms, export |
| `auth.js` | Demonstration sign in: create account, email verification on screen, approval, lockout, session timeout |
| `bin.js` | Deleting with a reason and restoring by an administrator |
| `ai.js` | AI insights: surrogate estimates, sensor fault checks, breach forecasts, report summary helper |
| `extras.js` | Alerts outbox (email and SMS), monthly and quarterly report generator with frozen submission, public compliance status page, mobile field mode with GPS and offline queue |
| `onboard.js` | New operator onboarding, sensors and connections (with ZEMA approval), site twin with satellite view, pop up prompts after sign in |

The prototype keeps its data in the browser (localStorage). Nothing is sent to a server.

## Run the prototype

Open `index.html` in Chrome, Edge or Firefox. The sign-in page no longer lists accounts. The demonstration accounts and their password are in `DEMO-LOGIN.md`.

## Change the prototype

1. Edit the files in `src/` (or replace images in `assets/`).
2. Rebuild: `python tools/build.py`
3. Open `index.html` and check the change.
4. Run the tests (below), then commit both the source change and the new `index.html`.

Common changes:

| To change | Where |
|---|---|
| Limits, parameters, mines, monitoring points | `src/data.js` |
| Early warning factor, due dates, reading interval, file size limit | `CONFIG` in `src/data.js` |
| Field and laboratory form, monitoring results list | `FORMS.lab` and `R.lab` in `src/app.js` |
| AI model coefficients and thresholds | `AI` object at the top of `src/ai.js` |
| Onboarding checklist, generated site content | `onboardSteps()` and `createSite()` in `src/onboard.js` |
| Sensor connection methods and addresses | `CONNECT`, `PLATFORMS` and `DEMO_HOST` in `src/onboard.js` |
| Site twin layout | `TWIN_POS` and `twinLive()` in `src/onboard.js` |
| Alert events and recipients | `notify()`, `alertItem()` and `overdueDigest()` in `src/extras.js` |
| Report contents | `monthlyBody()` in `src/extras.js` |
| Public status rules | `publicStatus()` in `src/extras.js` |
| GPS distance allowed in field mode (200 m) | `gpsCheck()` in `src/extras.js` |
| Colours and fonts | `src/style.css` |

If you change the shape of the stored data, change `storageKey` in `CONFIG` so browsers start fresh.

## Tests

| Test | Command | Needs |
|---|---|---|
| Build is up to date | `python tools/build.py --check` | Python 3.10 or later |
| Backend rules and API | `cd backend` then `python -m unittest discover tests` | Python only |
| Browser tests | `pip install -r requirements-dev.txt`, `python -m playwright install chromium`, then `python tests/test_prototype.py` | Playwright |

## Publish on GitHub Pages

1. Create a repository (for example `clearstream`) and upload everything in this folder.
2. In the repository, open Settings, then Pages. Under Source choose Deploy from a branch, branch `main`, folder `/ (root)`, and save.
3. After about two minutes the prototype is live at `https://<your-account>.github.io/<repository-name>/ (the public demonstration uses https://verdaialtd.github.io/ClearStreamRICH2027/)`.
4. To update, upload the new `index.html` (and changed `src/` files) and commit.

The workflow in `.github/workflows/checks.yml` runs every test on each push and shows a red cross if something breaks.

## Backend starter (version 0.3)

See `backend/README.md`. It uses only the Python standard library and SQLite, so it runs with no installs. It is a starting point for the shared database, not a production service.

## Workflows added in this version

1. New operator onboarding. At Create account an operator can choose "My mine is not listed" and enter the mine name, district, position and catchment. The system generates the site record, three standard monitoring points, a site limit register at default values, a sampling schedule, a licence record and sensor slots. A ZEMA administrator gets a pop up, uploads the approved EIS, sets the site limits to its conditions, enters the licence and confirms the schedule. Approve unlocks only when all five steps are done; the mine then joins the dashboards and the operator's account is activated.
2. Smart sensors. The operator registers each sensor (point, parameters, make, model, serial, calibration certificate) and chooses how it connects: MQTT over cellular or Wi-Fi, HTTPS from an existing logger or SCADA system, or a bridge from ThingsBoard, AWS IoT Core or Azure IoT Hub. ZEMA approves it against its sensor specifications, which issues a device key and connection details. The first reading makes it Live. Continuous readings count only from approved, live sensors.
3. Site twin. Google Maps satellite imagery of the site (centred on the selected point, needs internet) linked to a live schematic in which each point is coloured by its latest reading and sensor health.
4. Alerts. Limit breaches go by SMS and email to the operator and ZEMA; a daily email lists overdue actions and samples; onboarding and sensor requests and approvals go by email; incidents and community concerns go to ZEMA by SMS and email. The prototype shows them in the Alerts outbox.
5. Monthly report. The operator picks a month or quarter, previews the report generated from the records and submits it. The submitted copy is frozen with a SHA-256 fingerprint and appears in ZEMA's Reports register.
6. Public compliance status. A page without sign in shows each mine as compliant, under watch or action needed, with licence validity, open breaches and concerns answered. No raw readings.
7. Field mode. A phone layout for field results with the phone's GPS position, checked against the monitoring point (flagged beyond 200 m), photos, and a queue for entries made without signal.
8. Prompts. After sign in, a pop up lists what needs attention: operators awaiting onboarding, accounts, sensors to approve, sensors to connect or offline.

## AI insights

The four AI features in `src/ai.js` (and mirrored in `backend/ecm_backend/compliance.py`) use fixed demonstration coefficients:

1. Surrogate estimates of copper, manganese and sulphate from conductivity, pH and turbidity.
2. Sensor fault checks: stuck probe, isolated spike, and probe values that differ from recent field or laboratory results.
3. Breach forecast from a straight line trend over the last 20 readings.
4. Report summary helper: a rule based draft from the report details and the registers.

They are labelled indicative and never create compliance actions on their own. Before real use, train and validate the models on paired probe and laboratory data from Zambian sites, record model versions, and keep field and laboratory results as the compliance record. A hosted language model for report summaries needs a data protection review and hosting that meets the Data Protection Act, 2021.

## Roadmap

| Version | Scope |
|---|---|
| 0.2.1 | This prototype: sign in with approval, live readings, field and laboratory results, reports, inspections, notices, AI insights (demonstration) |
| 0.3 | Shared database and API (backend starter, including onboarding and device approval), real email verification, server audit log |
| 0.4 | Field mode as an installable app with background sync, report templates agreed with ZEMA |
| 0.5 | Real MQTT broker and HTTPS ingestion for approved sensors, internal engineering panels |
| 0.6 | Trained surrogate and forecasting models on site data |

## Licence

All rights reserved. See `LICENSE`.
