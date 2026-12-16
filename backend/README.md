# Backend starter, version 0.3

A JSON API that moves the prototype from one browser to a shared database. It uses only the Python standard library (`http.server`, `sqlite3`, `hashlib`), so it runs with Python 3.10 or later and no installs.

## Run

```
cd backend
set ECM_ADMIN_EMAIL=admin@example.zm          (macOS or Linux: export ECM_ADMIN_EMAIL=...)
set ECM_ADMIN_PASSWORD=Choose!AStrong1
python -m ecm_backend.server
```

The API listens on http://localhost:8000. Data is stored in `ecm.db` (set `ECM_DB` to change it).

Alerts are written to the outbox and sent when a channel is set up: `ECM_SMTP_HOST`, `ECM_SMTP_PORT`, `ECM_SMTP_USER`, `ECM_SMTP_PASSWORD` and `ECM_MAIL_FROM` for email, and `ECM_SMS_URL` with `ECM_SMS_KEY` for an SMS gateway such as Africa's Talking or Twilio. Without them, messages stay queued in the outbox.

## Endpoints

| Method and path | Who | What it does |
|---|---|---|
| GET `/api/health` | Anyone | Check the service is running |
| GET `/api/sites` | ZEMA | New operators with their onboarding checklist |
| POST `/api/sites/{id}/onboarding` | ZEMA administrator | Save EIS reference and document, site limits, licence and schedule confirmation |
| POST `/api/sites/{id}/approve` | ZEMA administrator | Approve the operator once every step is done; activates its accounts |
| POST `/api/devices` | Operator | Register a sensor (point, parameters, make, model, serial, calibration date, method MQTT, HTTPS or Bridge) |
| POST `/api/devices/{ref}/review` | ZEMA | Approve or reject a sensor; approval returns the device key once |
| GET `/api/params` | Anyone | Parameters and limits |
| POST `/api/accounts` | Anyone | Create an account (waits for approval). Operators of a mine not yet listed add `new_site` with name, town, lat and lon; the site goes to onboarding |
| POST `/api/accounts/{id}/approve` | ZEMA administrator | Approve or reject, and link an operator to a mine |
| POST `/api/login` | Account holder | Returns a token; send it as `Authorization: Bearer <token>`. Five wrong passwords lock the account for 15 minutes; sessions end after 30 minutes without activity |
| POST `/api/readings` | Approved sensor with its `X-Device-Key` | Store readings for the parameters the sensor is approved for, checked against the site limits; early warnings and breaches become actions; the first reading makes the sensor Live |
| POST `/api/results` | Operator or inspector | Field or laboratory result (`mode`), with optional `gps` (lat, lon, accuracy), checked against the site limits; breaches become actions and alerts |
| POST `/api/incidents` | Operator | Report an incident; creates an action and alerts ZEMA by SMS and email |
| POST `/api/concerns` | Anyone | Community concern; alerts ZEMA |
| GET `/api/outbox` | Operator (own) or ZEMA | Alerts sent or queued |
| POST `/api/alerts/digest` | ZEMA | Send the overdue digest now (schedule it daily in production) |
| POST `/api/phones` | ZEMA administrator | Add an SMS number for a mine's operator or for ZEMA |
| GET `/api/reports/monthly?period=YYYY-MM` | Operator (own) or ZEMA (with `operator`) | Monthly summary from the records |
| POST `/api/reports/monthly` | Operator | Submit the month; content frozen with a SHA-256 fingerprint |
| GET `/api/public/status` | Anyone | Status per mine for the public page; no raw readings |
| GET `/api/results?mode=Field` | Operator (own mine) or inspector | List results, optionally by mode |
| GET `/api/items` | Operator (own mine) or inspector | Action register with overdue flags |
| GET `/api/ai?operator=c` | Operator (own mine) or inspector | Indicative surrogate estimates, forecasts and fault checks |

Example result:

```
POST /api/results
{"mode": "Field", "point": "out", "sample_id": "FS-0412", "instrument": "MP-02",
 "values": {"ph": 4.8, "ec": 910}}
```

## Files

| File | Purpose |
|---|---|
| `ecm_backend/compliance.py` | Limits, early warning rule, field and laboratory parameter sets, demonstration AI models. Mirrors `src/app.js` and `src/ai.js` |
| `ecm_backend/db.py` | SQLite schema and helpers |
| `ecm_backend/notify.py` | Outbox, email through SMTP and SMS through a gateway |
| `ecm_backend/server.py` | Business logic (`Api` class) and HTTP routes |
| `tests/test_backend.py` | Unit tests for the rules and a full API flow |

Run the tests with `python -m unittest discover tests`.

## Before a pilot

This starter shows the shape of the service. Before real data:

1. Serve over HTTPS behind a web server, and restrict `ECM_ALLOW_ORIGIN` to the site address.
2. Move to a framework such as FastAPI or Django, and to PostgreSQL (with TimescaleDB for readings) hosted in Zambia.
3. Add real email verification and password reset, rate limiting, backups and monitoring.
4. Add file storage for reports, inspections, incidents and notices, as in the prototype.
5. Store the EIS and calibration certificates in file storage, and bring sensor readings in through an MQTT broker that checks each device key.
6. Have the data protection approach reviewed against the Data Protection Act, 2021.


## Open sensor API (read only, SensorThings style)

Signed in users only during the pilot. Operators see their own mine and ZEMA sees all mines. Public release follows the data protection review.

| Address | Returns |
|---|---|
| `GET /api/v1` | Service description |
| `GET /api/v1/Things` | Monitoring points |
| `GET /api/v1/Datastreams` | One stream per mine, point and parameter, with its unit |
| `GET /api/v1/Datastreams/{mine.point.parameter}/Observations?top=100` | Latest readings with time, result and state |

Datastream ids look like `c.out.ec`. The data standard is described on the Open data and API screen of the app.
