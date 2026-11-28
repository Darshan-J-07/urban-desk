# UrbanDesk — Municipal Issue Management and SLA Platform

UrbanDesk is a municipal workflow prototype for recording public infrastructure issues, identifying nearby duplicates, and tracking departmental resolution deadlines. The sample dataset is fictional.

## Workflows

- Citizens register, submit geolocated reports, upvote existing reports, and dispute eligible resolutions.
- The map shows reports and supports category, status and department filters.
- Officers work from a departmental queue. Completing a fix requires a note and a proof image.
- Administrators review category and department analytics, change SLA rules, and can trigger overdue escalations.

## Screenshots

- [Officer queue](docs/screenshots/officer-queue.png)
- [Administrative dashboard](docs/screenshots/administrative-dashboard.png)

- [Mobile sign-in](docs/screenshots/mobile-sign-in.png)

## Architecture

```mermaid
flowchart LR
  React[React and Leaflet] -->|REST JSON| Express[Express API]
  Express --> Auth[JWT verification and account lookup]
  Express --> Rules[Distance, priority, state and SLA rules]
  Express --> Mongo[(MongoDB via Mongoose)]
  Actions[GitHub Actions scheduler] --> Express
```

`client/src/pages` contains workflows and dashboards. `server/controllers` handles HTTP requests, `server/utils` holds domain logic, and `server/models` defines MongoDB schemas. Issues link reporters, categories and departments and embed lifecycle events and photos. SLA rules reference categories, and notifications reference their account and issue.

## Run the isolated demo

Use Node 22.12 or newer and npm. MongoDB Memory Server needs a supported binary, fetched on first use or supplied through `MONGOMS_SYSTEM_BINARY`.

```sh
npm ci
npm ci --prefix server
npm ci --prefix client
```

Set `NODE_ENV=development`, `LOCAL_DEMO=true`, and `VITE_LOCAL_DEMO=true` for the two processes and run `npm run dev`. In PowerShell, assign variables with `$env:NAME='value'`. Open `http://localhost:3000/login` to select a fictional citizen, officer or administrator. Demo mode binds the API to loopback, starts a separate disposable MongoDB instance, and generates its own session key. Demo data is discarded after shutdown.

## API and configuration

| Route | Purpose |
| --- | --- |
| `GET /api/health` | API liveness |
| `POST /api/auth/register`, `POST /api/auth/login` | Create a citizen account or sign in |
| `GET /api/issues`, `GET /api/issues/:id` | Read public reports |
| `POST /api/issues/check-duplicates` | Check nearby issues in a category |
| `POST /api/issues`, `PATCH /api/issues/:id/status` | Submit or transition a report as an authorized user |
| `GET /api/stats`, `GET /api/sla-rules`, `PATCH /api/sla-rules` | Read analytics and rules or edit rules as an administrator |
| `GET /api/notifications`, `PATCH /api/notifications` | Read or update the signed-in account's notifications |
| `POST /api/cron/escalate` | Escalate overdue reports using an administrator session or scheduler secret |

Configure the API using [server/.env.example](server/.env.example). Durable storage requires `MONGODB_URI` (or legacy `MONGO_URI`) and a securely generated `JWT_SECRET` of at least 32 characters. Supply `CRON_SECRET` and GitHub Actions `API_URL` for scheduling. Configure `CORS_ORIGINS` for any browser origins that call the API directly. Use `NODE_ENV=production` for deployments, and provision initial categories, departments, SLA rules and privileged users before opening a fresh persistent installation. The checked-in demo seed is for isolated use.

Signed tokens identify an account. The API loads the current role from MongoDB for protected requests. Existing API paths, `CF-` issue IDs, hostnames and browser storage keys are retained for compatibility. If a previous installation relied on the old bundled credentials, rotate its signing and scheduler secrets, revoke seeded accounts, and review access logs before deployment.

## Testing and deployment

Run `npm test` and `npm run build`. The previous full suite passed 25 tests. The follow-up HTTP suite passed seven tests, including four new regressions for uploads, authorization, concurrent submissions, status changes and escalation recovery. The Vite production build and local browser workflow passed. A local Chromium and HTTP smoke workflow verified registration, sign-in errors, issue creation, duplicate lookup, officer and administrator pages, and mobile sign-in. The integration suite checks role assignment, password failures, session revocation by account deletion, disabled production demo routes and notification ownership.

The existing [web deployment](https://civic-fix-darshan1117s-projects.vercel.app) proxies `/api` to [Render](https://civic-fix-tgva.onrender.com/api/health). Those endpoints were reachable during review. The proposed changes have their own review branch. The Vite build output is `client/dist`.

Report and proof uploads accept decoded JPEG, PNG or WebP images up to 2 MiB each. The server rejects animated or invalid images and stores normalized WebP without source metadata. Users can attach up to three report images. Legacy image URLs are still readable. The scheduler records an escalation and its pending delivery together and retries notification delivery with a unique key. Remaining limits include a single-process submission rate limit, browser-held bearer tokens and non-transactional notifications for ordinary report submission and status changes. Tile access depends on an external provider. Proof review is a workflow and does not establish that a physical repair occurred.

Read the [engineering guide](docs/ENGINEERING_GUIDE.md) for architecture, interview questions and operational trade-offs.

## Attribution

Originally developed by Darshan as CivicFix. Portfolio hardening, regression tests and documentation updates were prepared with Codex assistance.
