# UrbanDesk engineering guide

A municipality can track incoming reports, route them by department, and follow deadlines through resolution. React Router selects pages. Axios sends REST calls to Express, which checks JWTs against current user records and uses Mongoose to persist issues, category rules and notification records. Leaflet renders map points and Recharts draws administrative analytics. The hosted frontend proxies the API to a separate backend. Scheduled GitHub Actions requests trigger escalation.

Trace a report from `client/src/pages/ReportPage.jsx` through `server/routes/issueRoutes.js` to `server/controllers/issueController.js`. Follow category selection, map coordinates, candidate duplicates, priority and deadline construction, and lifecycle events in `server/models/Issue.js`. Then read `server/utils/stateMachine.js` and `server/controllers/cronController.js` separately.

## Interview questions

1. **What problem does a report solve?** It records a geolocated issue, responsible department and history in one record.
2. **Which services handle a request?** A React page calls Axios, Express routes it to a controller, and Mongoose reads or writes MongoDB.
3. **How are coordinates stored?** Issues store latitude and longitude as separate fields. The distance helper accepts them explicitly.
4. **What is Haversine used for?** It estimates great-circle distance between candidate reports and the submitted location.
5. **How expensive is checking candidates in JavaScript?** One calculation is constant time and space. Checking k candidates takes O(k) time after selecting them.
6. **Which reports can be duplicates?** Read checkDuplicates for the category, status and radius filters. The workflow presents similar reports to the citizen.
7. **What affects routing?** The category identifies a department. Issues store both references so the officer queue can filter directly.
8. **How does the system generate urgency?** The priority utility combines severity, category context, votes and age according to its scoring formula.
9. **What does an SLA rule represent?** A duration for a category. The API uses the current rule to derive the issue deadline when processing a report.
10. **How does lifecycle validation work?** A transition table is checked before role, actor and evidence rules. Each rules check has bounded work for fixed statuses.
11. **What is required to resolve an issue?** An authorized officer or administrator needs a proof image and a descriptive resolution note.
12. **Who can reopen an issue?** The reporter or an administrator can dispute eligible resolutions, subject to a note and the time window.
13. **Where is authorization enforced?** The server reloads the account from MongoDB and applies role, department and ownership checks.
14. **What is stored inside the JWT?** New sessions include an account identifier and expiry. Server-side role decisions come from the fetched user.
15. **Why keep the demo database separate?** One-click personas have privileged roles. A loopback-only, disposable database makes their scope explicit.
16. **What identifies a notification recipient?** The current account ID from authentication. Query and body parameters cannot select another account.
17. **How do leaderboards and dashboards obtain data?** The analytics controller reads and aggregates issue records. A database aggregation can reduce data transfer as datasets grow.
18. **How does escalation run?** The scheduler calls the escalation route. The controller checks overdue nonterminal issues and writes events and notifications.
19. **What happens if two workers escalate together?** A conditional update claims one level change and queues its notification on the issue. The scheduler retries queued deliveries using a unique notification key.
20. **How is quality checked?** Node tests cover pure rules and exercise HTTP handlers with disposable MongoDB. Vite compiles the React client.
21. **What should scale first?** Add pagination and indexes for common filters and move normalized images to managed storage. Measure before caching.
22. **What data and auth limits should you disclose?** The browser holds a bearer token, proof images are application evidence, and the public deployment is a prototype.

## Learning checklist

- [ ] Trace one report through map data, duplicate lookup and SLA creation.
- [ ] Explain roles, department boundaries and the seven-day dispute rule.
- [ ] Walk through an invalid session and demonstrate the test isolation.
- [ ] Explain why an escalation write and its notification can diverge.

Guide prepared with Codex assistance. Be explicit about which contributions you originally implemented and which you reviewed or developed with assistance.
