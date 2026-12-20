# GoldenRoute Mumbai local simulation

Use only fictional information. The older `/dispatch/` simulation has no staff authentication; the account-based portal uses demo accounts, not production identity verification. Never expose the server, Vite, or the ML API publicly. Nothing contacts real hospitals or dispatches emergency services.

The authenticated account-based family workflow is separate from the older simulation below: families register/sign in at `/family/`, while dispatchers use `/portal`. The family request is stored in the account's private case list. Dispatchers assign the nearest available ambulance with a location reported in the last 30 minutes, then select a verified hospital and send a request; the hospital must explicitly accept. The `/dispatch/` simulation does not share these account-based cases.

## Start on macOS

From the repository root with Node 26, npm and Python 3.14, install once.

```sh
(cd server && npm ci)
(cd client && npm ci)
python3 -m venv .venv
.venv/bin/python -m pip install -r ML/api/requirements.txt httpx pytest
```

Run `./start-local.sh`. It builds the client, starts Python on 8050 and serves the web app and API together on [127.0.0.1:5050](http://127.0.0.1:5050). Press Ctrl+C to stop. For frontend development also run `cd client && npm run dev` in another terminal. Vite proxies to port 5050. Run only one server per local database.

## Try a handoff

Each workspace has its own URL. Use separate browser windows to see updates.

1. Open the [dispatcher dashboard](http://127.0.0.1:5050/dispatch/) for the network map and case list. Click a facility to focus the map, a summary card to filter cases, or the bell to see recent activity. Select any case to see its details.
2. Open the [ambulance app](http://127.0.0.1:5050/ambulance/) in a phone-sized window. Use the sample pickup, adjust age, severity (1–5), service and ICU need, select **Set pickup**, then **Find hospitals**. Compare the ranked list, travel time and free beds. Send a pre-alert and tap **Start journey** immediately or wait for acceptance. Travel and hospital confirmation are tracked separately. Pending alerts reserve no beds. The bottom navigation returns to active cases or history.
3. In the [hospital dashboard](http://127.0.0.1:5050/hospital/), choose the receiving site. Decline the first request. If the crew has departed, it stays en route. The previous route clears and the crew can select a new hospital from the latest reported position. If an alert is unanswered, **Change hospital** and **Withdraw alert** keep the case open and invalidate the old request. A withdrawn site can be selected again. A declined site is excluded. Accept the second request. Acceptance reserves one bed. Cancellation before departure releases it. Arrival leaves the bed occupied until hospital staff update their free counts, which include ICU beds.
4. Open **Family view** from the case or paste its copied link into [Family updates](http://127.0.0.1:5050/family/). The language selector supports English, Hindi and Marathi. The link works locally for six hours from case creation. Its endpoint returns only status, confirmed destination and estimated driving time with timestamp. The link does not protect access to the rest of this local demo.
5. Optionally enable foreground GPS. Keep the case visible. Family updates show travel before acceptance but withhold destination and drive time until the hospital accepts. Mark arrival after confirmation. Socket.IO signals changes and the UI also refreshes every 15 seconds.

The five fictional sites have simulated capabilities. The app filters services, capacity, readiness, and declines, then uses PostGIS distances and OSRM travel estimates. The existing scikit-learn model was trained on synthetic responses. Its experimental ranking has no clinical validation. Rainfall is context, not a flood or traffic forecast. Estimates reflect the last route lookup. Stale readiness is flagged after 30 minutes at matching time. If a service is offline, the app can show rules-only ordering, unavailable weather or straight-line distances without a driving ETA.

Map tiles disclose the viewed area to OpenStreetMap. Matching sends coordinates to public OSRM and Open-Meteo endpoints. Location updates send coordinates to OSRM. Use sample points for testing. Location sharing stops when the crew view closes. There is no background tracking.

## Storage

By default the app uses embedded PostgreSQL (PGlite with experimental PostGIS) under `%LOCALAPPDATA%\\GoldenRoute\\pglite` on Windows or `~/.local/share/GoldenRoute/pglite` on macOS/Linux. This keeps the database out of OneDrive-synced workspaces. Set `PGDATA_LOCAL` to override the location. Existing data in `server/.local-db` is left untouched; copy that folder to the configured path before switching if you need to preserve it. Cases persist until explicitly removed from the database. Closed cases leave the feed 24 hours after creation. Integration tests use isolated in-memory databases.

For a separate Aiven simulation database, rotate any exposed password first. Set `DATABASE_URL` and an absolute `DATABASE_CA` file path in ignored `server/.env`. Keep certificates outside the repository. Use a dedicated database, enable PostGIS, and give the app role access to create and use its two tables. The app verifies TLS and ignores URI query parameters. Startup initializes `gr_demo_sites` and `gr_demo_cases` and inserts fictional sites if absent. It does not migrate local records or fall back to local storage on a connection failure.

## Verification

```sh
.venv/bin/python -m pytest -q ML/tests
(cd client && npm run lint && npm run build)
(cd server && npm test)
(cd server && npm run test:browser)
```

The browser test needs Google Chrome and OSRM connectivity. Start Python first to exercise model ranking. The API tests disable online providers and cover concurrent acceptance and stale writes.

## Android debug

With Android SDK 37 and a USB-debugging device, run the local stack, then `adb reverse tcp:5050 tcp:5050`. From client run `npm run sync:android` and `npx cap open android`. Run the debug variant. The debug-only Capacitor configuration opens the ambulance route on the Mac through localhost. The separate `npm run build:mobile` output in `client/dist-mobile` includes only the crew app. A packaged release would require a deployed API, a configured VITE_API_URL and the corresponding origin policy. Local family links work only where that localhost address reaches this Mac. Release deployment, staff access controls, device permissions and real operational integrations require separate verification.
